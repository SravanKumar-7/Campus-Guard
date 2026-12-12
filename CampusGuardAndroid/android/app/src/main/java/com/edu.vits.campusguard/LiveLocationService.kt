package edu.vits.campusguard

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

class LiveLocationService : Service() {

    companion object {
        const val NOTIF_ID = 9910
        const val CHANNEL_ID = "campusguard_live_location"
        const val ACTION_START = "edu.vits.campusguard.LIVE_LOC_START"
        const val ACTION_UPDATE = "edu.vits.campusguard.LIVE_LOC_UPDATE"
        const val ACTION_STOP = "edu.vits.campusguard.LIVE_LOC_STOP"

        const val EXTRA_TITLE = "title"
        const val EXTRA_BODY = "body"
        const val EXTRA_SOS_ID = "sosId"
        const val EXTRA_API_URL = "apiUrl"
        const val EXTRA_TOKEN = "authToken"
        const val EXTRA_API_KEY = "apiKey"
    }

    private val handler = Handler(Looper.getMainLooper())
    private var currentTitle = "Sharing Live Location"
    private var currentBody = "Actively sharing live location with CampusGuard safety team."
    private var sosId = ""
    private var apiUrl = ""
    private var authToken = ""
    private var apiKey = ""
    private var netLostNotified = false

    private val ticker = object : Runnable {
        override fun run() {
            Thread { pushBackgroundTick() }.start()
            handler.postDelayed(this, 6000L)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                handler.removeCallbacks(ticker)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_REMOVE)
                } else {
                    @Suppress("DEPRECATION")
                    stopForeground(true)
                }
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_UPDATE -> {
                currentTitle = intent.getStringExtra(EXTRA_TITLE) ?: currentTitle
                currentBody = intent.getStringExtra(EXTRA_BODY) ?: currentBody
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.notify(NOTIF_ID, buildNotification(currentTitle, currentBody))
                return START_STICKY
            }
            else -> {
                currentTitle = intent?.getStringExtra(EXTRA_TITLE) ?: currentTitle
                currentBody = intent?.getStringExtra(EXTRA_BODY) ?: currentBody
                sosId = intent?.getStringExtra(EXTRA_SOS_ID) ?: sosId
                apiUrl = intent?.getStringExtra(EXTRA_API_URL) ?: apiUrl
                authToken = intent?.getStringExtra(EXTRA_TOKEN) ?: authToken
                apiKey = intent?.getStringExtra(EXTRA_API_KEY) ?: apiKey
                netLostNotified = false

                ensureChannel()
                val notif = buildNotification(currentTitle, currentBody)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
                } else {
                    startForeground(NOTIF_ID, notif)
                }
                handler.removeCallbacks(ticker)
                if (sosId.isNotBlank() && apiUrl.isNotBlank() && authToken.isNotBlank()) {
                    handler.postDelayed(ticker, 6000L)
                }
                return START_STICKY
            }
        }
    }

    override fun onDestroy() {
        handler.removeCallbacks(ticker)
        super.onDestroy()
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                val ch = NotificationChannel(
                    CHANNEL_ID,
                    "Live Location Sharing",
                    NotificationManager.IMPORTANCE_LOW
                ).apply {
                    description = "Ongoing notification shown while live location sharing is active"
                    setShowBadge(false)
                }
                nm.createNotificationChannel(ch)
            }
        }
    }

    private fun buildNotification(title: String, body: String): Notification {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val pendingIntent = if (launchIntent != null) {
            PendingIntent.getActivity(this, NOTIF_ID, launchIntent, pendingFlags)
        } else null

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)

        if (pendingIntent != null) {
            builder.setContentIntent(pendingIntent)
        }
        return builder.build()
    }

    private fun hasInternet(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun getLatestLocation(): Location? {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!fine && !coarse) return null
        val lm = getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        val providers = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) providers.add(LocationManager.FUSED_PROVIDER)
        providers.add(LocationManager.GPS_PROVIDER)
        providers.add(LocationManager.NETWORK_PROVIDER)
        providers.add(LocationManager.PASSIVE_PROVIDER)
        var best: Location? = null
        for (p in providers) {
            try {
                val loc = lm.getLastKnownLocation(p) ?: continue
                if (best == null || loc.time > best.time) best = loc
            } catch (_: Exception) {}
        }
        return best
    }

    private fun pushBackgroundTick() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (!hasInternet()) {
            if (!netLostNotified) {
                netLostNotified = true
                nm.notify(
                    NOTIF_ID,
                    buildNotification(
                        "⚠️ Live Location Paused",
                        "Internet connection lost. Live location will resume automatically once back online."
                    )
                )
            }
            return
        }
        val loc = getLatestLocation() ?: return
        try {
            val endpoint = "${apiUrl.trimEnd('/')}/sos/$sosId/location"
            val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "PATCH"
                connectTimeout = 8000
                readTimeout = 8000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Authorization", "Bearer $authToken")
                if (apiKey.isNotBlank()) setRequestProperty("apikey", apiKey)
            }
            val payload = JSONObject().apply {
                put("lat", loc.latitude)
                put("lng", loc.longitude)
            }.toString()
            OutputStreamWriter(conn.outputStream).use { it.write(payload) }
            val code = conn.responseCode
            conn.disconnect()
            if (code in 200..299 && netLostNotified) {
                netLostNotified = false
                nm.notify(NOTIF_ID, buildNotification(currentTitle, currentBody))
            }
        } catch (_: Exception) {
            if (!netLostNotified) {
                netLostNotified = true
                nm.notify(
                    NOTIF_ID,
                    buildNotification(
                        "⚠️ Live Location Paused",
                        "Unable to reach server. Live location will resume automatically when connection returns."
                    )
                )
            }
        }
    }
}
