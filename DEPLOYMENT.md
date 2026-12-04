# CampusGuard — Native Android App & Backend Deployment Guide

**Institution:** Vignan Institute of Technology and Science  
**Package / Application ID:** `edu.vits.campusguard`  
**Stack:** React Native (TypeScript, New Architecture + Hermes) + Native Kotlin Android Modules + Node.js 22 / SQLite REST API

---

## 1. Project Structure

- `CampusGuardAndroid/` — Complete native Android mobile app (React Native 0.88.1)
  - `App.tsx` — Root navigation shell, hardware back handling, animated splash screen, toast & modal overlays
  - `src/constants/theme.ts` & `campusData.ts` — Design tokens, colors, fonts (`Bricolage Grotesque`, `Inter`, `Instrument Serif`), campus/block metadata, multilingual AI triage, first-aid guide, national helplines
  - `src/context/AppContext.tsx` — Centralized state, offline-first cache (`AsyncStorage`), live GPS location watcher, Safe Walk countdown, Safe Call timer/ringtone, SOS dispatching, and backend synchronization
  - `src/native/CampusNative.ts` — Bridge to Android runtime permissions, GPS, Camera/Gallery, native notifications, ringtone, clipboard, SMS composer, dialer, WhatsApp, and Maps
  - `src/screens/LandingAuthScreen.tsx` — Campus Overview landing page, 3-role authentication (`Student`, `Coordinator`, `Admin`), and Backend Server URL settings (`⚙️`)
  - `src/screens/student/` — `StudentHomeScreen`, `ReportFormAndConfirmationScreen`, `MyReportsScreen`, `SosScreen`, `SafeWalkAndCallScreens`, `AidHelplineProfileScreens`
  - `src/screens/admin/` — `CoordinatorDashboardScreen`, `AdminDashboardScreen`, `AdminPanels`
  - `android/app/src/main/java/com/edu.vits.campusguard/CampusNativeModule.kt` — Native Kotlin module for Android Notification Channels, `RingtoneManager`, `ClipboardManager`, and `smsto:` dispatch
- `CampusGuard-Backend/` — Production REST API + SQLite (`node:sqlite`) database
  - `src/server.js`, `src/db.js`, `src/routes/{auth,student,reports,sos,admin}.js`, `Dockerfile`, `tests/api.test.js`

---

## 2. Running the Backend Server

### Local Development
```powershell
cd "d:\IEC - SustainOps\CampusGuard-Backend"
copy .env.example .env
npm install
npm start
```
The API listens on `http://0.0.0.0:4000`:
- Android Emulator reaches it at `http://10.0.2.2:4000/api` (default in app).
- Physical Android device on the same Wi-Fi can set `http://<YOUR_PC_LAN_IP>:4000/api` via the `⚙️` icon on the Login screen.

### Production Cloud Deployment (Docker / Render / Railway / VPS)
1. Deploy `CampusGuard-Backend/` using the included `Dockerfile`.
2. Set environment variables:
   - `PORT=4000`
   - `JWT_SECRET=<strong-random-64-char-secret>`
   - `OTP_DEBUG_ECHO=false` (integrate an SMS gateway like MSG91 / Twilio in `src/routes/auth.js` for live student OTP delivery)
   - `DB_PATH=/data/campusguard.db` (mount a persistent volume at `/data`)
3. Serve behind HTTPS (e.g. Render/Railway TLS or Nginx + Let's Encrypt). Note that Android `network_security_config.xml` enforces HTTPS for all external production domains.
4. Set `DEFAULT_API_BASE_URL` in `CampusGuardAndroid/src/services/api.ts` to your production `https://.../api` endpoint before your final store build.

---

## 3. Running & Testing the Android App

```powershell
cd "d:\IEC - SustainOps\CampusGuardAndroid"
npm install
npx tsc --noEmit
npx react-native run-android
```

---

## 4. Release Signing & Google Play Store `.aab` Build

### Signing Configuration
Release signing is configured in `CampusGuardAndroid/android/app/build.gradle` via `android/keystore.properties` (excluded from Git via `.gitignore`, with `android/keystore.properties.example` as template).

To generate your own dedicated Play Store upload keystore:
```powershell
keytool -genkeypair -v -storetype PKCS12 `
  -keystore CampusGuardAndroid\android\app\campusguard-upload.keystore `
  -alias campusguard-upload -keyalg RSA -keysize 2048 -validity 10000
```
Update `CampusGuardAndroid/android/keystore.properties` with your store/key passwords and keep a secure offline backup of the `.keystore` file.

### Building the Signed Release Android App Bundle (`.aab`)
```powershell
cd "d:\IEC - SustainOps\CampusGuardAndroid\android"
.\gradlew.bat bundleRelease
```
The Play-ready bundle is generated at:
`CampusGuardAndroid/android/app/build/outputs/bundle/release/app-release.aab`

### Building a Release APK for Direct Device Testing
```powershell
cd "d:\IEC - SustainOps\CampusGuardAndroid\android"
.\gradlew.bat assembleRelease
```

---

## 5. Google Play Console Submission Checklist

1. **App Signing:** Enroll in **Play App Signing** in Google Play Console and upload `app-release.aab` to an Internal Testing track first.
2. **Data Safety & Privacy Policy:** Host a privacy policy URL disclosing collection of student profile details, incident reports/photos, and GPS coordinates during active SOS/Safe Walk sessions.
3. **Permissions Justification:**
   - `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION`: Attaching live GPS coordinates to Emergency SOS alerts.
   - `POST_NOTIFICATIONS`: Critical SOS alerts, Safe Walk expiry warnings, Safe Call ring notifications, and report status updates.
   - `CAMERA` / `READ_MEDIA_IMAGES`: Attaching incident photo evidence and updating student profile photos.
4. **Store Listing Assets:**
   - App Name: `CampusGuard`
   - High-res icon (`512x512` PNG available in `CampusGuard-App/www/icons/icon-512.png`), feature graphic (`1024x500`), and Android phone screenshots.
5. **Version Bumps:** Increment `versionCode` and `versionName` in `CampusGuardAndroid/android/app/build.gradle` before each subsequent Play Store upload.
