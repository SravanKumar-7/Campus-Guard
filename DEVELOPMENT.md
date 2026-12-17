# CampusGuard — Development & Release Log

This document records every change made to the **CampusGuard** platform (`CampusGuardAndroid`, `CampusGuard-Backend`, and live **Supabase PostgreSQL + Edge Functions**) chronologically. Every future update must append a new entry here.

---

## v1.0.6 (Signed Release APK) — WhatsApp-Style Anonymous Group Chat, 5-Layer Media/Audio/Place Anti-Fake & Knowledge Admin AI
**Date:** 2026-12-16  
**APK Version:** `versionCode 7` · `versionName "1.0.6"` · File: `CampusGuard-v1.0.6.apk`  
**Upgrade Mode:** Direct in-place update over `v1.0.3` / `v1.0.4` / `v1.0.5` (same `applicationId edu.vits.campusguard` & release signing key — no uninstall required; `MainApplication.kt` auto-clears older OTA bundles cleanly).  
**Live OTA History:** Builds cleanly on top of Cloud OTA #6 (`ota_version_code 6`).  

### What Changed
- **WhatsApp-Style Anonymous Group Chat (`AnonymousChatModal.tsx`, `MyReportsScreen.tsx`, `CoordinatorDashboardScreen.tsx`, `ActivityHistoryView.tsx`, `index.ts`, `reports.js`):**
  - Removed E2EE; kept chat enabled strictly on **anonymous reports (`r.anon`)** between the Student (**`"Anonymous"`**) and **all assigned Coordinator(s)** (forming a 3-member group when 2 coordinators are assigned).
  - Replaced inline chat rows with a **`💬 Chat`** button opening a full WhatsApp-style group chat screen (`#075E54` header, `#ECE5DD` wallpaper, message bubbles, sender name labels, timestamps, `✓✓` checkmarks, 3.5s live sync, and WhatsApp-style group notifications).
  - Automatically disables sending messages (`403`) when the report is marked **Resolved** while keeping the full chat transcript saved view-only in **Full History**.
- **5-Layer Image, Video, Audio, Description & Place Verification (Layers 1, 2 & 3):**
  - **Layer 1 (`CampusNativeModule.kt`, `CampusNative.ts`, `AndroidManifest.xml`, `build.gradle`, `ReportFormAndConfirmationScreen.tsx`):** Added native **Live Audio Recorder** (`MediaRecorder` + mic RMS/silence check + accelerometer motion variance), **64-bit Perceptual `dHash`**, **EXIF camera extraction** (`androidx.exifinterface`), **Google ML Kit On-Device Image Labeling** (`com.google.mlkit:image-labeling:17.0.9`), **Anti-Mock-GPS check**, **Wi-Fi BSSID scan**, and **`UNVERIFIED_GALLERY`** tagging.
  - **Supabase (`colleges`, `reports`, `campus_zone_embeddings` with `pgvector 0.8.2`):** Added campus geofence polygon, block coordinate bounds, Wi-Fi BSSID registry, duplicate `media_phash` index, audio payload/meta, description coherence analysis, and 5-layer forensics JSON.
  - **Layer 2 (`CampusGuard-ML-Service/` Python FastAPI):** Created standalone FastAPI service (`/verify-image`, `/verify-video`, `/verify-audio`, `/verify-report`, `/embed-zone`) with `dHash`, FFT Moire screen-replay detector, JPEG ELA, OpenCV video keyframe temporal check, audio silence-floor anti-spoof, plus optional Hugging Face `umm-maybe/AI-image-detector`, `AASIST/Wav2Vec2`, and CLIP `pgvector` campus zone similarity.
  - **Layer 3 Hook (`campusguard-api`):** Optional borderline (`40–75%`) critical emergency tie-breaker hook (`TIEBREAKER_API_URL`) while auto-verifying clear live captures (`0–25%` risk) and holding `>75%` or duplicate `pHash` / Mock-GPS for Admin.
- **Zero-Cost Knowledge-Powered Admin AI Assistant (`adminKnowledge.js`, `index.ts`, `AppContext.tsx`):**
  - Embedded structured `APP_KNOWLEDGE_BASE` answering feature/workflow questions (*WhatsApp chat, 5-layer media forensics, leave verification, 1-day Temp Admin, Offline Outbox, SOS, SmartLib, Carpool, Spam guard, OTA*) alongside live database analytics at **\$0 external LLM cost**.

---

## v1.0.5-ota5 (Live Cloud OTA #5) — Offline Report Auto-Sync & Delete, 1-Day Admin Impersonate Delegation & Verified Coordinator Leave
**Date:** 2026-12-10  
**OTA Version:** `ota_version_code 5` (`min_binary_version 4`, `max_binary_version 6`)  
**Live Supabase Edge Function:** `campusguard-api` (Version 11)

### What Changed
- **Offline Report Outbox (Save Offline → Auto-Send → Delete Local Copy Immediately) (`AppContext.tsx`, `MyReportsScreen.tsx`, `types/index.ts`):**
  - Reports submitted while offline are stored cleanly in an AsyncStorage outbox (`campusguard.offline_report_outbox.v1`) and shown with an `Offline Draft — Pending Upload` banner.
  - As soon as the phone reconnects to internet (on 4s sync tick, pull-to-refresh, or app resume), `flushOfflineReportOutbox()` automatically posts each queued report to `POST /reports`, **immediately deletes the local outbox entry and temporary draft from phone storage**, replaces it with the server report, and pops a confirmation notification.
- **Admin Testing Panel, 1-Day Temporary Admin Delegation & Read-Only Impersonate Mode (`AdminDashboardScreen.tsx`, `AdminPanels.tsx`, `SmartLibManagerPanel.tsx`, `index.ts`, `admin.js`, `schema.sql`):**
  - Added **Testing & Proxy (`testing`)** panel in Admin Navigation Drawer and Supabase `public.admin_delegations`.
  - When Admin is away for a day, they can select any coordinator as **1-Day Acting Temporary Admin**, toggle checkboxes for **which Admin sections they can see**, and preview the exact view via **`🎭 Impersonate Temp View`**.
  - Enforced **strict Read-Only mode** in both UI and backend (`HTTP 403` on mutations): Acting Temporary Admin can only view the enabled Admin pages and download the `.csv` report file (`GET /admin/export-csv`).
- **Verified Coordinator Absent / Multi-Day Leave, Auto-Expiry & Student Urgent Reassignment (`CoordinatorDashboardScreen.tsx`, `AdminPanels.tsx`, `MyReportsScreen.tsx`, `index.ts`, `student.js`, `reports.js`, `db.js`):**
  - Added `on_leave`, `leave_approved`, `leave_until`, `leave_reason` on `public.staff` and `paused_on_leave`, `urgent_reassign_requested` on `public.reports`.
  - **Leave-Letter Verification (`AdminTeamPanel` & `POST /admin/staff/:id/leave`):** Admin maintains the Verified On-Leave Coordinator list from leave letters for `N` days, preventing coordinators from faking absence. Coordinators cannot turn on Absent mode (`403`) unless Admin verified their leave.
  - **Auto-Skip & Auto-Expiry:** New reports skip absent coordinators during auto-assignment, and coordinator absence automatically disables once the approved days end (`clearExpiredLeavesAndDelegations`).
  - **Paused Report Notice & Urgent Student Reassignment (`POST /reports/:id/request-reassign`):** Affected students receive a **`⏸️ Coordinator On Leave`** notification and see a paused notice on their report in **My Reports**, with an **`⚡ Request Urgent Reassignment`** button that immediately routes the case to another active wing coordinator (or alerts Admin urgently if all wing staff are away).

---

## v1.0.5-ota4 (Live Cloud OTA #4) — Settings Page, Dark/Light Theme, Auto-Scroll Keyboard & Clean Notifications
**Date:** 2026-12-10  
**OTA Version:** `ota_version_code 4` (`min_binary_version 4`, `max_binary_version 6`)

### What Changed
- **Automatic Keyboard Auto-Scrolling (`UI.tsx`, `App.tsx`, `LandingAuthScreen.tsx`, `CoordinatorDashboardScreen.tsx`, `AdminDashboardScreen.tsx`):** Added `useAutoScrollFocusedInput` measuring any active `TextInput` against keyboard height so tapping OTP, Description, or form bars automatically scrolls them cleanly above the keyboard.
- **Dark Mode & Light Mode Shifter + Full Settings Page (`SettingsScreen.tsx`, `theme.ts`, `UI.tsx`):** Added persisted Light/Dark theme switching (`campusguard.dark_mode`) across all screens/components plus a complete Settings screen (Theme Shifter, Version Info, Live Cloud Updates, Sync Now, Safety/Location/Notification toggles, Permissions, History/Profile shortcuts, Cache clear, Log Out) in Student, Coordinator, and Admin drawers and Login settings.
- **Notification Cleanup, CSV Download Alert & Internet-Loss Alert (`AppContext.tsx`, `AdminPanels.tsx`, `CampusNativeModule.kt`, `LiveLocationService.kt`):**
  - Fired a real Android notification when Admin downloads a `.csv` report file (`✅ CSV File Downloaded`).
  - Removed confusing raw GPS coordinates and internal codes from live location/SOS notifications in favor of plain human messages.
  - Added `LiveLocationService.kt` (Android Foreground Service, pending next APK build when requested) + ongoing notification support (`showOngoingNotification`, `cancelNotification`) so live location stays pinned non-removably like WhatsApp while active, pauses with a **`⚠️ Live Location Paused — No Internet`** alert when connectivity drops, and resumes cleanly when online.

---

## v1.0.5-ota3 (Live Cloud OTA #3) — Fixed Post-OTA GitHub 404 Popup
**Date:** 2026-12-09  
**OTA Version:** `ota_version_code 3` (`min_binary_version 4`, `max_binary_version 6`)

### What Changed
- Fixed the bug where applying a cloud OTA update and restarting immediately triggered a fallback `"Download & Install Update"` APK modal pointing to an unpublished GitHub Release (`404 Not Found`).
- Added `public.app_releases.apk_published` (`DEFAULT false`) and updated `GET /app/version` on `campusguard-api` so browser APK download prompts only appear when a verified `.apk` release is explicitly published.
- Updated `AppContext.tsx` to include `&ota=` in `/app/version` checks cleanly.

---

## v1.0.5-ota2 (Live Cloud OTA #2) — No-Reinstall Update to Phones
**Date:** 2026-12-09  
**OTA Version:** `ota_version_code 2` (`min_binary_version 4`, `max_binary_version 6`)

### What Changed
- Published live cloud OTA bundle (`1.0.5-ota2`) directly to Supabase `public.ota_releases` so phones already running `v1.0.3`, `v1.0.4`, or `v1.0.5` receive the **YouTube-style Full History Page**, **Coordinator & Admin In-Progress + Solved filters**, **Admin `.csv` file export** (with Share fallback on older APKs), and **SOS fallback multi-contact dispatch** automatically inside the app without reinstalling an APK.

---

## v1.0.5 — Instant Multi-Contact SOS & YouTube-Style Full Activity History
**Date:** 2026-12-09  
**APK Version:** `versionCode 6` · `versionName "1.0.5"`

### 1. Instant Multi-Contact SOS Dispatch
- Eliminated the 6–14 second SOS delay by adding native `getFastLastKnownLocation()` (`LocationManager` cached GPS/Network/Fused lookup) in `CampusNativeModule.kt` and refining high-accuracy GPS asynchronously in the background via `PATCH /sos/:id/location`.
- Added `SEND_SMS` permission (`AndroidManifest.xml`) and `sendSosSmsAll()` using `SmsManager` (`divideMessage` + multipart text dispatch) so emergency live-location SMS sends immediately to **every** trusted contact simultaneously (with `;`-separated composer fallback if `SEND_SMS` is not granted yet).
- Also wired trusted-contact SMS dispatch for Safe Walk expiry and Safe Call alerts, plus a **"Send Location SMS to All"** button on the Active SOS card (`SosScreen.tsx`).

### 2. Full Chronological History Page & Coordinator/Admin Case Filters
- Added `ActivityHistoryView.tsx` & `StudentHistoryScreen`: a chronological timeline grouped by **Today**, **Yesterday**, **This Week**, and **Earlier** with live search, filter chips (**All**, **In Progress**, **Solved**, **Reports**, **SOS**, **Carpool**, **SmartLib**), expandable cards showing step-by-step progress timelines (`r.log`), chats, photos, and map links.
- Added **Full History** (`🕒`) to Student Home/Drawer, Coordinator Drawer, and Admin Drawer.
- Updated `CoordinatorDashboardScreen.tsx` so **All Cases** displays Received, In Review, and **Solved** cases right on the main screen with quick filter tabs (**All**, **Open**, **In Review**, **Solved**, **High**, **Escalated**).
- Updated `AdminPanels.tsx` (`AdminReportsPanel`) with **Status Filter** chips (**All**, **In Progress**, **Received**, **In Review**, **Solved**) and expanded **Progress & Resolution History** logs directly on each report card.

### 3. Real `.csv` File Export in Admin Reports
- Updated Admin **Export .CSV File** (`AdminPanels.tsx`, `CampusNative.ts`) to save an actual UTF-8 (with BOM) `.csv` file (`CampusGuard_Reports_<COLLEGE>_<DATE>.csv`) directly to `Downloads/CampusGuard/` using native `saveDocumentToDownloads`, while keeping CSV preview, Copy CSV, and Share Text options. *(Pending next APK/OTA build on user's command.)*

---

## v1.0.4 — Single Launch Screen, Login College Selector, Scoped Anonymous, Upgraded Carpool & SmartLib
**Date:** 2026-12-08  
**APK Version:** `versionCode 5` · `versionName "1.0.4"`  
**Live Supabase Edge Function:** `campusguard-api` (Version 7+)

### 1. Smooth Single-Logo Entry, Pre-Login Dashboard & Login College Selector
- Removed the duplicate JS splash overlay (`splashDone`) so the native Android splash fades cleanly into the **CampusGuard Pre-Login Overview Dashboard** (`App.tsx`, `LandingAuthScreen.tsx`).
- Kept the pre-login Overview Dashboard (How CampusGuard Works, Active Response Wings, Student / Administration / Coordinator Login buttons) without the college dropdown, and placed the **Select College** dropdown exclusively inside the **Login Page**.

### 2. Anonymous Reporting Scoped to Subhadra Shakti Only
- Removed the anonymous reporting switch from Green Campus, Anti-Drug, Campus Wellbeing, and Campus Medical (`ReportFormAndConfirmationScreen.tsx`).
- Enabled anonymous reporting exclusively for **Subhadra Shakti (Women's Wing)** (`mod === 'women'`), enforced in both `AppContext.tsx` and backend/Edge Function `POST /reports`.

### 3. Upgraded Car & Bike Pooling (`RidePoolScreen.tsx`)
- Added quick filter tabs (**Open**, **My Rides**, **All**, **Completed**), Verified Student ID tags, co-rider call shortcuts, `🛡️ Share Trip` safety share, quick route presets, and driver **`✓ Complete`** (`POST /rides/:id/complete`).

### 4. SmartLib Document Hub (Replaced Question Papers)
- Renamed Question Papers to **SmartLib** across Student Home, Navigation Drawer, Coordinator Dashboard, and Admin Dashboard.
- Auto-matches students to their **Branch & Semester** from their profile with one-tap chips (`Sem 1`–`Sem 8` and `PQP`, `Model Paper`, `Material PDF`, `PPT`, `Lab Manual`)—no manual searching required.
- Restricted uploads and deletions (`POST /papers`, `DELETE /papers/:id`) strictly to **Coordinators & Admins** (`SmartLibManagerPanel.tsx`); students get read/view/download access (`HTTP 403` if a student attempts upload).
- Added native Android in-app **PDF page-by-page viewer** (`PdfRenderer`), image preview, document file picker, and **`Downloads/CampusGuard`** saver (`CampusNativeModule.kt`, `SmartLibViewerModal.tsx`).
- Added `max_binary_version` on `public.ota_releases` so OTA updates target their matching binary build cleanly.
- Configured automatic versioned APK naming (`CampusGuard-v<versionName>.apk`, producing `CampusGuard-v1.0.4.apk`) in `CampusGuardAndroid/android/app/build.gradle`.

---

## v1.0.3-ota1 (Live OTA #1) — Instant 4-Second Live Notification Sync
**Date:** 2026-12-08  
**OTA Version:** `ota_version_code 1` (applies live inside `v1.0.3` Build 4 without reinstalling APK)

### What Changed
- Eliminated notification & report sync delay across phones: added automatic 4-second live background sync (`syncBootstrapQuietly`) whenever the app is open, plus immediate sync on app foreground resume and report submission.
- New notifications trigger instant Android notification banners as soon as they arrive.

---

## v1.0.3 — Built-In Live Over-The-Air (OTA) App Updates
**Date:** 2026-12-08  
**APK Version:** `versionCode 4` · `versionName "1.0.3"`  
**Live Supabase Edge Function:** `campusguard-api` (Version 4)

### What Changed
- **No More Manual APK Reinstalls for UI/Code Updates:** Added a native Android Over-The-Air (OTA) JavaScript bundle updater in `MainApplication.kt` and `CampusNativeModule.kt` (`getOtaInfo`, `confirmOtaHealthy`, `downloadAndApplyOta`, `restartApp`).
  - Downloads gzipped Hermes bundle (`index.android.bundle`), verifies SHA-256 checksum and minimum size, installs to app private storage, and restarts directly into the new version.
  - Includes a crash-loop rollback guard (`boot_attempts >= 2` automatically restores built-in APK bundle).
- **Supabase OTA Endpoints:** Added `public.ota_releases` table, updated `GET /app/version` (supports `?binary=`), and added `GET /app/ota-bundle` on `campusguard-api`.
- **Automatic Update Triggers:** `AppContext.tsx` checks `/app/version` on cold start, app foreground resume (`AppState`), pull-to-refresh (`refreshBootstrap`), and Settings `🔄 Check Update`.

---

## v1.0.2 — Multi-Coordinator Teams, Full Notifications & Spam Protection
**Date:** 2026-12-08  
**APK Version:** `versionCode 3` · `versionName "1.0.2"`  
**Live Supabase Edge Function:** `campusguard-api` (Version 3)

### 1. Multiple Coordinators per Wing & Multi-Coordinator Assignment
- **Database & Backend (`GFIT` & `HCE`):** Added a 2nd coordinator in every wing (`green`, `drug`, `women`, `well`, `medical`) — 20 coordinators total (10 per college, password `1234` for all test accounts):
  - **GFIT:** `GF-C1` / `GF-C1B` (Green), `GF-C2` / `GF-C2B` (Anti-Drug), `GF-C3` / `GF-C3B` (Subhadra Shakti / Women), `GF-C4` / `GF-C4B` (Wellbeing), `GF-C5` / `GF-C5B` (Medical).
  - **HCE:** `HC-C1` / `HC-C1B` (Green), `HC-C2` / `HC-C2B` (Anti-Drug), `HC-C3` / `HC-C3B` (Subhadra Shakti / Women), `HC-C4` / `HC-C4B` (Wellbeing), `HC-C5` / `HC-C5B` (Medical).
- **Schema:** Added `reports.assigned_ids` (`JSONB`) and GIN index `reports_assigned_ids_gin_idx`.
- **Auto-Assignment & Team Routing:** High-priority or escalated reports automatically assign **2 wing coordinators** simultaneously; Admin can assign 1 or multiple coordinators via the new multi-select checkbox picker (`AdminPanels.tsx`) with `PATCH /reports/:id` (`assignedIds`).
- **UI & Test Data:**
  - Seeded multi-coordinator test reports (`R1001`–`R1004` for GFIT, `R2001`–`R2004` for HCE).
  - Coordinator dashboard (`CoordinatorDashboardScreen.tsx`) shows `"Co-assigned team"` badges and filters by `assignedIds`.
  - Login screen (`LandingAuthScreen.tsx`) includes quick-fill chips for all 10 wing coordinators (`C1`..`C5B`) per college.
  - Student Confirmation & My Reports screens show all assigned coordinators.

### 2. Notifications for Everything (Student, Coordinator & Admin)
- **Targeted Notification Routing:** Added `target_role` and `target_id` columns on `notifications` with `notifications_target_idx`.
- **Event Triggers:** Notifications now fire on:
  - New report submitted → Student (`student`), every assigned Coordinator (`coordinator`), and Admin (`admin`).
  - Coordinator acknowledgement (`POST /reports/:id/ack`) → Student + Admin.
  - Progress update / resolution (`POST /reports/:id/update`) → Student + Admin.
  - Escalation (`POST /reports/:id/escalate`) → Assigned coordinators + Admin.
  - Anonymous chat messages (`POST /reports/:id/chat`) → Two-way alerts between Student and Assigned Coordinators/Admin.
  - Admin reassignment / status updates (`PATCH /reports/:id`).
  - Spam flag / restore actions, Carpool seat join/leave, New PYQ paper upload, SOS triggers, and Emergency broadcasts.
- **Dashboard Bell & Local Alerts:**
  - Added 🔔 Notification Bell + unread badge + `NotificationsModal` to both `CoordinatorDashboardScreen.tsx` and `AdminDashboardScreen.tsx`.
  - Added unread notification diff tracking in `AppContext.tsx` so pulling down to refresh pops an instant Android notification banner when new alerts arrive.

### 3. Spam Reporting & Abuse Protection
- **Automatic Spam Checks (`POST /reports`):**
  - Blocks repeated-character / gibberish descriptions (`/(.)\1{5,}/` or `< 6` alphanumeric chars).
  - Rate-limits students to max 3 reports in 5 minutes (`HTTP 429`).
  - Blocks duplicate report descriptions submitted within 10 minutes.
  - Tracks `students.spam_strikes`; students with `>= 3` strikes have non-critical reports auto-flagged as `is_spam = true`.
- **Reviewer Moderation (`POST /reports/:id/mark-spam`):** Coordinators and Admins can mark reports as spam (`🚫 Mark Spam`) or restore them (`✓ Not Spam`). Admin Reports includes a `🚫 Spam` filter tab.
- **Community Flagging:** Added `🚩 Spam` reporting on Carpool Rides (`POST /rides/:id/flag-spam`) and PYQ Question Papers (`POST /papers/:id/flag-spam`), tracking `spam_reports` counts and notifying Admin.

---

## v1.0.1 — Supabase PostgreSQL Live Sync, UX Fixes & In-App Update System
**Date:** 2026-12-08  
**APK Version:** `versionCode 2` · `versionName "1.0.1"`

### 1. Supabase PostgreSQL & Edge Function Backend
- Migrated live cloud persistence to **Supabase PostgreSQL** (`gxlhfghtlguqaqmscnxg`) with 16 tables + RLS + `service_role` grants (`colleges`, `students`, `otp_codes`, `staff`, `wings`, `routing_rules`, `reports`, `sos_alerts`, `trusted_contacts`, `notifications`, `announcements`, `dispatch_notes`, `counselling_bookings`, `ride_pools`, `question_papers`, `emergency_broadcasts`, `app_releases`).
- Deployed Deno/TypeScript Supabase Edge Function `campusguard-api` serving all API routes over HTTPS (`verify_jwt: false`, using app JWT tokens).
- Pointed `CampusGuardAndroid/src/services/api.ts` directly to the live Supabase Edge Function URL so 3+ devices sync from a shared cloud database.

### 2. Mobile UX Fixes
- **Pull-to-Refresh (`RefreshControl`):** Added pull-down sync across Student Home/Screens (`App.tsx`), Coordinator Dashboard (`CoordinatorDashboardScreen.tsx`), and Admin Dashboard (`AdminDashboardScreen.tsx`) so live updates appear without logging out.
- **Scroll Position Restoration (`App.tsx`):** Saved `scrollY` per Student screen (`scrollPositionsRef`) and restored the exact scroll offset when navigating back (e.g., from Category Form back to Home).
- **Keyboard-Aware Scrolling (`UI.tsx` & Screens):** Added `useKeyboardHeight()` hook (Android `keyboardDidShow`/`keyboardDidHide`) and bottom keyboard padding + `keyboardShouldPersistTaps="handled"` across Auth, Student, Coordinator, Admin views, and Modals so inputs stay visible when the keyboard opens and layout returns cleanly when dismissed.

### 3. In-App Update Notifications (`app_releases`)
- Created `public.app_releases` table and `GET /app/version` endpoint.
- Added startup version check in `App.tsx` showing an **"Update Available"** modal with a direct download link to GitHub Releases whenever a newer `versionCode` is published.

---

## v1.0.0 — Initial CampusGuard MVP (Android + Express/SQLite Backend)
- Built React Native Android app (`CampusGuardAndroid`) and Express + SQLite backend (`CampusGuard-Backend`) with isolated 2-college multi-tenancy (`GFIT` and `HCE`).
- Core modules: Student OTP Auth, Coordinator & Admin logins, 5 Safety/Campus Wings (Green Campus, Anti-Drug, Subhadra Shakti Women's Wing, Wellbeing, Medical), AI Triage & Authenticity Verification, Emergency Broadcasts, SOS Live GPS Alerts, Safe Walk, Safe Call, Car & Bike Pooling, Previous Year Question Papers (PYQ), Counselling Booking, Anonymous Two-Way Chat, and Admin Analytics/AI Assistant.
