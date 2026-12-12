# UniChat Mobile App (`apps/mobile`)

Shared Flutter (Dart) codebase supporting Android and iOS across 11 feature modules: `auth`, `universities`, `verification`, `home`, `chats`, `groups`, `notices`, `planner`, `notifications`, `profile`, and `settings`.

## Development & Tests

```bash
flutter pub get
flutter test
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000/api/v1
```

See [docs/deployment/production-deployment-guide.md](../../docs/deployment/production-deployment-guide.md) and [store/metadata.md](store/metadata.md) for Android/iOS release signing and Firebase setup.
