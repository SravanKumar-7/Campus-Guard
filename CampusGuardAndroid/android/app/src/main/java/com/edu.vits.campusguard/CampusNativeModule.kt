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
import androidx.core.app.NotificationCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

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
}
