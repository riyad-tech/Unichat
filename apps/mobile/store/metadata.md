# UniChat Mobile — App Store & Google Play Metadata & Submission Checklist

## 1. Store Listing Metadata
- **App Name:** UniChat — University Academic & Chat
- **Short Description (<=80 chars):** Verified university messaging, academic notices, deadline countdowns & planner.
- **Category:** Education (Primary), Productivity (Secondary)
- **Supported Languages:** English (`en`), Bangla (`bn`)
- **Age Rating:** 12+ / Teen (User-generated academic messaging with moderation reporting)
- **Privacy Policy URL:** `https://app.example.com/privacy`
- **Support Email:** `support@example.com`

## 2. Privacy & Data Safety Disclosures
- **Collected Data:** Name, university email address, phone number, student/employee ID, optional verification ID card (encrypted private storage, never public), messages/attachments, FCM push device token.
- **Encryption:** TLS 1.3 in transit; AES-256 at rest on S3/R2 and encrypted MySQL backups; Sanctum tokens stored in Android EncryptedSharedPreferences & iOS Keychain.
- **Account Deletion & Recovery:** Supported via user session revocation and university admin / support account deactivation flow.

## 3. Release Build Commands (Zero Hardcoded Secrets)

### Android (Google Play `.aab`)
```bash
cd apps/mobile
# Ensure android/key.properties and android/app/google-services.json exist locally (never in Git)
flutter pub get
flutter analyze
flutter test
flutter build appbundle --flavor prod --release \
  --obfuscate --split-debug-info=build/symbols/android \
  --dart-define=UNICHAT_API_BASE_URL=https://api.example.com/api/v1 \
  --dart-define=UNICHAT_REVERB_HOST=api.example.com \
  --dart-define=UNICHAT_REVERB_PORT=443 \
  --dart-define=UNICHAT_REVERB_SCHEME=https \
  --dart-define=UNICHAT_REVERB_APP_KEY=<PROD_REVERB_PUBLIC_KEY>
```

### iOS (App Store Connect `.ipa`)
```bash
cd apps/mobile
# Ensure ios/Runner/GoogleService-Info.plist and APNs key in Firebase Console are configured
flutter pub get
cd ios && pod install --repo-update && cd ..
flutter build ipa --release \
  --obfuscate --split-debug-info=build/symbols/ios \
  --export-options-plist=ios/ExportOptions.plist \
  --dart-define=UNICHAT_API_BASE_URL=https://api.example.com/api/v1 \
  --dart-define=UNICHAT_REVERB_HOST=api.example.com \
  --dart-define=UNICHAT_REVERB_PORT=443 \
  --dart-define=UNICHAT_REVERB_SCHEME=https \
  --dart-define=UNICHAT_REVERB_APP_KEY=<PROD_REVERB_PUBLIC_KEY>
```

## 4. Pre-Submission Store Checklist
- [ ] App icons generated (`1024x1024` master without alpha on iOS; Android adaptive icon).
- [ ] Light & Dark splash screens verified on Android 12+ and iOS 14+.
- [ ] Production Firebase `google-services.json` (Android) and `GoogleService-Info.plist` + APNs `.p8` key (iOS) configured.
- [ ] Android App Links (`assetlinks.json`) and iOS Universal Links (`apple-app-site-association`) hosted at `https://app.example.com/.well-known/`.
- [ ] Test reviewer demo credentials created in a dedicated non-privileged sandbox university (never production admin credentials).
- [ ] Screenshots captured in English and Bangla across phone and tablet sizes (Light + Dark mode).
- [ ] Crash & symbol files (`build/symbols/`) uploaded to error monitoring (Sentry / Crashlytics).
