/// Build-time environment configuration supplied via `--dart-define`.
/// Never hardcode production API keys, tokens, or secrets in source files.
abstract final class AppConfig {
  static const String apiBaseUrl = String.fromEnvironment(
    'UNICHAT_API_BASE_URL',
    defaultValue: 'http://10.0.2.2:8000/api/v1',
  );

  static const String reverbHost = String.fromEnvironment(
    'UNICHAT_REVERB_HOST',
    defaultValue: '10.0.2.2',
  );

  static const int reverbPort = int.fromEnvironment(
    'UNICHAT_REVERB_PORT',
    defaultValue: 8080,
  );

  static const String reverbScheme = String.fromEnvironment(
    'UNICHAT_REVERB_SCHEME',
    defaultValue: 'http',
  );

  /// Public Reverb application key passed via `--dart-define=UNICHAT_REVERB_APP_KEY=...`.
  static const String reverbAppKey = String.fromEnvironment(
    'UNICHAT_REVERB_APP_KEY',
    defaultValue: '',
  );

  static const String deepLinkScheme = String.fromEnvironment(
    'UNICHAT_DEEP_LINK_SCHEME',
    defaultValue: 'unichat',
  );

  static const String universalLinkHost = String.fromEnvironment(
    'UNICHAT_UNIVERSAL_LINK_HOST',
    defaultValue: 'app.unichat.edu',
  );

  static const String apiPrefix = '/api/v1';
  static const String universityContextHeader = 'X-University-ID';
  static const String requestIdHeader = 'X-Request-ID';
  static const String idempotencyKeyHeader = 'Idempotency-Key';

  static const String storageTimezone = 'UTC';
  static const String defaultDisplayTimezone = 'Asia/Dhaka';

  static String get apiOrigin =>
      apiBaseUrl.replaceFirst(RegExp(r'/api/v1/?$'), '');

  static String get broadcastingAuthEndpoint => '$apiOrigin/broadcasting/auth';

  static Uri get reverbWebSocketUri {
    final bool secure = reverbScheme == 'https' || reverbScheme == 'wss';
    return Uri(
      scheme: secure ? 'wss' : 'ws',
      host: reverbHost,
      port: reverbPort,
      path: '/app/$reverbAppKey',
      queryParameters: const <String, String>{
        'protocol': '7',
        'client': 'unichat-flutter',
        'version': '1.0.0',
      },
    );
  }
}
