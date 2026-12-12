import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/network/api_client.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/features/notices/domain/notice_models.dart';

class NoticeRepository {
  const NoticeRepository(this._api);

  final ApiClient _api;

  Future<ApiEnvelope<List<NoticeCenterItem>>> fetchNoticeCenter({
    String filter = 'all',
    String? search,
    int page = 1,
    int perPage = 25,
  }) {
    return _api.get<List<NoticeCenterItem>>(
      '/notice-center',
      queryParameters: <String, dynamic>{
        'filter': filter,
        'page': page,
        'per_page': perPage,
        if (search != null && search.trim().isNotEmpty) 'search': search.trim(),
      },
      parser: (Object? json) => ((json as List<dynamic>?) ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(NoticeCenterItem.fromJson)
          .toList(),
    );
  }

  Future<void> markRead(String noticeId) =>
      _api.post<void>('/notice-center/$noticeId/read', parser: (_) {});

  Future<void> toggleSave(String noticeId) =>
      _api.post<void>('/notice-center/$noticeId/save', parser: (_) {});

  Future<void> acknowledge(String noticeId) =>
      _api.post<void>('/notice-center/$noticeId/acknowledge', parser: (_) {});

  Future<void> toggleComplete(String noticeId) =>
      _api.post<void>('/notice-center/$noticeId/complete', parser: (_) {});
}

final Provider<NoticeRepository> noticeRepositoryProvider =
    Provider<NoticeRepository>((Ref ref) {
  return NoticeRepository(ref.watch(apiClientProvider));
});
