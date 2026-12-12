import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/network/api_client.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/features/universities/domain/university_models.dart';

class UniversityRepository {
  const UniversityRepository(this._api);

  final ApiClient _api;

  Future<List<PublicUniversity>> fetchUniversities() async {
    final ApiEnvelope<List<PublicUniversity>> res =
        await _api.get<List<PublicUniversity>>(
      '/universities',
      parser: (Object? json) => ((json as List<dynamic>?) ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(PublicUniversity.fromJson)
          .toList(),
    );
    return res.data;
  }

  Future<List<CatalogDepartment>> fetchAcademicCatalog(
    String universityId,
  ) async {
    final ApiEnvelope<List<CatalogDepartment>> res =
        await _api.get<List<CatalogDepartment>>(
      '/universities/$universityId/academic-catalog',
      parser: (Object? json) {
        final Map<String, dynamic> map =
            (json as Map<String, dynamic>?) ?? const <String, dynamic>{};
        return ((map['departments'] as List<dynamic>?) ?? const <dynamic>[])
            .whereType<Map<String, dynamic>>()
            .map(CatalogDepartment.fromJson)
            .toList();
      },
    );
    return res.data;
  }
}

final Provider<UniversityRepository> universityRepositoryProvider =
    Provider<UniversityRepository>((Ref ref) {
  return UniversityRepository(ref.watch(apiClientProvider));
});
