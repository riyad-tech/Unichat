class AuthUniversitySummary {
  const AuthUniversitySummary({
    required this.id,
    required this.code,
    required this.name,
    this.shortName,
  });

  final String id;
  final String code;
  final String name;
  final String? shortName;

  factory AuthUniversitySummary.fromJson(Map<String, dynamic> json) {
    return AuthUniversitySummary(
      id: json['id'] as String? ?? '',
      code: json['code'] as String? ?? '',
      name: json['name'] as String? ?? '',
      shortName: json['short_name'] as String?,
    );
  }
}

class AuthMembership {
  const AuthMembership({
    required this.id,
    required this.universityId,
    required this.status,
    this.role,
    this.university,
    this.studentId,
    this.batchCode,
    this.verificationRequestId,
    this.verificationStatus,
    this.verificationReviewNotes,
  });

  final String id;
  final String universityId;
  final String status;
  final String? role;
  final AuthUniversitySummary? university;
  final String? studentId;
  final String? batchCode;
  final String? verificationRequestId;
  final String? verificationStatus;
  final String? verificationReviewNotes;

  bool get isApproved => status == 'approved';

  factory AuthMembership.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic>? univJson =
        json['university'] as Map<String, dynamic>?;
    final Map<String, dynamic>? studentJson =
        json['student_profile'] as Map<String, dynamic>?;
    final Map<String, dynamic>? verJson =
        json['latest_verification_request'] as Map<String, dynamic>?;

    return AuthMembership(
      id: json['id'] as String? ?? '',
      universityId: json['university_id'] as String? ?? '',
      status: json['status'] as String? ?? 'pending_verification',
      role: json['role'] as String?,
      university:
          univJson != null ? AuthUniversitySummary.fromJson(univJson) : null,
      studentId: studentJson?['student_id'] as String?,
      batchCode: studentJson?['batch_code'] as String?,
      verificationRequestId: verJson?['id'] as String?,
      verificationStatus: verJson?['status'] as String?,
      verificationReviewNotes: verJson?['review_notes'] as String?,
    );
  }
}

class AuthUser {
  const AuthUser({
    required this.id,
    required this.name,
    required this.email,
    required this.status,
    required this.preferredTimezone,
    this.phone,
    this.emailVerifiedAt,
  });

  final String id;
  final String name;
  final String email;
  final String status;
  final String preferredTimezone;
  final String? phone;
  final DateTime? emailVerifiedAt;

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    final String? verifiedRaw = json['email_verified_at'] as String?;
    return AuthUser(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? '',
      email: json['email'] as String? ?? '',
      status: json['status'] as String? ?? 'pending_email',
      preferredTimezone:
          json['preferred_timezone'] as String? ?? 'Asia/Dhaka',
      phone: json['phone'] as String?,
      emailVerifiedAt:
          verifiedRaw != null ? DateTime.tryParse(verifiedRaw)?.toUtc() : null,
    );
  }
}

class AuthSession {
  const AuthSession({
    required this.user,
    required this.memberships,
    this.token,
  });

  final AuthUser user;
  final List<AuthMembership> memberships;
  final String? token;

  factory AuthSession.fromJson(Map<String, dynamic> json) {
    final List<dynamic> rawMemberships =
        (json['memberships'] as List<dynamic>?) ?? const <dynamic>[];
    return AuthSession(
      token: json['token'] as String?,
      user: AuthUser.fromJson(
        (json['user'] as Map<String, dynamic>?) ?? const <String, dynamic>{},
      ),
      memberships: rawMemberships
          .whereType<Map<String, dynamic>>()
          .map(AuthMembership.fromJson)
          .toList(),
    );
  }
}
