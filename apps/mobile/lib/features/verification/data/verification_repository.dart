import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/network/api_client.dart';

class VerificationRepository {
  const VerificationRepository(this._api);

  final ApiClient _api;

  Future<void> verifyEmailOtp({
    required String email,
    required String code,
  }) async {
    await _api.post<void>(
      '/auth/email/verify-otp',
      data: <String, dynamic>{
        'email': email.trim(),
        'otp': code.trim(),
      },
      parser: (_) {},
    );
  }

  Future<String> resendEmailOtp({required String email}) async {
    final res = await _api.post<void>(
      '/auth/email/resend-otp',
      data: <String, dynamic>{'email': email.trim()},
      parser: (_) {},
    );
    return res.message;
  }

  Future<void> uploadPrivateIdCard({
    required String verificationRequestId,
    required String filePath,
  }) async {
    final FormData formData = FormData.fromMap(<String, dynamic>{
      'id_card': await MultipartFile.fromFile(filePath),
    });
    await _api.post<void>(
      '/auth/verification-requests/$verificationRequestId/id-card',
      data: formData,
      parser: (_) {},
    );
  }
}

final Provider<VerificationRepository> verificationRepositoryProvider =
    Provider<VerificationRepository>((Ref ref) {
  return VerificationRepository(ref.watch(apiClientProvider));
});
