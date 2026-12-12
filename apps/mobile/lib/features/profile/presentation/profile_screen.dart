import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/core/network/api_client.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/features/auth/domain/auth_models.dart';
import 'package:unichat_mobile/features/auth/presentation/auth_controller.dart';

class ActiveSessionInfo {
  const ActiveSessionInfo({
    required this.id,
    required this.name,
    required this.isCurrent,
  });

  final int id;
  final String name;
  final bool isCurrent;

  factory ActiveSessionInfo.fromJson(Map<String, dynamic> json) {
    return ActiveSessionInfo(
      id: (json['id'] as num?)?.toInt() ?? 0,
      name: json['name'] as String? ?? 'Session',
      isCurrent: json['is_current'] as bool? ?? false,
    );
  }
}

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  List<ActiveSessionInfo> _sessions = const <ActiveSessionInfo>[];
  bool _loadingSessions = true;

  @override
  void initState() {
    super.initState();
    _loadSessions();
  }

  Future<void> _loadSessions() async {
    try {
      final ApiEnvelope<List<ActiveSessionInfo>> res =
          await ref.read(apiClientProvider).get<List<ActiveSessionInfo>>(
                '/auth/sessions',
                parser: (Object? json) =>
                    ((json as List<dynamic>?) ?? const <dynamic>[])
                        .whereType<Map<String, dynamic>>()
                        .map(ActiveSessionInfo.fromJson)
                        .toList(),
              );
      if (mounted) {
        setState(() {
          _sessions = res.data;
          _loadingSessions = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loadingSessions = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final AuthState auth = ref.watch(authControllerProvider);
    final AuthUser? user = auth.user;

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.profile),
        actions: <Widget>[
          IconButton(
            tooltip: l10n.settings,
            icon: const Icon(Icons.settings_outlined),
            onPressed: () => context.push('/settings'),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await ref.read(authControllerProvider.notifier).refreshSession();
          await _loadSessions();
        },
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: <Widget>[
            Card(
              child: ListTile(
                leading: CircleAvatar(
                  child: Text(
                    (user?.name.isNotEmpty ?? false)
                        ? user!.name.substring(0, 1).toUpperCase()
                        : 'S',
                  ),
                ),
                title: Text(
                  user?.name ?? 'Student',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: Text('${user?.email ?? ''}\nStatus: ${user?.status ?? ''}'),
                isThreeLine: true,
              ),
            ),
            const SizedBox(height: 12),
            Card(
              child: Column(
                children: <Widget>[
                  ListTile(
                    leading: const Icon(Icons.school_outlined),
                    title: Text(l10n.selectUniversity),
                    subtitle: Text(
                      auth.activeMembership?.university?.name ?? 'Select active campus',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/universities'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    leading: const Icon(Icons.verified_user_outlined),
                    title: const Text('Verification Status'),
                    subtitle: Text(auth.activeMembership?.status ?? 'pending'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/verification'),
                  ),
                  const Divider(height: 1),
                  ListTile(
                    leading: const Icon(Icons.tune_outlined),
                    title: Text(l10n.settings),
                    subtitle: const Text('Theme, Bangla/English, Notification Preferences'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => context.push('/settings'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            Text(
              'Active Sessions (${_sessions.length})',
              style: Theme.of(context).textTheme.titleSmall,
            ),
            const SizedBox(height: 8),
            if (_loadingSessions)
              const Center(child: CircularProgressIndicator())
            else
              ..._sessions.map(
                (ActiveSessionInfo s) => Card(
                  child: ListTile(
                    leading: const Icon(Icons.devices),
                    title: Text(s.name),
                    subtitle: Text(s.isCurrent ? 'Current device' : 'Active session'),
                    trailing: s.isCurrent
                        ? null
                        : IconButton(
                            icon: const Icon(Icons.delete_outline),
                            onPressed: () async {
                              await ref.read(apiClientProvider).delete<void>(
                                    '/auth/sessions/${s.id}',
                                    parser: (_) {},
                                  );
                              await _loadSessions();
                            },
                          ),
                  ),
                ),
              ),
            const SizedBox(height: 16),
            OutlinedButton.icon(
              onPressed: () async {
                await ref.read(authControllerProvider.notifier).signOut();
                if (context.mounted) context.go('/login');
              },
              icon: const Icon(Icons.logout),
              label: Text(l10n.signOut),
            ),
          ],
        ),
      ),
    );
  }
}
