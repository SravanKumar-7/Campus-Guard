package edu.vits.campusguard

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Process
import androidx.core.app.NotificationCompat
import androidx.core.content.pm.PackageInfoCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.zip.GZIPInputStream

class CampusNativeModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var activeRingtone: Ringtone? = null

    override fun getName(): String = "CampusNative"

    private fun ensureChannels(manager: NotificationManager) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val sosChannel = NotificationChannel(
                "campusguard_sos",
                "Emergency SOS & Safe Walk",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Critical emergency SOS alerts, Safe Walk expiry, and Safe Call rings"
                enableVibration(true)
            }
            val updatesChannel = NotificationChannel(
                "campusguard_updates",
                "Campus Updates & Announcements",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Report status updates, coordinator messages, and college announcements"
            }
            manager.createNotificationChannel(sosChannel)
            manager.createNotificationChannel(updatesChannel)
        }
    }

    @ReactMethod
    fun showNotification(id: Int, channelId: String, title: String, body: String, highPriority: Boolean) {
        try {
            val manager = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            ensureChannels(manager)

            val launchIntent = reactContext.packageManager.getLaunchIntentForPackage(reactContext.packageName)
            val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            } else {
                PendingIntent.FLAG_UPDATE_CURRENT
            }
            val pendingIntent = if (launchIntent != null) {
                PendingIntent.getActivity(reactContext, id, launchIntent, pendingFlags)
            } else null

            val builder = NotificationCompat.Builder(reactContext, channelId)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(
                    if (highPriority) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT
                )

            if (pendingIntent != null) {
                builder.setContentIntent(pendingIntent)
            }

            manager.notify(id, builder.build())
        } catch (_: Exception) {
        }
    }

    @ReactMethod
    fun startRingtone() {
        try {
            stopRingtone()
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            val ringtone = RingtoneManager.getRingtone(reactContext, uri)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                ringtone?.audioAttributes = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                ringtone?.isLooping = true
            }
            ringtone?.play()
            activeRingtone = ringtone
        } catch (_: Exception) {
        }
    }

    @ReactMethod
    fun stopRingtone() {
        try {
            activeRingtone?.stop()
            activeRingtone = null
        } catch (_: Exception) {
        }
    }

    @ReactMethod
    fun copyToClipboard(label: String, text: String, promise: Promise) {
        try {
            val clipboard = reactContext.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText(label, text))
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("CLIPBOARD_ERR", e.message)
        }
    }

    @ReactMethod
    fun openSmsComposer(phonesCsv: String, message: String, promise: Promise) {
        try {
            val uri = Uri.parse("smsto:${Uri.encode(phonesCsv)}")
            val intent = Intent(Intent.ACTION_SENDTO, uri).apply {
                putExtra("sms_body", message)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SMS_ERR", e.message)
        }
    }

    private fun getInstalledBinaryCode(): Int {
        return try {
            val info = reactContext.packageManager.getPackageInfo(reactContext.packageName, 0)
            PackageInfoCompat.getLongVersionCode(info).toInt()
        } catch (_: Exception) {
            0
        }
    }

    @ReactMethod
    fun getOtaInfo(promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences("campusguard_ota", Context.MODE_PRIVATE)
            val otaBundle = File(reactContext.filesDir, "ota/index.android.bundle")
            val activeOta = if (otaBundle.exists() && otaBundle.length() >= 100_000L) {
                prefs.getInt("ota_version", 0)
            } else 0
            val map = Arguments.createMap().apply {
                putInt("otaVersionCode", activeOta)
                putInt("binaryVersionCode", getInstalledBinaryCode())
            }
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("OTA_INFO_ERR", e.message)
        }
    }

    @ReactMethod
    fun confirmOtaHealthy() {
        try {
            val prefs = reactContext.getSharedPreferences("campusguard_ota", Context.MODE_PRIVATE)
            prefs.edit().putInt("boot_attempts", 0).apply()
        } catch (_: Exception) {
        }
    }

    @ReactMethod
    fun downloadAndApplyOta(bundleUrl: String, otaVersionCode: Int, expectedSha256: String, apiKey: String, promise: Promise) {
        Thread {
            var conn: HttpURLConnection? = null
            try {
                val url = URL(bundleUrl)
                conn = (url.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15000
                    readTimeout = 30000
                    if (apiKey.isNotBlank()) {
                        setRequestProperty("apikey", apiKey)
                    }
                }
                val status = conn.responseCode
                if (status !in 200..299) {
                    promise.reject("OTA_HTTP_ERR", "Update server returned HTTP $status")
                    return@Thread
                }

                val otaDir = File(reactContext.filesDir, "ota").apply { mkdirs() }
                val tmpFile = File(otaDir, "temp.bundle")
                val targetFile = File(otaDir, "index.android.bundle")

                val rawStream = BufferedInputStream(conn.inputStream, 16384)
                rawStream.mark(4)
                val hdr = ByteArray(2)
                val readHdr = rawStream.read(hdr)
                rawStream.reset()
                val isGzip = readHdr == 2 && hdr[0] == 0x1f.toByte() && hdr[1] == 0x8b.toByte()
                val decodedStream = if (isGzip) GZIPInputStream(rawStream) else rawStream

                val digest = MessageDigest.getInstance("SHA-256")
                var totalBytes = 0L
                val buf = ByteArray(16384)
                FileOutputStream(tmpFile).use { out ->
                    while (true) {
                        val n = decodedStream.read(buf)
                        if (n <= 0) break
                        digest.update(buf, 0, n)
                        out.write(buf, 0, n)
                        totalBytes += n
                    }
                }
                decodedStream.close()

                if (totalBytes < 100_000L) {
                    tmpFile.delete()
                    promise.reject("OTA_SIZE_ERR", "Downloaded bundle is too small ($totalBytes bytes)")
                    return@Thread
                }

                val actualHash = digest.digest().joinToString("") { "%02x".format(it) }
                if (expectedSha256.isNotBlank() && !actualHash.equals(expectedSha256, ignoreCase = true)) {
                    tmpFile.delete()
                    promise.reject("OTA_HASH_ERR", "Bundle integrity verification failed")
                    return@Thread
                }

                if (targetFile.exists()) targetFile.delete()
                if (!tmpFile.renameTo(targetFile)) {
                    tmpFile.copyTo(targetFile, overwrite = true)
                    tmpFile.delete()
                }

                val prefs = reactContext.getSharedPreferences("campusguard_ota", Context.MODE_PRIVATE)
                prefs.edit()
                    .putInt("ota_version", otaVersionCode)
                    .putInt("ota_binary_version", getInstalledBinaryCode())
                    .putInt("boot_attempts", 0)
                    .apply()

                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("OTA_DL_ERR", e.message ?: "Failed to download live update")
            } finally {
                conn?.disconnect()
            }
        }.start()
    }

    @ReactMethod
    fun restartApp() {
        try {
            val launch = reactContext.packageManager.getLaunchIntentForPackage(reactContext.packageName)
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
                reactContext.startActivity(launch)
            }
            Process.killProcess(Process.myPid())
        } catch (_: Exception) {
        }
    }
}
