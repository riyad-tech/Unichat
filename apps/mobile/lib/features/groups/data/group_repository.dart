import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/network/api_client.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/features/groups/domain/group_models.dart';

class GroupRepository {
  const GroupRepository(this._api);

  final ApiClient _api;

  Future<List<AcademicGroup>> fetchMyGroups() async {
    final ApiEnvelope<List<AcademicGroup>> res =
        await _api.get<List<AcademicGroup>>(
      '/groups/my',
      parser: (Object? json) => ((json as List<dynamic>?) ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(AcademicGroup.fromJson)
          .toList(),
    );
    return res.data;
  }

  Future<ApiEnvelope<List<AcademicGroup>>> fetchUniversityGroups({
    int page = 1,
    int perPage = 25,
    String? type,
  }) {
    return _api.get<List<AcademicGroup>>(
      '/groups',
      queryParameters: <String, dynamic>{
        'page': page,
        'per_page': perPage,
        if (type != null && type.isNotEmpty) 'type': type,
      },
      parser: (Object? json) => ((json as List<dynamic>?) ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(AcademicGroup.fromJson)
          .toList(),
    );
  }

  Future<String> joinGroup(String groupId, {String? message}) async {
    final ApiEnvelope<void> res = await _api.post<void>(
      '/groups/$groupId/join',
      data: <String, dynamic>{
        if (message != null && message.trim().isNotEmpty)
          'message': message.trim(),
      },
      parser: (_) {},
    );
    return res.message;
  }
}

final Provider<GroupRepository> groupRepositoryProvider =
    Provider<GroupRepository>((Ref ref) {
  return GroupRepository(ref.watch(apiClientProvider));
});
