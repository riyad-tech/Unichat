import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/core/notifications/fcm_notification_service.dart';
import 'package:unichat_mobile/core/realtime/reverb_websocket_service.dart';
import 'package:unichat_mobile/core/storage/secure_storage_service.dart';
import 'package:unichat_mobile/features/auth/data/auth_repository.dart';
import 'package:unichat_mobile/features/auth/domain/auth_models.dart';

class AuthState {
  const AuthState({
    this.isInitializing = true,
    this.user,
    this.memberships = const <AuthMembership>[],
    this.activeUniversityId,
    this.errorMessage,
  });

  final bool isInitializing;
  final AuthUser? user;
  final List<AuthMembership> memberships;
  final String? activeUniversityId;
  final String? errorMessage;

  bool get isAuthenticated => user != null;

  AuthMembership? get activeMembership {
    if (activeUniversityId == null) return null;
    for (final AuthMembership m in memberships) {
      if (m.universityId == activeUniversityId) return m;
    }
    return memberships.isNotEmpty ? memberships.first : null;
  }

  AuthState copyWith({
    bool? isInitializing,
    AuthUser? user,
    bool clearUser = false,
    List<AuthMembership>? memberships,
    String? activeUniversityId,
    bool clearUniversity = false,
    String? errorMessage,
    bool clearError = false,
  }) {
    return AuthState(
      isInitializing: isInitializing ?? this.isInitializing,
      user: clearUser ? null : (user ?? this.user),
      memberships: memberships ?? this.memberships,
      activeUniversityId: clearUniversity
          ? null
          : (activeUniversityId ?? this.activeUniversityId),
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class AuthController extends StateNotifier<AuthState> {
  AuthController({
    required AuthRepository repository,
    required SecureStorageService storage,
    required ReverbWebSocketService reverb,
    required FcmNotificationService fcm,
  })  : _repository = repository,
        _storage = storage,
        _reverb = reverb,
        _fcm = fcm,
        super(const AuthState()) {
    bootstrap();
  }

  final AuthRepository _repository;
  final SecureStorageService _storage;
  final ReverbWebSocketService _reverb;
  final FcmNotificationService _fcm;

  Future<void> bootstrap() async {
    final String? token = await _storage.readToken();
    if (token == null || token.isEmpty) {
      state = const AuthState(isInitializing: false);
      return;
    }
    await refreshSession();
  }

  Future<void> login({
    required String email,
    required String password,
  }) async {
    state = state.copyWith(clearError: true);
    final String platformLabel =
        defaultTargetPlatform == TargetPlatform.iOS ? 'iOS' : 'Android';

    final AuthSession session = await _repository.login(
      email: email,
      password: password,
      deviceName: 'UniChat $platformLabel App',
    );

    if (session.token != null && session.token!.isNotEmpty) {
      await _storage.writeToken(session.token!);
    }

    await _applySession(session);
    await _fcm.initializeAndRegisterDevice();
  }

  Future<void> refreshSession() async {
    try {
      final AuthSession session = await _repository.fetchMe();
      await _applySession(session);
      await _fcm.initializeAndRegisterDevice();
    } on ApiException catch (e) {
      if (e.isUnauthorized) {
        await _storage.clearSession();
        state = const AuthState(isInitializing: false);
      } else {
        state = state.copyWith(isInitializing: false, errorMessage: e.message);
      }
    } catch (_) {
      state = state.copyWith(
        isInitializing: false,
        errorMessage: 'Unable to verify session.',
      );
    }
  }

  Future<void> selectUniversity(String universityId) async {
    await _storage.writeActiveUniversityId(universityId);
    state = state.copyWith(activeUniversityId: universityId);
    await _reverb.disconnectAndClear();
    final AuthUser? currentUser = state.user;
    if (currentUser != null) {
      await _reverb.subscribePrivate(
        'university.$universityId.user.${currentUser.id}',
      );
    }
  }

  Future<void> signOut({bool allDevices = false}) async {
    try {
      if (allDevices) {
        await _repository.logoutAll();
      } else {
        await _repository.logout();
      }
    } catch (_) {
      // Always clear local secure credentials even if offline
    }
    await _reverb.disconnectAndClear();
    await _storage.clearSession();
    state = const AuthState(isInitializing: false);
  }

  Future<void> _applySession(AuthSession session) async {
    final String? savedUniv = await _storage.readActiveUniversityId();
    final List<AuthMembership> approved =
        session.memberships.where((AuthMembership m) => m.isApproved).toList();

    AuthMembership? selected;
    for (final AuthMembership m in approved) {
      if (m.universityId == savedUniv) {
        selected = m;
        break;
      }
    }
    selected ??= approved.isNotEmpty
        ? approved.first
        : (session.memberships.isNotEmpty ? session.memberships.first : null);

    if (selected != null) {
      await _storage.writeActiveUniversityId(selected.universityId);
    }

    state = AuthState(
      isInitializing: false,
      user: session.user,
      memberships: session.memberships,
      activeUniversityId: selected?.universityId,
    );

    if (selected != null) {
      await _reverb.subscribePrivate(
        'university.${selected.universityId}.user.${session.user.id}',
      );
    }
  }
}

final StateNotifierProvider<AuthController, AuthState> authControllerProvider =
    StateNotifierProvider<AuthController, AuthState>((Ref ref) {
  return AuthController(
    repository: ref.watch(authRepositoryProvider),
    storage: ref.watch(secureStorageProvider),
    reverb: ref.watch(reverbServiceProvider),
    fcm: ref.watch(fcmServiceProvider),
  );
});
