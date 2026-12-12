import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class SecureStorageService {
  SecureStorageService({FlutterSecureStorage? storage})
      : _storage = storage ??
            const FlutterSecureStorage(
              aOptions: AndroidOptions(encryptedSharedPreferences: true),
              iOptions: IOSOptions(
                accessibility: KeychainAccessibility.first_unlock_this_device,
              ),
            );

  final FlutterSecureStorage _storage;

  static const String _tokenKey = 'unichat_sanctum_token';
  static const String _universityIdKey = 'unichat_active_university_id';
  static const String _themeModeKey = 'unichat_theme_mode';
  static const String _localeKey = 'unichat_locale';
  static const String _dataSaverKey = 'unichat_data_saver';

  Future<String?> readToken() => _storage.read(key: _tokenKey);
  Future<void> writeToken(String token) =>
      _storage.write(key: _tokenKey, value: token);
  Future<void> deleteToken() => _storage.delete(key: _tokenKey);

  Future<String?> readActiveUniversityId() =>
      _storage.read(key: _universityIdKey);
  Future<void> writeActiveUniversityId(String universityId) =>
      _storage.write(key: _universityIdKey, value: universityId);
  Future<void> deleteActiveUniversityId() =>
      _storage.delete(key: _universityIdKey);

  Future<String?> readThemeMode() => _storage.read(key: _themeModeKey);
  Future<void> writeThemeMode(String mode) =>
      _storage.write(key: _themeModeKey, value: mode);

  Future<String?> readLocale() => _storage.read(key: _localeKey);
  Future<void> writeLocale(String code) =>
      _storage.write(key: _localeKey, value: code);

  Future<bool> readDataSaver() async =>
      (await _storage.read(key: _dataSaverKey)) == 'true';
  Future<void> writeDataSaver(bool enabled) =>
      _storage.write(key: _dataSaverKey, value: enabled ? 'true' : 'false');

  Future<void> clearSession() async {
    await deleteToken();
    await deleteActiveUniversityId();
  }
}

final Provider<SecureStorageService> secureStorageProvider =
    Provider<SecureStorageService>((Ref ref) => SecureStorageService());
