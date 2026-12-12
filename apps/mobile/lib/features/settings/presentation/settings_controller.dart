import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/storage/secure_storage_service.dart';

class AppSettingsState {
  const AppSettingsState({
    this.themeMode = ThemeMode.system,
    this.locale = const Locale('en'),
    this.dataSaverEnabled = false,
  });

  final ThemeMode themeMode;
  final Locale locale;
  final bool dataSaverEnabled;

  AppSettingsState copyWith({
    ThemeMode? themeMode,
    Locale? locale,
    bool? dataSaverEnabled,
  }) {
    return AppSettingsState(
      themeMode: themeMode ?? this.themeMode,
      locale: locale ?? this.locale,
      dataSaverEnabled: dataSaverEnabled ?? this.dataSaverEnabled,
    );
  }
}

class AppSettingsController extends StateNotifier<AppSettingsState> {
  AppSettingsController(this._storage) : super(const AppSettingsState()) {
    _load();
  }

  final SecureStorageService _storage;

  Future<void> _load() async {
    final String? savedTheme = await _storage.readThemeMode();
    final String? savedLocale = await _storage.readLocale();
    final bool dataSaver = await _storage.readDataSaver();

    final ThemeMode mode = switch (savedTheme) {
      'dark' => ThemeMode.dark,
      'light' => ThemeMode.light,
      _ => ThemeMode.system,
    };
    final Locale locale = savedLocale == 'bn'
        ? const Locale('bn')
        : const Locale('en');

    state = AppSettingsState(
      themeMode: mode,
      locale: locale,
      dataSaverEnabled: dataSaver,
    );
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    state = state.copyWith(themeMode: mode);
    await _storage.writeThemeMode(mode.name);
  }

  Future<void> setLocale(Locale locale) async {
    state = state.copyWith(locale: locale);
    await _storage.writeLocale(locale.languageCode);
  }

  Future<void> setDataSaver(bool enabled) async {
    state = state.copyWith(dataSaverEnabled: enabled);
    await _storage.writeDataSaver(enabled);
  }
}

final StateNotifierProvider<AppSettingsController, AppSettingsState>
    appSettingsProvider =
    StateNotifierProvider<AppSettingsController, AppSettingsState>((Ref ref) {
  return AppSettingsController(ref.watch(secureStorageProvider));
});
