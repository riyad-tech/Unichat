import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/network/api_client.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/features/planner/domain/planner_models.dart';

class PlannerRepository {
  const PlannerRepository(this._api);

  final ApiClient _api;

  Future<PlannerViewData> fetchView({
    String view = 'agenda',
    String timezone = 'Asia/Dhaka',
  }) async {
    final ApiEnvelope<PlannerViewData> res = await _api.get<PlannerViewData>(
      '/calendar/view',
      queryParameters: <String, dynamic>{
        'view': view,
        'timezone': timezone,
      },
      parser: (Object? json) => PlannerViewData.fromJson(
        (json as Map<String, dynamic>?) ?? const <String, dynamic>{},
      ),
    );
    return res.data;
  }

  Future<void> toggleEventComplete(PlannerEventItem item) async {
    if (item.sourceKind == 'academic') {
      await _api.post<void>('/calendar/events/${item.id}/complete', parser: (_) {});
    } else {
      await _api.patch<void>(
        '/calendar/personal-events/${item.id}',
        data: <String, dynamic>{'is_completed': !item.isCompleted},
        parser: (_) {},
      );
    }
  }

  Future<void> createPersonalReminder({
    required String title,
    required DateTime startsAtUtc,
    String category = 'study',
    int reminderOffsetMinutes = 30,
  }) async {
    await _api.post<void>(
      '/calendar/personal-events',
      data: <String, dynamic>{
        'title': title.trim(),
        'category': category,
        'starts_at': startsAtUtc.toUtc().toIso8601String(),
        'reminder_offset_minutes': reminderOffsetMinutes,
        'reminder_channel': 'push',
      },
      parser: (_) {},
    );
  }
}

final Provider<PlannerRepository> plannerRepositoryProvider =
    Provider<PlannerRepository>((Ref ref) {
  return PlannerRepository(ref.watch(apiClientProvider));
});
