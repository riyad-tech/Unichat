import 'dart:async';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/network/api_client.dart';

/// Top-level background FCM handler required by Firebase Messaging on Android & iOS.
@pragma('vm:entry-point')
Future<void> unichatFirebaseBackgroundHandler(RemoteMessage message) async {
  try {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp();
    }
  } catch (_) {
    // Firebase options file not supplied in local dev build
  }
}

class PushDeepLinkEvent {
  const PushDeepLinkEvent({
    required this.route,
    required this.title,
    required this.body,
    required this.isForeground,
  });

  final String route;
  final String title;
  final String body;
  final bool isForeground;
}

class FcmNotificationService {
  FcmNotificationService({required ApiClient apiClient})
      : _apiClient = apiClient;

  final ApiClient _apiClient;
  final StreamController<PushDeepLinkEvent> _streamController =
      StreamController<PushDeepLinkEvent>.broadcast();

  StreamSubscription<RemoteMessage>? _foregroundSub;
  StreamSubscription<RemoteMessage>? _openedAppSub;
  StreamSubscription<String>? _tokenRefreshSub;
  bool _initialized = false;

  Stream<PushDeepLinkEvent> get events => _streamController.stream;

  Future<void> initializeAndRegisterDevice() async {
    if (_initialized) return;
    if (Firebase.apps.isEmpty) return;

    try {
      final FirebaseMessaging messaging = FirebaseMessaging.instance;
      await messaging.requestPermission(
        alert: true,
        badge: true,
        sound: true,
      );

      final String? token = await messaging.getToken();
      if (token != null && token.isNotEmpty) {
        await _registerDeviceToken(token);
      }

      _tokenRefreshSub = messaging.onTokenRefresh.listen((String newToken) {
        _registerDeviceToken(newToken);
      });

      _foregroundSub = FirebaseMessaging.onMessage.listen((RemoteMessage msg) {
        _emitMessage(msg, isForeground: true);
      });

      _openedAppSub =
          FirebaseMessaging.onMessageOpenedApp.listen((RemoteMessage msg) {
        _emitMessage(msg, isForeground: false);
      });

      final RemoteMessage? initialMessage = await messaging.getInitialMessage();
      if (initialMessage != null) {
        _emitMessage(initialMessage, isForeground: false);
      }

      _initialized = true;
    } catch (_) {
      // Fail safely when running on an emulator without Play Services or APNs
    }
  }

  Future<void> _registerDeviceToken(String fcmToken) async {
    final String platform = switch (defaultTargetPlatform) {
      TargetPlatform.iOS => 'ios',
      TargetPlatform.android => 'android',
      _ => 'web',
    };

    try {
      await _apiClient.post<void>(
        '/auth/devices',
        data: <String, dynamic>{
          'fcm_token': fcmToken,
          'platform': platform,
          'device_name': 'UniChat $platform App',
          'app_version': '1.0.0',
        },
        parser: (_) {},
      );
    } catch (_) {
      // Retries automatically on next sign-in or token refresh
    }
  }

  void _emitMessage(RemoteMessage message, {required bool isForeground}) {
    final Map<String, dynamic> data = message.data;
    final String route = resolveDeepLinkFromPayload(data);
    _streamController.add(
      PushDeepLinkEvent(
        route: route,
        title: message.notification?.title ??
            (data['title'] as String? ?? 'UniChat'),
        body: message.notification?.body ?? (data['body'] as String? ?? ''),
        isForeground: isForeground,
      ),
    );
  }

  static String resolveDeepLinkFromPayload(Map<String, dynamic> data) {
    final String? explicitRoute = data['route'] as String?;
    if (explicitRoute != null && explicitRoute.startsWith('/')) {
      return explicitRoute;
    }
    final String? conversationId = data['conversation_id'] as String?;
    if (conversationId != null && conversationId.isNotEmpty) {
      return '/chats/$conversationId';
    }
    final String? noticeId = data['notice_id'] as String?;
    if (noticeId != null && noticeId.isNotEmpty) {
      return '/notices?highlight=$noticeId';
    }
    final String? groupId = data['group_id'] as String?;
    if (groupId != null && groupId.isNotEmpty) {
      return '/groups';
    }
    final String type = data['notification_type'] as String? ?? '';
    if (type.contains('deadline')) {
      return '/planner';
    }
    if (type.contains('verification')) {
      return '/verification';
    }
    return '/notifications';
  }

  Future<void> dispose() async {
    await _foregroundSub?.cancel();
    await _openedAppSub?.cancel();
    await _tokenRefreshSub?.cancel();
    await _streamController.close();
  }
}

final Provider<FcmNotificationService> fcmServiceProvider =
    Provider<FcmNotificationService>((Ref ref) {
  final ApiClient client = ref.watch(apiClientProvider);
  final FcmNotificationService service =
      FcmNotificationService(apiClient: client);
  ref.onDispose(() {
    service.dispose();
  });
  return service;
});
