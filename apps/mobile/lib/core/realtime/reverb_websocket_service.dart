import 'dart:async';
import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/config/app_config.dart';
import 'package:unichat_mobile/core/storage/secure_storage_service.dart';
import 'package:web_socket_channel/web_socket_channel.dart';

class RealtimeEvent {
  const RealtimeEvent({
    required this.channel,
    required this.event,
    required this.data,
  });

  final String channel;
  final String event;
  final Map<String, dynamic> data;
}

/// Authenticated Laravel Reverb (Pusher Protocol v7) WebSocket manager.
/// Supports private channel authorization via `/broadcasting/auth`, automatic
/// exponential-backoff reconnection, and mobile foreground/background lifecycle control.
class ReverbWebSocketService {
  ReverbWebSocketService({required SecureStorageService storage})
      : _storage = storage,
        _authDio = Dio(
          BaseOptions(
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 10),
          ),
        );

  final SecureStorageService _storage;
  final Dio _authDio;

  WebSocketChannel? _channel;
  StreamSubscription<dynamic>? _streamSub;
  Timer? _pingTimer;
  Timer? _reconnectTimer;
  String? _socketId;
  int _reconnectAttempts = 0;
  bool _isPausedForBackground = false;
  bool _isDisposed = false;

  final Set<String> _desiredPrivateChannels = <String>{};
  final StreamController<RealtimeEvent> _eventsController =
      StreamController<RealtimeEvent>.broadcast();

  Stream<RealtimeEvent> get events => _eventsController.stream;
  bool get isConnected => _socketId != null;

  Future<void> connect() async {
    if (_isDisposed || _isPausedForBackground) return;
    if (AppConfig.reverbAppKey.isEmpty) return;

    final String? token = await _storage.readToken();
    if (token == null || token.isEmpty) return;

    await _closeSocketOnly();

    try {
      final WebSocketChannel ws =
          WebSocketChannel.connect(AppConfig.reverbWebSocketUri);
      _channel = ws;

      _streamSub = ws.stream.listen(
        _handleRawFrame,
        onError: (Object _) => _scheduleReconnect(),
        onDone: _scheduleReconnect,
        cancelOnError: true,
      );
    } catch (_) {
      _scheduleReconnect();
    }
  }

  Future<void> subscribePrivate(String channelName) async {
    final String fullChannel = channelName.startsWith('private-')
        ? channelName
        : 'private-$channelName';
    _desiredPrivateChannels.add(fullChannel);

    if (_socketId != null) {
      await _authorizeAndSendSubscribe(fullChannel);
    } else {
      await connect();
    }
  }

  void unsubscribe(String channelName) {
    final String fullChannel = channelName.startsWith('private-')
        ? channelName
        : 'private-$channelName';
    _desiredPrivateChannels.remove(fullChannel);
    _sendJson(<String, dynamic>{
      'event': 'pusher:unsubscribe',
      'data': <String, dynamic>{'channel': fullChannel},
    });
  }

  Future<void> handleAppPaused() async {
    _isPausedForBackground = true;
    _reconnectTimer?.cancel();
    await _closeSocketOnly();
  }

  Future<void> handleAppResumed() async {
    if (!_isPausedForBackground) return;
    _isPausedForBackground = false;
    if (_desiredPrivateChannels.isNotEmpty) {
      await connect();
    }
  }

  Future<void> disconnectAndClear() async {
    _desiredPrivateChannels.clear();
    _reconnectTimer?.cancel();
    await _closeSocketOnly();
  }

  Future<void> _handleRawFrame(dynamic raw) async {
    if (raw is! String) return;
    final Map<String, dynamic> frame;
    try {
      frame = jsonDecode(raw) as Map<String, dynamic>;
    } catch (_) {
      return;
    }

    final String event = frame['event'] as String? ?? '';
    final String channel = frame['channel'] as String? ?? '';
    final dynamic rawData = frame['data'];
    Map<String, dynamic> payload = <String, dynamic>{};

    if (rawData is String && rawData.isNotEmpty) {
      try {
        final dynamic decoded = jsonDecode(rawData);
        if (decoded is Map<String, dynamic>) {
          payload = decoded;
        }
      } catch (_) {
        payload = <String, dynamic>{'raw': rawData};
      }
    } else if (rawData is Map<String, dynamic>) {
      payload = rawData;
    }

    if (event == 'pusher:connection_established') {
      _socketId = payload['socket_id'] as String?;
      _reconnectAttempts = 0;
      _startPingTimer();
      for (final String ch in _desiredPrivateChannels.toList()) {
        await _authorizeAndSendSubscribe(ch);
      }
      return;
    }

    if (event == 'pusher:ping') {
      _sendJson(const <String, dynamic>{'event': 'pusher:pong', 'data': <String, dynamic>{}});
      return;
    }

    if (!event.startsWith('pusher:') && !event.startsWith('pusher_internal:')) {
      _eventsController.add(
        RealtimeEvent(channel: channel, event: event, data: payload),
      );
    }
  }

  Future<void> _authorizeAndSendSubscribe(String fullChannel) async {
    final String? socketId = _socketId;
    final String? token = await _storage.readToken();
    final String? universityId = await _storage.readActiveUniversityId();
    if (socketId == null || token == null || token.isEmpty) return;

    try {
      final Response<Map<String, dynamic>> authRes =
          await _authDio.post<Map<String, dynamic>>(
        AppConfig.broadcastingAuthEndpoint,
        data: <String, dynamic>{
          'socket_id': socketId,
          'channel_name': fullChannel,
        },
        options: Options(
          headers: <String, String>{
            'Authorization': 'Bearer $token',
            if (universityId != null && universityId.isNotEmpty)
              AppConfig.universityContextHeader: universityId,
            'Accept': 'application/json',
          },
        ),
      );

      final String? authSignature = authRes.data?['auth'] as String?;
      if (authSignature != null && authSignature.isNotEmpty) {
        _sendJson(<String, dynamic>{
          'event': 'pusher:subscribe',
          'data': <String, dynamic>{
            'channel': fullChannel,
            'auth': authSignature,
          },
        });
      }
    } catch (_) {
      // Authorization failed or offline — retry on next reconnect cycle
    }
  }

  void _sendJson(Map<String, dynamic> map) {
    try {
      _channel?.sink.add(jsonEncode(map));
    } catch (_) {
      // Ignore write to closed sink
    }
  }

  void _startPingTimer() {
    _pingTimer?.cancel();
    _pingTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      _sendJson(const <String, dynamic>{'event': 'pusher:ping', 'data': <String, dynamic>{}});
    });
  }

  void _scheduleReconnect() {
    _socketId = null;
    _pingTimer?.cancel();
    if (_isDisposed || _isPausedForBackground || _desiredPrivateChannels.isEmpty) {
      return;
    }
    _reconnectTimer?.cancel();
    _reconnectAttempts += 1;
    final int delaySeconds = (_reconnectAttempts * 2).clamp(2, 30);
    _reconnectTimer = Timer(Duration(seconds: delaySeconds), () {
      connect();
    });
  }

  Future<void> _closeSocketOnly() async {
    _socketId = null;
    _pingTimer?.cancel();
    await _streamSub?.cancel();
    _streamSub = null;
    try {
      await _channel?.sink.close();
    } catch (_) {
      // ignore
    }
    _channel = null;
  }

  Future<void> dispose() async {
    _isDisposed = true;
    await disconnectAndClear();
    await _eventsController.close();
  }
}

final Provider<ReverbWebSocketService> reverbServiceProvider =
    Provider<ReverbWebSocketService>((Ref ref) {
  final SecureStorageService storage = ref.watch(secureStorageProvider);
  final ReverbWebSocketService service =
      ReverbWebSocketService(storage: storage);
  ref.onDispose(() {
    service.dispose();
  });
  return service;
});
