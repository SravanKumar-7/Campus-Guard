package edu.vits.campusguard

import android.Manifest
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationManager
import android.media.AudioAttributes
import android.media.MediaMetadataRetriever
import android.media.MediaRecorder
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.os.Process
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.telephony.SmsManager
import android.util.Base64
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.core.content.pm.PackageInfoCompat
import androidx.exifinterface.media.ExifInterface
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.label.ImageLabeling
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.zip.GZIPInputStream
import kotlin.math.sqrt

class CampusNativeModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var activeRingtone: Ringtone? = null
    private var activeRecorder: MediaRecorder? = null
    private var activeAudioFile: File? = null
    private var audioRecordingStartMs: Long = 0L
    @Volatile private var isAudioRecording: Boolean = false
    private val ampSamples = mutableListOf<Int>()
    private val motionSamples = mutableListOf<Double>()
    private var pendingDocPromise: Promise? = null
    private val DOC_PICK_REQ = 44821

    private val activityListener: ActivityEventListener = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            if (requestCode != DOC_PICK_REQ) return
            val p = pendingDocPromise ?: return
            pendingDocPromise = null
            if (resultCode != Activity.RESULT_OK || data?.data == null) {
                p.resolve(null)
                return
            }
            val uri = data.data!!
            Thread {
                try {
                    val cr = reactContext.contentResolver
                    var name = "Document.pdf"
                    var size = 0L
                    cr.query(uri, null, null, null, null)?.use { cursor ->
                        if (cursor.moveToFirst()) {
                            val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                            if (nameIdx >= 0) name = cursor.getString(nameIdx) ?: name
                            val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                            if (sizeIdx >= 0) size = cursor.getLong(sizeIdx)
                        }
                    }
                    if (size > 7 * 1024 * 1024) {
                        p.reject("FILE_TOO_LARGE", "Please choose a document smaller than 7 MB")
                        return@Thread
                    }
                    val bytes = cr.openInputStream(uri)?.use { it.readBytes() } ?: ByteArray(0)
                    if (bytes.isEmpty()) {
                        p.reject("FILE_EMPTY", "Selected file is empty")
                        return@Thread
                    }
                    if (bytes.size > 7 * 1024 * 1024) {
                        p.reject("FILE_TOO_LARGE", "Please choose a document smaller than 7 MB")
                        return@Thread
                    }
                    val mime = cr.getType(uri) ?: guessMime(name)
                    val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
                    val res = Arguments.createMap().apply {
                        putString("name", name)
                        putString("mimeType", mime)
                        putInt("size", bytes.size)
                        putString("dataUrl", "data:$mime;base64,$b64")
                    }
                    p.resolve(res)
                } catch (e: Exception) {
                    p.reject("PICK_DOC_ERR", e.message ?: "Failed to read file")
                }
            }.start()
        }
    }

    init {
        reactContext.addActivityEventListener(activityListener)
    }

    private fun guessMime(name: String): String {
        val low = name.lowercase()
        return when {
            low.endsWith(".pdf") -> "application/pdf"
            low.endsWith(".pptx") -> "application/vnd.openxmlformats-officedocument.presentationml.presentation"
            low.endsWith(".ppt") -> "application/vnd.ms-powerpoint"
            low.endsWith(".docx") -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            low.endsWith(".doc") -> "application/msword"
            low.endsWith(".png") -> "image/png"
            low.endsWith(".jpg") || low.endsWith(".jpeg") -> "image/jpeg"
            else -> "application/octet-stream"
        }
    }

    private fun resolveSourceBytes(sourceDataOrUrl: String, apiKey: String): ByteArray {
        if (sourceDataOrUrl.startsWith("http://") || sourceDataOrUrl.startsWith("https://")) {
            val conn = (URL(sourceDataOrUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 15000
                readTimeout = 30000
                if (apiKey.isNotBlank()) setRequestProperty("apikey", apiKey)
            }
            return try {
                conn.inputStream.use { it.readBytes() }
            } finally {
                conn.disconnect()
            }
        }
        val b64 = if (sourceDataOrUrl.contains(",")) sourceDataOrUrl.substringAfter(",") else sourceDataOrUrl
        return Base64.decode(b64, Base64.DEFAULT)
    }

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
    fun showOngoingNotification(id: Int, channelId: String, title: String, body: String, ongoing: Boolean) {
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
                .setOngoing(ongoing)
                .setAutoCancel(!ongoing)
                .setOnlyAlertOnce(ongoing)
                .setPriority(if (ongoing) NotificationCompat.PRIORITY_LOW else NotificationCompat.PRIORITY_HIGH)

            if (pendingIntent != null) {
                builder.setContentIntent(pendingIntent)
            }
            manager.notify(id, builder.build())
        } catch (_: Exception) {
        }
    }

    @ReactMethod
    fun cancelNotification(id: Int) {
        try {
            val manager = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.cancel(id)
        } catch (_: Exception) {
        }
    }

    @ReactMethod
    fun startLiveLocationService(
        title: String,
        body: String,
        sosId: String,
        apiUrl: String,
        authToken: String,
        apiKey: String
    ) {
        try {
            val intent = Intent(reactContext, LiveLocationService::class.java).apply {
                action = LiveLocationService.ACTION_START
                putExtra(LiveLocationService.EXTRA_TITLE, title)
                putExtra(LiveLocationService.EXTRA_BODY, body)
                putExtra(LiveLocationService.EXTRA_SOS_ID, sosId)
                putExtra(LiveLocationService.EXTRA_API_URL, apiUrl)
                putExtra(LiveLocationService.EXTRA_TOKEN, authToken)
                putExtra(LiveLocationService.EXTRA_API_KEY, apiKey)
            }
            ContextCompat.startForegroundService(reactContext, intent)
        } catch (_: Exception) {
            showOngoingNotification(LiveLocationService.NOTIF_ID, "campusguard_updates", title, body, true)
        }
    }

    @ReactMethod
    fun updateLiveLocationService(title: String, body: String) {
        try {
            val intent = Intent(reactContext, LiveLocationService::class.java).apply {
                action = LiveLocationService.ACTION_UPDATE
                putExtra(LiveLocationService.EXTRA_TITLE, title)
                putExtra(LiveLocationService.EXTRA_BODY, body)
            }
            reactContext.startService(intent)
        } catch (_: Exception) {
            showOngoingNotification(LiveLocationService.NOTIF_ID, "campusguard_updates", title, body, true)
        }
    }

    @ReactMethod
    fun stopLiveLocationService() {
        try {
            val intent = Intent(reactContext, LiveLocationService::class.java).apply {
                action = LiveLocationService.ACTION_STOP
            }
            reactContext.startService(intent)
            cancelNotification(LiveLocationService.NOTIF_ID)
        } catch (_: Exception) {
            cancelNotification(LiveLocationService.NOTIF_ID)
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
            val formattedPhones = phonesCsv.split(",", ";")
                .map { it.replace(Regex("[^0-9+]"), "").trim() }
                .filter { it.isNotEmpty() }
                .distinct()
                .joinToString(";")
            val uri = Uri.parse("smsto:${Uri.encode(formattedPhones, ";+")}")
            val intent = Intent(Intent.ACTION_SENDTO, uri).apply {
                putExtra("sms_body", message)
                putExtra("address", formattedPhones)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SMS_ERR", e.message)
        }
    }

    @ReactMethod
    fun sendSosSmsAll(phones: ReadableArray, message: String, promise: Promise) {
        val cleanList = mutableListOf<String>()
        for (i in 0 until phones.size()) {
            val raw = phones.getString(i) ?: continue
            val clean = raw.replace(Regex("[^0-9+]"), "").trim()
            if (clean.isNotEmpty() && !cleanList.contains(clean)) {
                cleanList.add(clean)
            }
        }
        if (cleanList.isEmpty()) {
            val emptyRes = Arguments.createMap().apply {
                putInt("sentCount", 0)
                putInt("total", 0)
                putString("method", "none")
            }
            promise.resolve(emptyRes)
            return
        }

        val hasSmsPerm = ContextCompat.checkSelfPermission(
            reactContext,
            Manifest.permission.SEND_SMS
        ) == PackageManager.PERMISSION_GRANTED

        if (hasSmsPerm) {
            try {
                @Suppress("DEPRECATION")
                val smsManager: SmsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    reactContext.getSystemService(SmsManager::class.java) ?: SmsManager.getDefault()
                } else {
                    SmsManager.getDefault()
                }
                val parts = smsManager.divideMessage(message)
                var sentCount = 0
                for (num in cleanList) {
                    try {
                        if (parts.size > 1) {
                            smsManager.sendMultipartTextMessage(num, null, parts, null, null)
                        } else {
                            smsManager.sendTextMessage(num, null, message, null, null)
                        }
                        sentCount++
                    } catch (_: Exception) {}
                }
                if (sentCount > 0) {
                    val okRes = Arguments.createMap().apply {
                        putInt("sentCount", sentCount)
                        putInt("total", cleanList.size)
                        putString("method", "direct_sms")
                    }
                    promise.resolve(okRes)
                    return
                }
            } catch (_: Exception) {}
        }

        // Fallback to pre-filled multi-recipient SMS composer if direct permission is not granted
        try {
            val sepList = cleanList.joinToString(";")
            val uri = Uri.parse("smsto:${Uri.encode(sepList, ";+")}")
            val intent = Intent(Intent.ACTION_SENDTO, uri).apply {
                putExtra("sms_body", message)
                putExtra("address", sepList)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            val fbRes = Arguments.createMap().apply {
                putInt("sentCount", 0)
                putInt("total", cleanList.size)
                putString("method", "composer")
            }
            promise.resolve(fbRes)
        } catch (e: Exception) {
            promise.reject("SMS_ALL_ERR", e.message ?: "Failed to dispatch SOS SMS")
        }
    }

    @ReactMethod
    fun getFastLastKnownLocation(promise: Promise) {
        try {
            val fine = ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.ACCESS_FINE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED
            val coarse = ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.ACCESS_COARSE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED

            if (!fine && !coarse) {
                val res = Arguments.createMap().apply { putBoolean("live", false) }
                promise.resolve(res)
                return
            }

            val lm = reactContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
            val providers = mutableListOf<String>()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                providers.add(LocationManager.FUSED_PROVIDER)
            }
            providers.add(LocationManager.GPS_PROVIDER)
            providers.add(LocationManager.NETWORK_PROVIDER)
            providers.add(LocationManager.PASSIVE_PROVIDER)

            var best: Location? = null
            for (p in providers) {
                try {
                    val loc = lm?.getLastKnownLocation(p) ?: continue
                    if (best == null || loc.time > best.time) {
                        best = loc
                    }
                } catch (_: Exception) {}
            }

            if (best != null) {
                val map = Arguments.createMap().apply {
                    putDouble("lat", best.latitude)
                    putDouble("lng", best.longitude)
                    putBoolean("live", true)
                }
                promise.resolve(map)
            } else {
                val res = Arguments.createMap().apply { putBoolean("live", false) }
                promise.resolve(res)
            }
        } catch (_: Exception) {
            val res = Arguments.createMap().apply { putBoolean("live", false) }
            promise.resolve(res)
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

    @ReactMethod
    fun pickDocument(promise: Promise) {
        val activity = reactContext.currentActivity
        if (activity == null) {
            promise.reject("NO_ACTIVITY", "Screen not ready to open file picker")
            return
        }
        pendingDocPromise = promise
        try {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
                putExtra(
                    Intent.EXTRA_MIME_TYPES,
                    arrayOf(
                        "application/pdf",
                        "application/vnd.ms-powerpoint",
                        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                        "application/msword",
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                        "image/*"
                    )
                )
            }
            activity.startActivityForResult(intent, DOC_PICK_REQ)
        } catch (e: Exception) {
            pendingDocPromise = null
            promise.reject("PICK_ERR", e.message)
        }
    }

    @ReactMethod
    fun renderPdfPage(sourceDataOrUrl: String, pageIndex: Int, apiKey: String, promise: Promise) {
        Thread {
            var pfd: ParcelFileDescriptor? = null
            var renderer: PdfRenderer? = null
            try {
                val bytes = resolveSourceBytes(sourceDataOrUrl, apiKey)
                val cachePdf = File(reactContext.cacheDir, "smartlib_preview.pdf")
                FileOutputStream(cachePdf).use { it.write(bytes) }
                pfd = ParcelFileDescriptor.open(cachePdf, ParcelFileDescriptor.MODE_READ_ONLY)
                renderer = PdfRenderer(pfd)
                val count = renderer.pageCount
                if (count <= 0) {
                    promise.reject("PDF_EMPTY", "PDF has no pages")
                    return@Thread
                }
                val safeIdx = pageIndex.coerceIn(0, count - 1)
                val page = renderer.openPage(safeIdx)
                val scale = 2
                val w = (page.width * scale).coerceAtLeast(600).coerceAtMost(1440)
                val h = ((w.toDouble() / page.width.coerceAtLeast(1)) * page.height).toInt().coerceAtLeast(400)
                val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                bmp.eraseColor(Color.WHITE)
                page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                page.close()

                val baos = ByteArrayOutputStream()
                bmp.compress(Bitmap.CompressFormat.PNG, 92, baos)
                bmp.recycle()
                val pngB64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)

                val map = Arguments.createMap().apply {
                    putInt("pageCount", count)
                    putInt("pageIndex", safeIdx)
                    putInt("width", w)
                    putInt("height", h)
                    putString("imageDataUrl", "data:image/png;base64,$pngB64")
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("PDF_RENDER_ERR", e.message ?: "Unable to render PDF")
            } finally {
                try { renderer?.close() } catch (_: Exception) {}
                try { pfd?.close() } catch (_: Exception) {}
            }
        }.start()
    }

    @ReactMethod
    fun saveDocumentToDownloads(fileName: String, mimeType: String, sourceDataOrUrl: String, apiKey: String, promise: Promise) {
        Thread {
            try {
                val bytes = resolveSourceBytes(sourceDataOrUrl, apiKey)
                val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
                val resolvedMime = mimeType.ifBlank { guessMime(safeName) }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                        put(MediaStore.Downloads.MIME_TYPE, resolvedMime)
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/CampusGuard")
                    }
                    val uri = reactContext.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        ?: throw Exception("Could not create Downloads entry")
                    reactContext.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                } else {
                    val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "CampusGuard")
                    dir.mkdirs()
                    FileOutputStream(File(dir, safeName)).use { it.write(bytes) }
                }
                val map = Arguments.createMap().apply {
                    putBoolean("ok", true)
                    putString("fileName", safeName)
                    putString("folder", "Downloads/CampusGuard")
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.reject("DL_ERR", e.message ?: "Failed to save document")
            }
        }.start()
    }

    private fun computeBitmapDHash(bmp: Bitmap): String {
        val scaled = Bitmap.createScaledBitmap(bmp, 9, 8, true)
        var hash = 0L
        var bit = 63
        for (y in 0 until 8) {
            for (x in 0 until 8) {
                val p1 = scaled.getPixel(x, y)
                val p2 = scaled.getPixel(x + 1, y)
                val l1 = (Color.red(p1) * 30 + Color.green(p1) * 59 + Color.blue(p1) * 11) / 100
                val l2 = (Color.red(p2) * 30 + Color.green(p2) * 59 + Color.blue(p2) * 11) / 100
                if (l2 > l1) {
                    hash = hash or (1L shl bit)
                }
                bit--
            }
        }
        scaled.recycle()
        return java.lang.String.format("%016x", hash)
    }

    @ReactMethod
    fun getHardwareLocationProof(promise: Promise) {
        Thread {
            try {
                val locMgr = reactContext.getSystemService(Context.LOCATION_SERVICE) as LocationManager
                val hasFine = ContextCompat.checkSelfPermission(reactContext, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                val hasCoarse = ContextCompat.checkSelfPermission(reactContext, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                var best: Location? = null
                if (hasFine || hasCoarse) {
                    val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER)
                    for (p in providers) {
                        try {
                            val cand = locMgr.getLastKnownLocation(p)
                            if (cand != null && (best == null || cand.time > best.time)) best = cand
                        } catch (_: Exception) {}
                    }
                }
                val isMock = if (best != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) best.isMock else @Suppress("DEPRECATION") best.isFromMockProvider
                } else false

                val bssidArray = Arguments.createArray()
                try {
                    val hasWifi = ContextCompat.checkSelfPermission(reactContext, Manifest.permission.ACCESS_WIFI_STATE) == PackageManager.PERMISSION_GRANTED
                    if (hasWifi && hasFine) {
                        val wifiMgr = reactContext.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
                        @Suppress("DEPRECATION")
                        val scans = wifiMgr.scanResults ?: emptyList()
                        for (sr in scans.sortedByDescending { it.level }.take(12)) {
                            if (!sr.BSSID.isNullOrBlank()) bssidArray.pushString(sr.BSSID)
                        }
                    }
                } catch (_: Exception) {}

                val res = Arguments.createMap().apply {
                    if (best != null) {
                        putDouble("lat", best.latitude)
                        putDouble("lng", best.longitude)
                        putDouble("accuracy", best.accuracy.toDouble())
                        putBoolean("live", true)
                    } else {
                        putBoolean("live", false)
                    }
                    putBoolean("isMock", isMock)
                    putArray("nearbyBssids", bssidArray)
                    putDouble("capturedAt", System.currentTimeMillis().toDouble())
                }
                promise.resolve(res)
            } catch (e: Exception) {
                promise.reject("HW_LOC_ERR", e.message ?: "Hardware check failed")
            }
        }.start()
    }

    @ReactMethod
    fun analyzeCapturedMedia(sourceUriOrDataUrl: String, isVideo: Boolean, promise: Promise) {
        Thread {
            try {
                var hasCameraExif = false
                var exifMake = ""
                var exifModel = ""
                var exifDate = ""
                var bitmap: Bitmap? = null

                if (isVideo && sourceUriOrDataUrl.startsWith("content://") || (isVideo && sourceUriOrDataUrl.startsWith("file://"))) {
                    val mmr = MediaMetadataRetriever()
                    try {
                        mmr.setDataSource(reactContext, Uri.parse(sourceUriOrDataUrl))
                        bitmap = mmr.getFrameAtTime(0)
                    } catch (_: Exception) {} finally {
                        try { mmr.release() } catch (_: Exception) {}
                    }
                } else if (sourceUriOrDataUrl.startsWith("data:")) {
                    val bytes = resolveSourceBytes(sourceUriOrDataUrl, "")
                    try {
                        ExifInterface(bytes.inputStream()).let { ex ->
                            exifMake = ex.getAttribute(ExifInterface.TAG_MAKE) ?: ""
                            exifModel = ex.getAttribute(ExifInterface.TAG_MODEL) ?: ""
                            exifDate = ex.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL) ?: ""
                            hasCameraExif = exifMake.isNotBlank() || exifModel.isNotBlank() || exifDate.isNotBlank()
                        }
                    } catch (_: Exception) {}
                    bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                } else {
                    val uri = Uri.parse(sourceUriOrDataUrl)
                    reactContext.contentResolver.openInputStream(uri)?.use { ins ->
                        try {
                            ExifInterface(ins).let { ex ->
                                exifMake = ex.getAttribute(ExifInterface.TAG_MAKE) ?: ""
                                exifModel = ex.getAttribute(ExifInterface.TAG_MODEL) ?: ""
                                exifDate = ex.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL) ?: ""
                                hasCameraExif = exifMake.isNotBlank() || exifModel.isNotBlank() || exifDate.isNotBlank()
                            }
                        } catch (_: Exception) {}
                    }
                    reactContext.contentResolver.openInputStream(uri)?.use { ins ->
                        bitmap = BitmapFactory.decodeStream(ins)
                    }
                }

                var dHash = ""
                val labelsArr = Arguments.createArray()
                if (bitmap != null) {
                    val bmp = bitmap!!
                    dHash = computeBitmapDHash(bmp)
                    val latch = CountDownLatch(1)
                    try {
                        val labeler = ImageLabeling.getClient(ImageLabelerOptions.DEFAULT_OPTIONS)
                        val inputImg = InputImage.fromBitmap(bmp, 0)
                        labeler.process(inputImg)
                            .addOnSuccessListener { labels ->
                                for (lbl in labels.take(6)) {
                                    val m = Arguments.createMap().apply {
                                        putString("label", lbl.text)
                                        putDouble("confidence", lbl.confidence.toDouble())
                                    }
                                    labelsArr.pushMap(m)
                                }
                                latch.countDown()
                            }
                            .addOnFailureListener { latch.countDown() }
                        latch.await(3, TimeUnit.SECONDS)
                    } catch (_: Exception) {}
                    bmp.recycle()
                }

                val out = Arguments.createMap().apply {
                    putString("mediaPhash", dHash)
                    putBoolean("hasCameraExif", hasCameraExif)
                    putString("exifMake", exifMake)
                    putString("exifModel", exifModel)
                    putString("exifDate", exifDate)
                    putArray("mlLabels", labelsArr)
                }
                promise.resolve(out)
            } catch (e: Exception) {
                promise.reject("ANALYZE_ERR", e.message ?: "Media analysis failed")
            }
        }.start()
    }

    @ReactMethod
    fun startAudioCapture(promise: Promise) {
        try {
            if (isAudioRecording) {
                promise.resolve(true)
                return
            }
            if (ContextCompat.checkSelfPermission(reactContext, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                promise.reject("AUDIO_PERM", "Microphone permission is required")
                return
            }
            val outFile = File(reactContext.cacheDir, "evidence_${System.currentTimeMillis()}.m4a")
            val rec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(reactContext)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }
            rec.setAudioSource(MediaRecorder.AudioSource.MIC)
            rec.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            rec.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            rec.setAudioEncodingBitRate(64000)
            rec.setAudioSamplingRate(16000)
            rec.setMaxDuration(15000)
            rec.setOutputFile(outFile.absolutePath)
            rec.prepare()
            rec.start()

            activeRecorder = rec
            activeAudioFile = outFile
            audioRecordingStartMs = System.currentTimeMillis()
            isAudioRecording = true
            ampSamples.clear()
            motionSamples.clear()

            Thread {
                val sensorMgr = reactContext.getSystemService(Context.SENSOR_SERVICE) as SensorManager
                val accel = sensorMgr.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
                val listener = object : SensorEventListener {
                    override fun onSensorChanged(event: SensorEvent) {
                        val mag = sqrt(
                            (event.values[0] * event.values[0] +
                             event.values[1] * event.values[1] +
                             event.values[2] * event.values[2]).toDouble()
                        )
                        synchronized(motionSamples) { motionSamples.add(mag) }
                    }
                    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
                }
                if (accel != null) sensorMgr.registerListener(listener, accel, SensorManager.SENSOR_DELAY_UI)
                try {
                    while (isAudioRecording) {
                        try {
                            val amp = activeRecorder?.maxAmplitude ?: 0
                            synchronized(ampSamples) { ampSamples.add(amp) }
                        } catch (_: Exception) {}
                        Thread.sleep(150)
                    }
                } finally {
                    if (accel != null) sensorMgr.unregisterListener(listener)
                }
            }.start()

            promise.resolve(true)
        } catch (e: Exception) {
            isAudioRecording = false
            promise.reject("AUDIO_START_ERR", e.message ?: "Failed to start audio recorder")
        }
    }

    @ReactMethod
    fun stopAudioCapture(promise: Promise) {
        Thread {
            try {
                isAudioRecording = false
                try { activeRecorder?.stop() } catch (_: Exception) {}
                try { activeRecorder?.release() } catch (_: Exception) {}
                activeRecorder = null

                val file = activeAudioFile
                activeAudioFile = null
                if (file == null || !file.exists()) {
                    promise.reject("AUDIO_NO_FILE", "No recorded audio file")
                    return@Thread
                }
                val bytes = file.readBytes()
                val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
                val durationMs = (System.currentTimeMillis() - audioRecordingStartMs).coerceAtLeast(1L)

                val amps = synchronized(ampSamples) { ampSamples.toList() }
                val peakAmp = amps.maxOrNull() ?: 0
                val avgRms = if (amps.isNotEmpty()) amps.average() / 32767.0 else 0.0
                val silentRatio = if (amps.isNotEmpty()) amps.count { it < 80 }.toDouble() / amps.size.toDouble() else 0.0

                val mots = synchronized(motionSamples) { motionSamples.toList() }
                val motionVar = if (mots.size > 1) {
                    val mean = mots.average()
                    mots.sumOf { (it - mean) * (it - mean) } / mots.size
                } else 0.05

                file.delete()

                val res = Arguments.createMap().apply {
                    putString("dataUrl", "data:audio/mp4;base64,$b64")
                    putString("fileName", "MIC_${System.currentTimeMillis()}.m4a")
                    putString("mimeType", "audio/mp4")
                    putInt("durationMs", durationMs.toInt())
                    putDouble("avgRms", avgRms)
                    putInt("peakAmplitude", peakAmp)
                    putDouble("silenceRatio", silentRatio)
                    putBoolean("ambientNoiseDetected", silentRatio < 0.85)
                    putDouble("motionVariance", motionVar)
                    putDouble("capturedAt", System.currentTimeMillis().toDouble())
                }
                promise.resolve(res)
            } catch (e: Exception) {
                promise.reject("AUDIO_STOP_ERR", e.message ?: "Failed to finish audio capture")
            }
        }.start()
    }
}
