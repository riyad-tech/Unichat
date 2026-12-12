import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/features/notifications/data/notification_repository.dart';
import 'package:unichat_mobile/features/notifications/domain/notification_models.dart';
import 'package:unichat_mobile/features/settings/presentation/settings_controller.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  List<NotificationPreferenceRow> _prefs = const <NotificationPreferenceRow>[];
  bool _loadingPrefs = true;
  bool _savingPrefs = false;

  @override
  void initState() {
    super.initState();
    _loadPrefs();
  }

  Future<void> _loadPrefs() async {
    try {
      final List<NotificationPreferenceRow> rows =
          await ref.read(notificationRepositoryProvider).fetchPreferences();
      if (mounted) {
        setState(() {
          _prefs = rows;
          _loadingPrefs = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loadingPrefs = false);
    }
  }

  Future<void> _savePrefs() async {
    setState(() => _savingPrefs = true);
    try {
      await ref.read(notificationRepositoryProvider).savePreferences(_prefs);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Notification preferences saved.')),
        );
      }
    } finally {
      if (mounted) setState(() => _savingPrefs = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final AppSettingsState settings = ref.watch(appSettingsProvider);
    final AppSettingsController ctrl = ref.read(appSettingsProvider.notifier);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.settings)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: <Widget>[
          Text(l10n.themeMode, style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 8),
          SegmentedButton<ThemeMode>(
            segments: const <ButtonSegment<ThemeMode>>[
              ButtonSegment<ThemeMode>(
                value: ThemeMode.system,
                label: Text('System'),
              ),
              ButtonSegment<ThemeMode>(
                value: ThemeMode.light,
                label: Text('Light'),
              ),
              ButtonSegment<ThemeMode>(
                value: ThemeMode.dark,
                label: Text('Dark'),
              ),
            ],
            selected: <ThemeMode>{settings.themeMode},
            onSelectionChanged: (Set<ThemeMode> v) => ctrl.setThemeMode(v.first),
          ),
          const SizedBox(height: 20),
          Text(l10n.language, style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 8),
          SegmentedButton<String>(
            segments: const <ButtonSegment<String>>[
              ButtonSegment<String>(value: 'en', label: Text('English')),
              ButtonSegment<String>(value: 'bn', label: Text('বাংলা')),
            ],
            selected: <String>{settings.locale.languageCode},
            onSelectionChanged: (Set<String> v) => ctrl.setLocale(Locale(v.first)),
          ),
          const SizedBox(height: 16),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(l10n.dataSaver),
            subtitle: const Text(
              'Reduces image resolution on cellular networks to save data.',
            ),
            value: settings.dataSaverEnabled,
            onChanged: ctrl.setDataSaver,
          ),
          const Divider(height: 28),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: <Widget>[
              Text(
                'Notification Channels',
                style: Theme.of(context).textTheme.titleSmall,
              ),
              FilledButton.tonal(
                onPressed: _savingPrefs ? null : _savePrefs,
                child: Text(l10n.save),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (_loadingPrefs)
            const Center(child: CircularProgressIndicator())
          else
            ..._prefs.asMap().entries.map((MapEntry<int, NotificationPreferenceRow> entry) {
              final int idx = entry.key;
              final NotificationPreferenceRow row = entry.value;
              return Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        row.category.replaceAll('_', ' ').toUpperCase(),
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Row(
                        children: <Widget>[
                          Expanded(
                            child: CheckboxListTile(
                              dense: true,
                              contentPadding: EdgeInsets.zero,
                              title: const Text('In-App', style: TextStyle(fontSize: 12)),
                              value: row.inAppEnabled,
                              onChanged: (bool? v) {
                                final List<NotificationPreferenceRow> next =
                                    List<NotificationPreferenceRow>.from(_prefs);
                                next[idx] = row.copyWith(inAppEnabled: v ?? true);
                                setState(() => _prefs = next);
                              },
                            ),
                          ),
                          Expanded(
                            child: CheckboxListTile(
                              dense: true,
                              contentPadding: EdgeInsets.zero,
                              title: const Text('Push', style: TextStyle(fontSize: 12)),
                              value: row.pushEnabled,
                              onChanged: (bool? v) {
                                final List<NotificationPreferenceRow> next =
                                    List<NotificationPreferenceRow>.from(_prefs);
                                next[idx] = row.copyWith(pushEnabled: v ?? true);
                                setState(() => _prefs = next);
                              },
                            ),
                          ),
                          Expanded(
                            child: CheckboxListTile(
                              dense: true,
                              contentPadding: EdgeInsets.zero,
                              title: const Text('Email', style: TextStyle(fontSize: 12)),
                              value: row.emailEnabled,
                              onChanged: (bool? v) {
                                final List<NotificationPreferenceRow> next =
                                    List<NotificationPreferenceRow>.from(_prefs);
                                next[idx] = row.copyWith(emailEnabled: v ?? false);
                                setState(() => _prefs = next);
                              },
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            }),
        ],
      ),
    );
  }
}
