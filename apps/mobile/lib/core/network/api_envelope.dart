class ApiMeta {
  const ApiMeta({
    required this.requestId,
    required this.timestampUtc,
    required this.apiVersion,
    this.universityId,
  });

  final String requestId;
  final DateTime timestampUtc;
  final String apiVersion;
  final String? universityId;

  factory ApiMeta.fromJson(Map<String, dynamic> json) {
    final String? rawTs = json['timestamp_utc'] as String?;
    return ApiMeta(
      requestId: json['request_id'] as String? ?? '',
      timestampUtc: rawTs != null
          ? DateTime.parse(rawTs).toUtc()
          : DateTime.now().toUtc(),
      apiVersion: json['api_version'] as String? ?? 'v1',
      universityId: json['university_id'] as String?,
    );
  }
}

class OffsetPagination {
  const OffsetPagination({
    required this.currentPage,
    required this.perPage,
    required this.total,
    required this.lastPage,
    required this.hasMore,
  });

  final int currentPage;
  final int perPage;
  final int total;
  final int lastPage;
  final bool hasMore;

  factory OffsetPagination.fromJson(Map<String, dynamic> json) {
    final int current = (json['current_page'] as num?)?.toInt() ?? 1;
    final int last = (json['last_page'] as num?)?.toInt() ?? 1;
    return OffsetPagination(
      currentPage: current,
      perPage: (json['per_page'] as num?)?.toInt() ?? 25,
      total: (json['total'] as num?)?.toInt() ?? 0,
      lastPage: last,
      hasMore: json['has_more'] as bool? ?? (current < last),
    );
  }
}

class CursorPagination {
  const CursorPagination({
    required this.perPage,
    required this.nextCursor,
    required this.prevCursor,
    required this.hasMore,
  });

  final int perPage;
  final String? nextCursor;
  final String? prevCursor;
  final bool hasMore;

  factory CursorPagination.fromJson(Map<String, dynamic> json) {
    final String? next = json['next_cursor'] as String?;
    return CursorPagination(
      perPage: (json['per_page'] as num?)?.toInt() ?? 40,
      nextCursor: next,
      prevCursor: json['prev_cursor'] as String?,
      hasMore: json['has_more'] as bool? ?? (next != null && next.isNotEmpty),
    );
  }
}

class ApiEnvelope<T> {
  const ApiEnvelope({
    required this.success,
    required this.message,
    required this.data,
    required this.meta,
    this.offsetPagination,
    this.cursorPagination,
  });

  final bool success;
  final String message;
  final T data;
  final ApiMeta meta;
  final OffsetPagination? offsetPagination;
  final CursorPagination? cursorPagination;
}

class ApiException implements Exception {
  const ApiException({
    required this.statusCode,
    required this.code,
    required this.message,
    this.fields = const <String, List<String>>{},
    this.requestId,
  });

  final int statusCode;
  final String code;
  final String message;
  final Map<String, List<String>> fields;
  final String? requestId;

  bool get isUnauthorized => statusCode == 401;
  bool get isEmailNotVerified => code == 'EMAIL_NOT_VERIFIED';
  bool get isNetworkError => statusCode == 0;

  String? firstFieldError(String field) {
    final List<String>? errors = fields[field];
    if (errors == null || errors.isEmpty) return null;
    return errors.first;
  }

  @override
  String toString() => 'ApiException($statusCode, $code): $message';
}
