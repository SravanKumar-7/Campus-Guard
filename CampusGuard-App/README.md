# CampusGuard App

Mobile-app build of the CampusGuard web page (same colours, fonts, screens and logic).

## Run / install as a PWA
Serve `www/` over HTTPS (Netlify, Vercel, GitHub Pages) or locally: `npx serve www`.
Open on a phone -> browser menu -> **Add to Home Screen**. It then runs full-screen and offline.

## Build a real Android / iOS app (Capacitor)
    npm install
    npx cap add android      # and/or: npx cap add ios
    npx cap sync
    npx cap open android     # Android Studio -> Build -> Build APK(s)

For GPS in SOS add `ACCESS_FINE_LOCATION` to AndroidManifest.xml (Android) / a location usage string in Info.plist (iOS).
Data is stored on the device (localStorage); a backend is needed to share reports between phones.
