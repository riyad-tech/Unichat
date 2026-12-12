import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/features/auth/domain/auth_models.dart';
import 'package:unichat_mobile/features/auth/presentation/auth_controller.dart';

class UniversitySelectionScreen extends ConsumerWidget {
  const UniversitySelectionScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final AuthState auth = ref.watch(authControllerProvider);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.selectUniversity)),
      body: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: auth.memberships.length,
        separatorBuilder: (BuildContext _, int __) => const SizedBox(height: 10),
        itemBuilder: (BuildContext context, int index) {
          final AuthMembership m = auth.memberships[index];
          final bool active = m.universityId == auth.activeUniversityId;
          return Card(
            child: ListTile(
              leading: CircleAvatar(
                child: Text(m.university?.code ?? 'U'),
              ),
              title: Text(m.university?.name ?? m.universityId),
              subtitle: Text(
                '${m.role ?? 'member'} · ${m.status}${m.studentId != null ? ' · ID: ${m.studentId}' : ''}',
              ),
              trailing: active
                  ? const Icon(Icons.check_circle, color: Colors.green)
                  : const Icon(Icons.chevron_right),
              onTap: () async {
                await ref
                    .read(authControllerProvider.notifier)
                    .selectUniversity(m.universityId);
                if (context.mounted) context.go('/home');
              },
            ),
          );
        },
      ),
    );
  }
}
