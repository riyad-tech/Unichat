class AppNotificationItem {
  const AppNotificationItem({
    required this.id,
    required this.category,
    required this.notificationType,
    required this.title,
    required this.body,
    required this.createdAt,
    required this.data,
    this.readAt,
  });

  final String id;
  final String category;
  final String notificationType;
  final String title;
  final String body;
  final DateTime createdAt;
  final DateTime? readAt;
  final Map<String, dynamic> data;

  bool get isRead => readAt != null;

  factory AppNotificationItem.fromJson(Map<String, dynamic> json) {
    final String? createdRaw = json['created_at'] as String?;
    final String? readRaw = json['read_at'] as String?;
    return AppNotificationItem(
      id: json['id'] as String? ?? '',
      category: json['category'] as String? ?? 'system',
      notificationType: json['notification_type'] as String? ?? '',
      title: json['title'] as String? ?? '',
      body: json['body'] as String? ?? '',
      createdAt: createdRaw != null
          ? DateTime.tryParse(createdRaw)?.toUtc() ?? DateTime.now().toUtc()
          : DateTime.now().toUtc(),
      readAt: readRaw != null ? DateTime.tryParse(readRaw)?.toUtc() : null,
      data: (json['data_json'] as Map<String, dynamic>?) ??
          const <String, dynamic>{},
    );
  }
}

class NotificationPreferenceRow {
  const NotificationPreferenceRow({
    required this.category,
    required this.inAppEnabled,
    required this.pushEnabled,
    required this.emailEnabled,
  });

  final String category;
  final bool inAppEnabled;
  final bool pushEnabled;
  final bool emailEnabled;

  NotificationPreferenceRow copyWith({
    bool? inAppEnabled,
    bool? pushEnabled,
    bool? emailEnabled,
  }) {
    return NotificationPreferenceRow(
      category: category,
      inAppEnabled: inAppEnabled ?? this.inAppEnabled,
      pushEnabled: pushEnabled ?? this.pushEnabled,
      emailEnabled: emailEnabled ?? this.emailEnabled,
    );
  }

  Map<String, dynamic> toJson() => <String, dynamic>{
        'category': category,
        'in_app_enabled': inAppEnabled,
        'push_enabled': pushEnabled,
        'email_enabled': emailEnabled,
      };

  factory NotificationPreferenceRow.fromJson(Map<String, dynamic> json) {
    return NotificationPreferenceRow(
      category: json['category'] as String? ?? '',
      inAppEnabled: json['in_app_enabled'] as bool? ?? true,
      pushEnabled: json['push_enabled'] as bool? ?? true,
      emailEnabled: json['email_enabled'] as bool? ?? false,
    );
  }
}
