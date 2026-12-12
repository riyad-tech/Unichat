import 'dart:math';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/config/app_config.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/core/storage/secure_storage_service.dart';

class ApiClient {
  ApiClient({
    required SecureStorageService storage,
    Dio? dio,
    this.onUnauthorized,
  })  : _storage = storage,
        _dio = dio ??
            Dio(
              BaseOptions(
                baseUrl: AppConfig.apiBaseUrl,
                connectTimeout: const Duration(seconds: 15),
                receiveTimeout: const Duration(seconds: 25),
                sendTimeout: const Duration(seconds: 30),
                headers: const <String, String>{
                  'Accept': 'application/json',
                },
              ),
            ) {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (RequestOptions options, RequestInterceptorHandler handler) async {
          final String? token = await _storage.readToken();
          final String? universityId = await _storage.readActiveUniversityId();

          options.headers[AppConfig.requestIdHeader] ??= _generateRequestId();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          if (universityId != null &&
              universityId.isNotEmpty &&
              !options.headers.containsKey(AppConfig.universityContextHeader)) {
            options.headers[AppConfig.universityContextHeader] = universityId;
          }
          handler.next(options);
        },
        onError: (DioException error, ErrorInterceptorHandler handler) async {
          if (error.response?.statusCode == 401) {
            onUnauthorized?.call();
          }
          handler.next(error);
        },
      ),
    );
  }

  final SecureStorageService _storage;
  final Dio _dio;
  final void Function()? onUnauthorized;

  static final Random _random = Random.secure();

  static String _generateRequestId() {
    final int ts = DateTime.now().microsecondsSinceEpoch;
    final int rand = _random.nextInt(1 << 30);
    return 'mob-$ts-$rand';
  }

  Future<ApiEnvelope<T>> get<T>(
    String path, {
    Map<String, dynamic>? queryParameters,
    required T Function(Object? json) parser,
    String? universityIdOverride,
  }) async {
    return _execute<T>(
      () => _dio.get<Map<String, dynamic>>(
        path,
        queryParameters: queryParameters,
        options: _buildOptions(universityIdOverride: universityIdOverride),
      ),
      parser: parser,
    );
  }

  Future<ApiEnvelope<T>> post<T>(
    String path, {
    Object? data,
    required T Function(Object? json) parser,
    String? idempotencyKey,
    String? universityIdOverride,
  }) async {
    return _execute<T>(
      () => _dio.post<Map<String, dynamic>>(
        path,
        data: data,
        options: _buildOptions(
          idempotencyKey: idempotencyKey,
          universityIdOverride: universityIdOverride,
        ),
      ),
      parser: parser,
    );
  }

  Future<ApiEnvelope<T>> patch<T>(
    String path, {
    Object? data,
    required T Function(Object? json) parser,
  }) async {
    return _execute<T>(
      () => _dio.patch<Map<String, dynamic>>(path, data: data),
      parser: parser,
    );
  }

  Future<ApiEnvelope<T>> put<T>(
    String path, {
    Object? data,
    required T Function(Object? json) parser,
  }) async {
    return _execute<T>(
      () => _dio.put<Map<String, dynamic>>(path, data: data),
      parser: parser,
    );
  }

  Future<ApiEnvelope<T>> delete<T>(
    String path, {
    required T Function(Object? json) parser,
  }) async {
    return _execute<T>(
      () => _dio.delete<Map<String, dynamic>>(path),
      parser: parser,
    );
  }

  Options? _buildOptions({
    String? idempotencyKey,
    String? universityIdOverride,
  }) {
    final Map<String, dynamic> extraHeaders = <String, dynamic>{};
    if (idempotencyKey != null && idempotencyKey.isNotEmpty) {
      extraHeaders[AppConfig.idempotencyKeyHeader] = idempotencyKey;
    }
    if (universityIdOverride != null && universityIdOverride.isNotEmpty) {
      extraHeaders[AppConfig.universityContextHeader] = universityIdOverride;
    }
    if (extraHeaders.isEmpty) return null;
    return Options(headers: extraHeaders);
  }

  Future<ApiEnvelope<T>> _execute<T>(
    Future<Response<Map<String, dynamic>>> Function() request, {
    required T Function(Object? json) parser,
  }) async {
    try {
      final Response<Map<String, dynamic>> response = await request();
      final Map<String, dynamic> body =
          response.data ?? const <String, dynamic>{};
      final bool success = body['success'] as bool? ?? false;

      if (!success) {
        throw _parseError(response.statusCode ?? 500, body);
      }

      final Map<String, dynamic> metaJson =
          (body['meta'] as Map<String, dynamic>?) ?? const <String, dynamic>{};
      final Map<String, dynamic>? pagJson =
          body['pagination'] as Map<String, dynamic>?;

      OffsetPagination? offsetPag;
      CursorPagination? cursorPag;
      if (pagJson != null) {
        if (pagJson.containsKey('next_cursor') ||
            pagJson['type'] == 'cursor') {
          cursorPag = CursorPagination.fromJson(pagJson);
        } else {
          offsetPag = OffsetPagination.fromJson(pagJson);
        }
      }

      return ApiEnvelope<T>(
        success: true,
        message: body['message'] as String? ?? '',
        data: parser(body['data']),
        meta: ApiMeta.fromJson(metaJson),
        offsetPagination: offsetPag,
        cursorPagination: cursorPag,
      );
    } on ApiException {
      rethrow;
    } on DioException catch (e) {
      if (e.response?.data is Map<String, dynamic>) {
        throw _parseError(
          e.response?.statusCode ?? 500,
          e.response!.data as Map<String, dynamic>,
        );
      }
      if (e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.receiveTimeout ||
          e.type == DioExceptionType.sendTimeout ||
          e.type == DioExceptionType.connectionError) {
        throw const ApiException(
          statusCode: 0,
          code: 'NETWORK_UNAVAILABLE',
          message:
              'Unable to reach UniChat servers. Check your mobile or Wi-Fi connection.',
        );
      }
      throw ApiException(
        statusCode: e.response?.statusCode ?? 500,
        code: 'HTTP_ERROR',
        message: e.message ?? 'Unexpected network error.',
      );
    }
  }

  ApiException _parseError(int statusCode, Map<String, dynamic> body) {
    final Map<String, dynamic> errorObj =
        (body['error'] as Map<String, dynamic>?) ?? const <String, dynamic>{};
    final Map<String, dynamic>? rawFields =
        errorObj['fields'] as Map<String, dynamic>?;
    final Map<String, List<String>> parsedFields = <String, List<String>>{};

    if (rawFields != null) {
      rawFields.forEach((String key, dynamic val) {
        if (val is List<dynamic>) {
          parsedFields[key] = val.map((dynamic e) => e.toString()).toList();
        }
      });
    }

    final Map<String, dynamic>? meta = body['meta'] as Map<String, dynamic>?;
    return ApiException(
      statusCode: statusCode,
      code: errorObj['code'] as String? ?? 'UNKNOWN_ERROR',
      message: errorObj['message'] as String? ?? 'Request failed.',
      fields: parsedFields,
      requestId: meta?['request_id'] as String?,
    );
  }
}

final Provider<ApiClient> apiClientProvider = Provider<ApiClient>((Ref ref) {
  final SecureStorageService storage = ref.watch(secureStorageProvider);
  return ApiClient(storage: storage);
});
