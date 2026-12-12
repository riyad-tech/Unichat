class PublicUniversity {
  const PublicUniversity({
    required this.id,
    required this.code,
    required this.name,
    this.shortName,
    this.defaultTimezone = 'Asia/Dhaka',
  });

  final String id;
  final String code;
  final String name;
  final String? shortName;
  final String defaultTimezone;

  factory PublicUniversity.fromJson(Map<String, dynamic> json) {
    return PublicUniversity(
      id: json['id'] as String? ?? '',
      code: json['code'] as String? ?? '',
      name: json['name'] as String? ?? '',
      shortName: json['short_name'] as String?,
      defaultTimezone: json['default_timezone'] as String? ?? 'Asia/Dhaka',
    );
  }
}

class CatalogProgram {
  const CatalogProgram({
    required this.id,
    required this.code,
    required this.name,
  });

  final String id;
  final String code;
  final String name;

  factory CatalogProgram.fromJson(Map<String, dynamic> json) {
    return CatalogProgram(
      id: json['id'] as String? ?? '',
      code: json['code'] as String? ?? '',
      name: json['name'] as String? ?? '',
    );
  }
}

class CatalogDepartment {
  const CatalogDepartment({
    required this.id,
    required this.code,
    required this.name,
    required this.programs,
  });

  final String id;
  final String code;
  final String name;
  final List<CatalogProgram> programs;

  factory CatalogDepartment.fromJson(Map<String, dynamic> json) {
    final List<dynamic> rawPrograms =
        (json['programs'] as List<dynamic>?) ?? const <dynamic>[];
    return CatalogDepartment(
      id: json['id'] as String? ?? '',
      code: json['code'] as String? ?? '',
      name: json['name'] as String? ?? '',
      programs: rawPrograms
          .whereType<Map<String, dynamic>>()
          .map(CatalogProgram.fromJson)
          .toList(),
    );
  }
}
