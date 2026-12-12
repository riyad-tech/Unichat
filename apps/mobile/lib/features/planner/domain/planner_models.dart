class PlannerEventItem {
  const PlannerEventItem({
    required this.id,
    required this.sourceKind,
    required this.eventType,
    required this.title,
    required this.isCompleted,
    required this.isSaved,
    required this.isOverdue,
    required this.hasConflict,
    required this.startsAtUtc,
    required this.startsAtDisplay,
    this.endsAtUtc,
    this.location,
  });

  final String id;
  final String sourceKind;
  final String eventType;
  final String title;
  final bool isCompleted;
  final bool isSaved;
  final bool isOverdue;
  final bool hasConflict;
  final DateTime startsAtUtc;
  final DateTime? endsAtUtc;
  final String startsAtDisplay;
  final String? location;

  factory PlannerEventItem.fromJson(Map<String, dynamic> json) {
    final String? startRaw = json['starts_at_utc'] as String?;
    final String? endRaw = json['ends_at_utc'] as String?;
    return PlannerEventItem(
      id: json['id'] as String? ?? '',
      sourceKind: json['source_kind'] as String? ?? 'academic',
      eventType: json['event_type'] as String? ?? 'assignment',
      title: json['title'] as String? ?? '',
      isCompleted: json['is_completed'] as bool? ?? false,
      isSaved: json['is_saved'] as bool? ?? false,
      isOverdue: json['is_overdue'] as bool? ?? false,
      hasConflict: json['has_conflict'] as bool? ?? false,
      startsAtUtc: startRaw != null
          ? DateTime.tryParse(startRaw)?.toUtc() ?? DateTime.now().toUtc()
          : DateTime.now().toUtc(),
      endsAtUtc: endRaw != null ? DateTime.tryParse(endRaw)?.toUtc() : null,
      startsAtDisplay: json['starts_at_display'] as String? ?? '',
      location: json['location'] as String?,
    );
  }
}

class PlannerViewData {
  const PlannerViewData({
    required this.events,
    required this.conflictCount,
    required this.overdueCount,
    required this.upcomingCount,
  });

  final List<PlannerEventItem> events;
  final int conflictCount;
  final int overdueCount;
  final int upcomingCount;

  factory PlannerViewData.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic> summary =
        (json['summary'] as Map<String, dynamic>?) ?? const <String, dynamic>{};
    final List<dynamic> rawEvents =
        (json['events'] as List<dynamic>?) ?? const <dynamic>[];
    return PlannerViewData(
      events: rawEvents
          .whereType<Map<String, dynamic>>()
          .map(PlannerEventItem.fromJson)
          .toList(),
      conflictCount: (summary['conflict_count'] as num?)?.toInt() ?? 0,
      overdueCount: (summary['overdue_count'] as num?)?.toInt() ?? 0,
      upcomingCount: (summary['upcoming_count'] as num?)?.toInt() ?? 0,
    );
  }
}
