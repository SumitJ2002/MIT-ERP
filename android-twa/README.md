# Android APK & Google Play Wrapper (Trusted Web Activity)

Wrap the deployed MIT-ERP PWA into a tiny (~1–2 MB) native Android `.apk` and `.aab` (Google Play App Bundle) with zero changes to your React app. Every web deploy automatically updates inside the Android app.

## 1. Prerequisites
- Your MIT-ERP backend + PWA deployed over **HTTPS** (for example, Render: `https://your-service.onrender.com`).
- Node.js 18+ and Java JDK 17+ (`keytool` / Android build tools installed cleanly by Bubblewrap on first run).

## 2. Generate the Android Project & APK / AAB
From `android-twa/`:

```bash
# Option A: Initialize from your live HTTPS manifest (recommended on first setup)
npx @bubblewrap/cli init --manifest https://YOUR-DOMAIN/manifest.webmanifest

# Option B: Or edit android-twa/twa-manifest.json (replace your-domain.onrender.com) and run:
npx @bubblewrap/cli update
npx @bubblewrap/cli build
```

This generates:
- `app-release-signed.apk` (install directly on Android phones or distribute internally)
- `app-release-bundle.aab` (upload directly to Google Play Console)

## 3. Remove the Browser URL Bar (Digital Asset Links)
Django already exposes `/.well-known/assetlinks.json`. Set these environment variables on your server (e.g. Render Environment) using the SHA-256 fingerprint printed by `keytool -list -v -keystore android.keystore` (and Google Play App Signing SHA-256 if publishing on Play Store):

```env
ANDROID_PWA_PACKAGE_NAME=com.milestoneinstitute.miterp
ANDROID_PWA_SHA256_FINGERPRINTS=YOUR_KEYSTORE_SHA256,YOUR_PLAY_SIGNING_SHA256
```

Verify `https://YOUR-DOMAIN/.well-known/assetlinks.json` returns your package name and fingerprint, and the installed Android app will launch 100% fullscreen with zero Chrome bar.
