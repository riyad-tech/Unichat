import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/core/widgets/common_widgets.dart';
import 'package:unichat_mobile/features/groups/data/group_repository.dart';
import 'package:unichat_mobile/features/groups/domain/group_models.dart';

class GroupsScreen extends ConsumerStatefulWidget {
  const GroupsScreen({super.key});

  @override
  ConsumerState<GroupsScreen> createState() => _GroupsScreenState();
}

class _GroupsScreenState extends ConsumerState<GroupsScreen> {
  List<AcademicGroup> _myGroups = const <AcademicGroup>[];
  List<AcademicGroup> _discoverGroups = const <AcademicGroup>[];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final GroupRepository repo = ref.read(groupRepositoryProvider);
      final List<AcademicGroup> mine = await repo.fetchMyGroups();
      final ApiEnvelope<List<AcademicGroup>> all =
          await repo.fetchUniversityGroups(perPage: 50);
      if (!mounted) return;
      setState(() {
        _myGroups = mine;
        _discoverGroups = all.data;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _error = e.message;
          _loading = false;
        });
      }
    }
  }

  Future<void> _join(AcademicGroup group) async {
    try {
      final String msg =
          await ref.read(groupRepositoryProvider).joinGroup(group.id);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(msg.isNotEmpty ? msg : 'Joined ${group.name}')),
        );
      }
      await _load();
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final Set<String> myIds = _myGroups.map((AcademicGroup g) => g.id).toSet();

    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: Text(l10n.groups),
          bottom: const TabBar(
            tabs: <Tab>[
              Tab(text: 'My Groups'),
              Tab(text: 'Discover'),
            ],
          ),
        ),
        body: Column(
          children: <Widget>[
            const OfflineBanner(),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null
                      ? UniChatErrorView(message: _error!, onRetry: _load)
                      : TabBarView(
                          children: <Widget>[
                            _buildList(_myGroups, myIds),
                            _buildList(_discoverGroups, myIds),
                          ],
                        ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildList(List<AcademicGroup> list, Set<String> myIds) {
    if (list.isEmpty) {
      return const UniChatEmptyView(
        icon: Icons.groups_outlined,
        title: 'No academic groups found',
      );
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.all(14),
        itemCount: list.length,
        separatorBuilder: (BuildContext _, int __) => const SizedBox(height: 10),
        itemBuilder: (BuildContext context, int i) {
          final AcademicGroup g = list[i];
          final bool joined = myIds.contains(g.id);
          return Card(
            child: ListTile(
              title: Text(
                g.name,
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              subtitle: Text(
                '${g.type.replaceAll('_', ' ')} · ${g.memberCount} members${g.courseCode != null ? ' · ${g.courseCode}' : ''}',
              ),
              trailing: joined
                  ? FilledButton.tonal(
                      onPressed: g.conversationId != null
                          ? () => context.push(
                                '/chats/${g.conversationId}?title=${Uri.encodeQueryComponent(g.name)}&readOnly=${g.isReadOnly}',
                              )
                          : null,
                      child: const Text('Chat'),
                    )
                  : FilledButton(
                      onPressed: () => _join(g),
                      child: Text(
                        g.joinPolicy == 'approval_required'
                            ? 'Request'
                            : 'Join',
                      ),
                    ),
            ),
          );
        },
      ),
    );
  }
}
