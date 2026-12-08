package edu.vits.campusguard

import android.app.Application
import android.content.Context
import androidx.core.content.pm.PackageInfoCompat
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import java.io.File

class MainApplication : Application(), ReactApplication {

  private fun getInstalledBinaryCode(): Int {
    return try {
      val info = packageManager.getPackageInfo(packageName, 0)
      PackageInfoCompat.getLongVersionCode(info).toInt()
    } catch (_: Exception) {
      0
    }
  }

  private fun resolveOtaBundlePath(): String? {
    return try {
      val prefs = getSharedPreferences("campusguard_ota", Context.MODE_PRIVATE)
      val otaBinary = prefs.getInt("ota_binary_version", -1)
      val curBinary = getInstalledBinaryCode()
      val otaBundle = File(filesDir, "ota/index.android.bundle")
      if (!otaBundle.exists() || otaBundle.length() < 100_000L) {
        null
      } else if (curBinary > 0 && otaBinary != curBinary) {
        // Newer native APK binary was installed -> discard older OTA bundle
        otaBundle.delete()
        prefs.edit().remove("ota_version").remove("ota_binary_version").putInt("boot_attempts", 0).apply()
        null
      } else {
        val attempts = prefs.getInt("boot_attempts", 0)
        if (attempts >= 2) {
          // Crash-loop guard: roll back to built-in APK bundle
          otaBundle.delete()
          prefs.edit().remove("ota_version").putInt("boot_attempts", 0).apply()
          null
        } else {
          prefs.edit().putInt("boot_attempts", attempts + 1).apply()
          otaBundle.absolutePath
        }
      }
    } catch (_: Exception) {
      null
    }
  }

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          add(CampusNativePackage())
        },
      jsBundleFilePath = resolveOtaBundlePath(),
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
}
