import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:unichat_mobile/app/router.dart';
import 'package:unichat_mobile/app/theme.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/core/notifications/fcm_notification_service.dart';
import 'package:unichat_mobile/core/realtime/reverb_websocket_service.dart';
import 'package:unichat_mobile/features/settings/presentation/settings_controller.dart';

class UniChatApp extends ConsumerStatefulWidget {
  const UniChatApp({super.key});

  @override
  ConsumerState<UniChatApp> createState() => _UniChatAppState();
}

class _UniChatAppState extends ConsumerState<UniChatApp>
    with WidgetsBindingObserver {
  StreamSubscription<PushDeepLinkEvent>? _pushSub;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _pushSub = ref.read(fcmServiceProvider).events.listen((
      PushDeepLinkEvent event,
    ) {
      if (!event.isForeground && mounted) {
        ref.read(appRouterProvider).push(event.route);
      }
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final ReverbWebSocketService reverb = ref.read(reverbServiceProvider);
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.detached) {
      reverb.handleAppPaused();
    } else if (state == AppLifecycleState.resumed) {
      reverb.handleAppResumed();
    }
  }

  @override
  void dispose() {
    _pushSub?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppSettingsState settings = ref.watch(appSettingsProvider);
    final GoRouter router = ref.watch(appRouterProvider);

    return MaterialApp.router(
      title: 'UniChat',
      debugShowCheckedModeBanner: false,
      theme: UniChatTheme.light(),
      darkTheme: UniChatTheme.dark(),
      themeMode: settings.themeMode,
      locale: settings.locale,
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
        AppLocalizations.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      routerConfig: router,
    );
  }
}
