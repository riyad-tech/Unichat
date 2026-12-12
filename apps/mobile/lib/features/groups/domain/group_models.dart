class AcademicGroup {
  const AcademicGroup({
    required this.id,
    required this.type,
    required this.name,
    required this.joinPolicy,
    required this.isReadOnly,
    required this.memberCount,
    this.description,
    this.courseCode,
    this.conversationId,
  });

  final String id;
  final String type;
  final String name;
  final String joinPolicy;
  final bool isReadOnly;
  final int memberCount;
  final String? description;
  final String? courseCode;
  final String? conversationId;

  factory AcademicGroup.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic>? offering =
        json['course_offering'] as Map<String, dynamic>?;
    final Map<String, dynamic>? course =
        offering?['course'] as Map<String, dynamic>?;
    final Map<String, dynamic>? conversation =
        json['conversation'] as Map<String, dynamic>?;

    return AcademicGroup(
      id: json['id'] as String? ?? '',
      type: json['type'] as String? ?? 'course',
      name: json['name'] as String? ?? '',
      joinPolicy: json['join_policy'] as String? ?? 'open_university',
      isReadOnly: json['is_read_only'] as bool? ?? false,
      memberCount: (json['member_count'] as num?)?.toInt() ?? 0,
      description: json['description'] as String?,
      courseCode: course?['code'] as String?,
      conversationId: conversation?['id'] as String?,
    );
  }
}
