import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/network/api_client.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/features/auth/domain/auth_models.dart';

class AuthRepository {
  const AuthRepository(this._api);

  final ApiClient _api;

  Future<AuthSession> login({
    required String email,
    required String password,
    required String deviceName,
  }) async {
    final ApiEnvelope<AuthSession> res = await _api.post<AuthSession>(
      '/auth/login',
      data: <String, dynamic>{
        'email': email.trim(),
        'password': password,
        'device_name': deviceName,
      },
      parser: (Object? json) =>
          AuthSession.fromJson((json as Map<String, dynamic>?) ?? const <String, dynamic>{}),
    );
    return res.data;
  }

  Future<AuthSession> fetchMe() async {
    final ApiEnvelope<AuthSession> res = await _api.get<AuthSession>(
      '/auth/me',
      parser: (Object? json) =>
          AuthSession.fromJson((json as Map<String, dynamic>?) ?? const <String, dynamic>{}),
    );
    return res.data;
  }

  Future<void> registerStudent({
    required String name,
    required String email,
    required String phone,
    required String password,
    required String passwordConfirmation,
    required String universityId,
    required String departmentId,
    required String programId,
    required String batch,
    required String studentId,
    String? idCardPath,
  }) async {
    final FormData formData = FormData.fromMap(<String, dynamic>{
      'name': name.trim(),
      'email': email.trim(),
      'phone': phone.trim(),
      'password': password,
      'password_confirmation': passwordConfirmation,
      'university_id': universityId,
      'department_id': departmentId,
      'program_id': programId,
      'batch': batch.trim(),
      'student_id': studentId.trim(),
      if (idCardPath != null && idCardPath.isNotEmpty)
        'id_card': await MultipartFile.fromFile(idCardPath),
    });

    await _api.post<void>(
      '/auth/register/student',
      data: formData,
      parser: (_) {},
    );
  }

  Future<void> logout() async {
    await _api.post<void>('/auth/logout', parser: (_) {});
  }

  Future<void> logoutAll() async {
    await _api.post<void>('/auth/logout-all', parser: (_) {});
  }
}

final Provider<AuthRepository> authRepositoryProvider =
    Provider<AuthRepository>((Ref ref) {
  return AuthRepository(ref.watch(apiClientProvider));
});
