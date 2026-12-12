import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/network/api_client.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/features/notifications/domain/notification_models.dart';

class NotificationRepository {
  const NotificationRepository(this._api);

  final ApiClient _api;

  Future<ApiEnvelope<List<AppNotificationItem>>> fetchNotifications({
    int page = 1,
    int perPage = 25,
  }) {
    return _api.get<List<AppNotificationItem>>(
      '/notifications',
      queryParameters: <String, dynamic>{'page': page, 'per_page': perPage},
      parser: (Object? json) => ((json as List<dynamic>?) ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(AppNotificationItem.fromJson)
          .toList(),
    );
  }

  Future<int> fetchUnreadCount() async {
    final ApiEnvelope<int> res = await _api.get<int>(
      '/notifications/unread-count',
      parser: (Object? json) =>
          ((json as Map<String, dynamic>?)?['total_unread'] as num?)?.toInt() ??
          0,
    );
    return res.data;
  }

  Future<void> markRead(String notificationId) =>
      _api.post<void>('/notifications/$notificationId/read', parser: (_) {});

  Future<void> markAllRead() =>
      _api.post<void>('/notifications/read-all', parser: (_) {});

  Future<List<NotificationPreferenceRow>> fetchPreferences() async {
    final ApiEnvelope<List<NotificationPreferenceRow>> res =
        await _api.get<List<NotificationPreferenceRow>>(
      '/notifications/preferences',
      parser: (Object? json) => ((json as List<dynamic>?) ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(NotificationPreferenceRow.fromJson)
          .toList(),
    );
    return res.data;
  }

  Future<void> savePreferences(List<NotificationPreferenceRow> prefs) async {
    await _api.put<void>(
      '/notifications/preferences',
      data: <String, dynamic>{
        'preferences': prefs.map((NotificationPreferenceRow p) => p.toJson()).toList(),
      },
      parser: (_) {},
    );
  }
}

final Provider<NotificationRepository> notificationRepositoryProvider =
    Provider<NotificationRepository>((Ref ref) {
  return NotificationRepository(ref.watch(apiClientProvider));
});
