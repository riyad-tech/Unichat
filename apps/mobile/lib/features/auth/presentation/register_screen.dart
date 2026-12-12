import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/features/auth/data/auth_repository.dart';
import 'package:unichat_mobile/features/universities/data/university_repository.dart';
import 'package:unichat_mobile/features/universities/domain/university_models.dart';

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _nameCtrl = TextEditingController();
  final TextEditingController _emailCtrl = TextEditingController();
  final TextEditingController _phoneCtrl = TextEditingController();
  final TextEditingController _batchCtrl = TextEditingController();
  final TextEditingController _studentIdCtrl = TextEditingController();
  final TextEditingController _passwordCtrl = TextEditingController();
  final TextEditingController _confirmCtrl = TextEditingController();

  List<PublicUniversity> _universities = const <PublicUniversity>[];
  List<CatalogDepartment> _departments = const <CatalogDepartment>[];
  String? _selectedUniversityId;
  String? _selectedDepartmentId;
  String? _selectedProgramId;
  String? _idCardPath;
  String? _idCardName;
  bool _loadingCatalog = true;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadUniversities();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _phoneCtrl.dispose();
    _batchCtrl.dispose();
    _studentIdCtrl.dispose();
    _passwordCtrl.dispose();
    _confirmCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadUniversities() async {
    try {
      final List<PublicUniversity> list =
          await ref.read(universityRepositoryProvider).fetchUniversities();
      if (!mounted) return;
      setState(() {
        _universities = list;
        _selectedUniversityId = list.isNotEmpty ? list.first.id : null;
        _loadingCatalog = false;
      });
      if (_selectedUniversityId != null) {
        await _loadDepartments(_selectedUniversityId!);
      }
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _error = e.message;
          _loadingCatalog = false;
        });
      }
    }
  }

  Future<void> _loadDepartments(String universityId) async {
    try {
      final List<CatalogDepartment> depts = await ref
          .read(universityRepositoryProvider)
          .fetchAcademicCatalog(universityId);
      if (!mounted) return;
      final CatalogDepartment? first = depts.isNotEmpty ? depts.first : null;
      setState(() {
        _departments = depts;
        _selectedDepartmentId = first?.id;
        _selectedProgramId =
            (first != null && first.programs.isNotEmpty) ? first.programs.first.id : null;
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _departments = const <CatalogDepartment>[];
          _selectedDepartmentId = null;
          _selectedProgramId = null;
        });
      }
    }
  }

  List<CatalogProgram> get _availablePrograms {
    for (final CatalogDepartment d in _departments) {
      if (d.id == _selectedDepartmentId) return d.programs;
    }
    return const <CatalogProgram>[];
  }

  Future<void> _pickIdCard() async {
    final FilePickerResult? result = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: const <String>['jpg', 'jpeg', 'png', 'webp', 'pdf'],
    );
    if (result != null && result.files.single.path != null) {
      setState(() {
        _idCardPath = result.files.single.path;
        _idCardName = result.files.single.name;
      });
    }
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (_selectedUniversityId == null ||
        _selectedDepartmentId == null ||
        _selectedProgramId == null) {
      setState(() => _error = 'Please select university, department, and program.');
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      await ref.read(authRepositoryProvider).registerStudent(
            name: _nameCtrl.text,
            email: _emailCtrl.text,
            phone: _phoneCtrl.text,
            password: _passwordCtrl.text,
            passwordConfirmation: _confirmCtrl.text,
            universityId: _selectedUniversityId!,
            departmentId: _selectedDepartmentId!,
            programId: _selectedProgramId!,
            batch: _batchCtrl.text,
            studentId: _studentIdCtrl.text,
            idCardPath: _idCardPath,
          );
      if (mounted) {
        context.go(
          '/verify-otp?email=${Uri.encodeQueryComponent(_emailCtrl.text.trim())}',
        );
      }
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.register)),
      body: _loadingCatalog
          ? const Center(child: CircularProgressIndicator())
          : SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    if (_error != null) ...<Widget>[
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Theme.of(context).colorScheme.errorContainer,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(_error!),
                      ),
                      const SizedBox(height: 12),
                    ],
                    TextFormField(
                      controller: _nameCtrl,
                      decoration: InputDecoration(labelText: l10n.fullName),
                      validator: (String? v) =>
                          (v == null || v.trim().length < 2) ? 'Required' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _emailCtrl,
                      keyboardType: TextInputType.emailAddress,
                      decoration: InputDecoration(labelText: l10n.email),
                      validator: (String? v) =>
                          (v == null || !v.contains('@')) ? 'Invalid email' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _phoneCtrl,
                      keyboardType: TextInputType.phone,
                      decoration: InputDecoration(labelText: l10n.phone),
                      validator: (String? v) =>
                          (v == null || v.trim().length < 7) ? 'Required' : null,
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      value: _selectedUniversityId,
                      decoration:
                          InputDecoration(labelText: l10n.selectUniversity),
                      items: _universities
                          .map(
                            (PublicUniversity u) => DropdownMenuItem<String>(
                              value: u.id,
                              child: Text(u.name, overflow: TextOverflow.ellipsis),
                            ),
                          )
                          .toList(),
                      onChanged: (String? id) {
                        if (id != null) {
                          setState(() => _selectedUniversityId = id);
                          _loadDepartments(id);
                        }
                      },
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      value: _selectedDepartmentId,
                      decoration: const InputDecoration(labelText: 'Department'),
                      items: _departments
                          .map(
                            (CatalogDepartment d) => DropdownMenuItem<String>(
                              value: d.id,
                              child: Text('${d.code} — ${d.name}'),
                            ),
                          )
                          .toList(),
                      onChanged: (String? id) {
                        setState(() {
                          _selectedDepartmentId = id;
                          final List<CatalogProgram> progs = _availablePrograms;
                          _selectedProgramId =
                              progs.isNotEmpty ? progs.first.id : null;
                        });
                      },
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      value: _selectedProgramId,
                      decoration: const InputDecoration(labelText: 'Program'),
                      items: _availablePrograms
                          .map(
                            (CatalogProgram p) => DropdownMenuItem<String>(
                              value: p.id,
                              child: Text(p.name, overflow: TextOverflow.ellipsis),
                            ),
                          )
                          .toList(),
                      onChanged: (String? id) =>
                          setState(() => _selectedProgramId = id),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: <Widget>[
                        Expanded(
                          child: TextFormField(
                            controller: _batchCtrl,
                            decoration: InputDecoration(labelText: l10n.batch),
                            validator: (String? v) =>
                                (v == null || v.trim().isEmpty) ? 'Required' : null,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: TextFormField(
                            controller: _studentIdCtrl,
                            decoration: InputDecoration(labelText: l10n.studentId),
                            validator: (String? v) =>
                                (v == null || v.trim().isEmpty) ? 'Required' : null,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _passwordCtrl,
                      obscureText: true,
                      decoration: InputDecoration(labelText: l10n.password),
                      validator: (String? v) =>
                          (v == null || v.length < 8) ? 'Min 8 characters' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _confirmCtrl,
                      obscureText: true,
                      decoration:
                          const InputDecoration(labelText: 'Confirm Password'),
                      validator: (String? v) =>
                          v != _passwordCtrl.text ? 'Passwords do not match' : null,
                    ),
                    const SizedBox(height: 14),
                    OutlinedButton.icon(
                      onPressed: _pickIdCard,
                      icon: const Icon(Icons.upload_file_outlined),
                      label: Text(
                        _idCardName ?? 'Upload Student ID Card (Optional, Private)',
                      ),
                    ),
                    const SizedBox(height: 20),
                    FilledButton(
                      onPressed: _submitting ? null : _submit,
                      child: _submitting
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : Text(l10n.register),
                    ),
                  ],
                ),
              ),
            ),
    );
  }
}
