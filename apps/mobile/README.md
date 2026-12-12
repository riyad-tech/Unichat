# UniChat Mobile (Flutter — Android & iOS)

Shared Flutter/Dart mobile application supporting Android (`minSdk 24`, `targetSdk 35`) and iOS (`14.0+`) across all 11 feature modules:

- `auth` (Login, Student Registration, Secure Token Storage)
- `universities` (Public University Directory & Multi-University Context Switcher)
- `verification` (6-Digit Email OTP with Cooldown + Private ID Card Upload)
- `home` (Student Academic Summary Dashboard)
- `chats` (Real-Time Messaging over Laravel Reverb, Cursor Pagination, File Uploads, Replies, Reactions, Typing & Read Receipts)
- `groups` (My Groups & University Discovery)
- `notices` (Smart Academic Notice Center with 13 Filters & Zero-Polling Live Countdowns)
- `planner` (Daily/Weekly/Monthly/Agenda Calendar, Conflict Warnings, Personal Reminders)
- `notifications` (Notification Center + Firebase Cloud Messaging Deep Links)
- `profile` (Personal Details, Active Sessions, Verification Status)
- `settings` (Light/Dark Themes, English/Bangla Localization, Data-Saver Image Optimization, Notification Channel Preferences)

## Environment Configuration (No Hardcoded Secrets)

Never commit Firebase config files (`google-services.json`, `GoogleService-Info.plist`) or `android/key.properties` to source control. Pass runtime endpoints and public Reverb keys via `--dart-define`:

```bash
flutter pub get

# Android Emulator (host loopback = 10.0.2.2)
flutter run --flavor dev \
  --dart-define=UNICHAT_API_BASE_URL=http://10.0.2.2:8000/api/v1 \
  --dart-define=UNICHAT_REVERB_HOST=10.0.2.2 \
  --dart-define=UNICHAT_REVERB_PORT=8080 \
  --dart-define=UNICHAT_REVERB_SCHEME=http \
  --dart-define=UNICHAT_REVERB_APP_KEY=<your-public-reverb-key>

# iOS Simulator (host loopback = 127.0.0.1)
flutter run \
  --dart-define=UNICHAT_API_BASE_URL=http://127.0.0.1:8000/api/v1 \
  --dart-define=UNICHAT_REVERB_HOST=127.0.0.1 \
  --dart-define=UNICHAT_REVERB_PORT=8080 \
  --dart-define=UNICHAT_REVERB_SCHEME=http \
  --dart-define=UNICHAT_REVERB_APP_KEY=<your-public-reverb-key>
```

## Firebase Cloud Messaging Setup

1. Place `google-services.json` in `apps/mobile/android/app/google-services.json` (the Gradle build script automatically detects and applies `com.google.gms.google-services`).
2. Place `GoogleService-Info.plist` in `apps/mobile/ios/Runner/GoogleService-Info.plist` and add it to the Xcode `Runner` target.
3. Enable Push Notifications + Associated Domains (`applinks:app.unichat.edu`) in Apple Developer Portal.

## Verification & Deep Link Commands

```bash
flutter analyze
flutter test

# Test custom-scheme deep links on Android emulator
adb shell am start -W -a android.intent.action.VIEW -d "unichat://notices" com.unichat.mobile.dev

# Test custom-scheme deep links on iOS simulator
xcrun simctl openurl booted "unichat://notices"

# Release builds
flutter build appbundle --flavor prod --release
flutter build ipa --release
```
