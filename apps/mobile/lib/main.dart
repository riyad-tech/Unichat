import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/app/app.dart';
import 'package:unichat_mobile/core/notifications/fcm_notification_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  try {
    await Firebase.initializeApp();
    FirebaseMessaging.onBackgroundMessage(unichatFirebaseBackgroundHandler);
  } catch (_) {
    // Allow running local dev builds before google-services.json / GoogleService-Info.plist are supplied
  }

  runApp(
    const ProviderScope(
      child: UniChatApp(),
    ),
  );
}
