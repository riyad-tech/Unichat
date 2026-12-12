import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/features/auth/domain/auth_models.dart';
import 'package:unichat_mobile/features/auth/presentation/auth_controller.dart';
import 'package:unichat_mobile/features/verification/data/verification_repository.dart';

class VerificationStatusScreen extends ConsumerStatefulWidget {
  const VerificationStatusScreen({super.key});

  @override
  ConsumerState<VerificationStatusScreen> createState() =>
      _VerificationStatusScreenState();
}

class _VerificationStatusScreenState
    extends ConsumerState<VerificationStatusScreen> {
  bool _uploading = false;
  String? _feedback;

  Future<void> _uploadIdCard(String verificationRequestId) async {
    final FilePickerResult? picked = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: const <String>['jpg', 'jpeg', 'png', 'webp', 'pdf'],
    );
    if (picked == null || picked.files.single.path == null) return;

    setState(() {
      _uploading = true;
      _feedback = null;
    });
    try {
      await ref.read(verificationRepositoryProvider).uploadPrivateIdCard(
            verificationRequestId: verificationRequestId,
            filePath: picked.files.single.path!,
          );
      await ref.read(authControllerProvider.notifier).refreshSession();
      setState(() => _feedback = 'ID card uploaded privately for admin review.');
    } on ApiException catch (e) {
      setState(() => _feedback = e.message);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AuthState auth = ref.watch(authControllerProvider);
    final AuthMembership? m = auth.activeMembership;

    return Scaffold(
      appBar: AppBar(title: const Text('University Verification')),
      body: RefreshIndicator(
        onRefresh: () =>
            ref.read(authControllerProvider.notifier).refreshSession(),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: <Widget>[
            if (_feedback != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Text(_feedback!),
                  ),
                ),
              ),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      m?.university?.name ?? 'Active University',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    Text('Membership Status: ${m?.status ?? 'pending'}'),
                    Text(
                      'Verification Request: ${m?.verificationStatus ?? 'none'}',
                    ),
                    if (m?.studentId != null)
                      Text('Student ID: ${m!.studentId}'),
                    if (m?.verificationReviewNotes != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Text(
                          'Admin Note: ${m!.verificationReviewNotes}',
                          style: const TextStyle(fontWeight: FontWeight.w500),
                        ),
                      ),
                    if (m?.verificationRequestId != null &&
                        m?.status != 'approved') ...<Widget>[
                      const SizedBox(height: 16),
                      FilledButton.icon(
                        onPressed: _uploading
                            ? null
                            : () => _uploadIdCard(m!.verificationRequestId!),
                        icon: const Icon(Icons.upload_file),
                        label: Text(
                          _uploading
                              ? 'Uploading...'
                              : 'Upload Private University ID Card',
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
