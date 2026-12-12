class NoticeCenterItem {
  const NoticeCenterItem({
    required this.id,
    required this.title,
    required this.body,
    required this.noticeType,
    required this.priority,
    required this.status,
    required this.requiresAcknowledgement,
    required this.isRead,
    required this.isSaved,
    required this.isAcknowledged,
    required this.isCompleted,
    required this.sourceGroups,
    this.courseCode,
    this.courseTitle,
    this.teacherName,
    this.publishedAt,
    this.deadlineAt,
  });

  final String id;
  final String title;
  final String body;
  final String noticeType;
  final String priority;
  final String status;
  final bool requiresAcknowledgement;
  final bool isRead;
  final bool isSaved;
  final bool isAcknowledged;
  final bool isCompleted;
  final List<String> sourceGroups;
  final String? courseCode;
  final String? courseTitle;
  final String? teacherName;
  final DateTime? publishedAt;
  final DateTime? deadlineAt;

  factory NoticeCenterItem.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic>? course = json['course'] as Map<String, dynamic>?;
    final Map<String, dynamic>? teacher =
        json['teacher'] as Map<String, dynamic>?;
    final Map<String, dynamic>? state =
        json['user_state'] as Map<String, dynamic>?;
    final List<dynamic> rawGroups =
        (json['source_groups'] as List<dynamic>?) ?? const <dynamic>[];
    final String? pubRaw = json['published_at'] as String?;
    final String? deadRaw = json['deadline_at'] as String?;

    return NoticeCenterItem(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      body: json['body'] as String? ?? '',
      noticeType: json['notice_type'] as String? ?? 'general_notice',
      priority: json['priority'] as String? ?? 'normal',
      status: json['status'] as String? ?? 'published',
      requiresAcknowledgement:
          json['requires_acknowledgement'] as bool? ?? false,
      isRead: state?['is_read'] as bool? ?? false,
      isSaved: state?['is_saved'] as bool? ?? false,
      isAcknowledged: state?['is_acknowledged'] as bool? ?? false,
      isCompleted: state?['is_completed'] as bool? ?? false,
      courseCode: course?['code'] as String?,
      courseTitle: course?['title'] as String?,
      teacherName: teacher?['name'] as String?,
      publishedAt: pubRaw != null ? DateTime.tryParse(pubRaw)?.toUtc() : null,
      deadlineAt: deadRaw != null ? DateTime.tryParse(deadRaw)?.toUtc() : null,
      sourceGroups: rawGroups
          .whereType<Map<String, dynamic>>()
          .map((Map<String, dynamic> g) => g['name'] as String? ?? '')
          .where((String n) => n.isNotEmpty)
          .toList(),
    );
  }
}
