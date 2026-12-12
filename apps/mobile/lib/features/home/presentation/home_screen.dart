import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/core/time/countdown_utils.dart';
import 'package:unichat_mobile/core/widgets/common_widgets.dart';
import 'package:unichat_mobile/features/auth/presentation/auth_controller.dart';
import 'package:unichat_mobile/features/chats/data/chat_repository.dart';
import 'package:unichat_mobile/features/chats/domain/chat_models.dart';
import 'package:unichat_mobile/features/groups/data/group_repository.dart';
import 'package:unichat_mobile/features/groups/domain/group_models.dart';
import 'package:unichat_mobile/features/notices/data/notice_repository.dart';
import 'package:unichat_mobile/features/notices/domain/notice_models.dart';
import 'package:unichat_mobile/features/notifications/data/notification_repository.dart';
import 'package:unichat_mobile/features/planner/data/planner_repository.dart';
import 'package:unichat_mobile/features/planner/domain/planner_models.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  List<NoticeCenterItem> _upcomingNotices = const <NoticeCenterItem>[];
  List<ConversationItem> _conversations = const <ConversationItem>[];
  List<AcademicGroup> _groups = const <AcademicGroup>[];
  PlannerViewData? _todayPlanner;
  int _unreadNotifications = 0;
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
      final results = await Future.wait<Object>(<Future<Object>>[
        ref.read(noticeRepositoryProvider).fetchNoticeCenter(
              filter: 'upcoming',
              perPage: 5,
            ),
        ref.read(chatRepositoryProvider).fetchConversations(perPage: 5),
        ref.read(groupRepositoryProvider).fetchMyGroups(),
        ref.read(plannerRepositoryProvider).fetchView(view: 'daily'),
        ref.read(notificationRepositoryProvider).fetchUnreadCount(),
      ]);

      if (!mounted) return;
      setState(() {
        _upcomingNotices = (results[0] as ApiEnvelope<List<NoticeCenterItem>>).data;
        _conversations = (results[1] as ApiEnvelope<List<ConversationItem>>).data;
        _groups = results[2] as List<AcademicGroup>;
        _todayPlanner = results[3] as PlannerViewData;
        _unreadNotifications = results[4] as int;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _error = e.message;
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _error = 'Unable to load dashboard summary.';
          _loading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final AuthState auth = ref.watch(authControllerProvider);
    final int unreadChats = _conversations.fold<int>(
      0,
      (int sum, ConversationItem c) => sum + c.unreadCount,
    );

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(l10n.appName, style: const TextStyle(fontWeight: FontWeight.w700)),
            if (auth.activeMembership?.university != null)
              Text(
                auth.activeMembership!.university!.shortName ??
                    auth.activeMembership!.university!.name,
                style: Theme.of(context).textTheme.bodySmall,
              ),
          ],
        ),
        actions: <Widget>[
          if (auth.memberships.length > 1)
            IconButton(
              tooltip: l10n.selectUniversity,
              icon: const Icon(Icons.school_outlined),
              onPressed: () => context.push('/universities'),
            ),
          IconButton(
            tooltip: l10n.notifications,
            icon: Badge(
              isLabelVisible: _unreadNotifications > 0,
              label: Text('$_unreadNotifications'),
              child: const Icon(Icons.notifications_outlined),
            ),
            onPressed: () => context.push('/notifications'),
          ),
        ],
      ),
      body: Column(
        children: <Widget>[
          const OfflineBanner(),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? UniChatErrorView(message: _error!, onRetry: _load)
                    : RefreshIndicator(
                        onRefresh: _load,
                        child: ListView(
                          padding: const EdgeInsets.all(16),
                          children: <Widget>[
                            Text(
                              'Hello, ${auth.user?.name.split(' ').first ?? 'Student'}',
                              style: Theme.of(context)
                                  .textTheme
                                  .headlineSmall
                                  ?.copyWith(fontWeight: FontWeight.w700),
                            ),
                            const SizedBox(height: 12),
                            Row(
                              children: <Widget>[
                                Expanded(
                                  child: _MetricTile(
                                    label: l10n.upcomingDeadlines,
                                    value: '${_upcomingNotices.length}',
                                    onTap: () => context.go('/notices'),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: _MetricTile(
                                    label: l10n.unreadMessages,
                                    value: '$unreadChats',
                                    onTap: () => context.go('/chats'),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 18),
                            Text(
                              l10n.upcomingDeadlines,
                              style: Theme.of(context)
                                  .textTheme
                                  .titleMedium
                                  ?.copyWith(fontWeight: FontWeight.w700),
                            ),
                            const SizedBox(height: 8),
                            if (_upcomingNotices.isEmpty)
                              const Card(
                                child: Padding(
                                  padding: EdgeInsets.all(16),
                                  child: Text('No upcoming deadlines.'),
                                ),
                              )
                            else
                              ..._upcomingNotices.map(
                                (NoticeCenterItem n) => Card(
                                  margin: const EdgeInsets.only(bottom: 8),
                                  child: ListTile(
                                    title: Text(
                                      n.title,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                    subtitle: Text(
                                      '${n.courseCode ?? n.noticeType} · ${CountdownUtils.formatDhakaTimestamp(n.deadlineAt)}',
                                    ),
                                    trailing: CountdownChip(
                                      deadlineUtc: n.deadlineAt,
                                      noticeStatus: n.status,
                                      isCompleted: n.isCompleted,
                                    ),
                                    onTap: () => context.go('/notices'),
                                  ),
                                ),
                              ),
                            const SizedBox(height: 16),
                            Text(
                              l10n.todaysEvents,
                              style: Theme.of(context)
                                  .textTheme
                                  .titleMedium
                                  ?.copyWith(fontWeight: FontWeight.w700),
                            ),
                            const SizedBox(height: 8),
                            if ((_todayPlanner?.events ?? const <PlannerEventItem>[])
                                .isEmpty)
                              const Card(
                                child: Padding(
                                  padding: EdgeInsets.all(16),
                                  child: Text('No events scheduled today.'),
                                ),
                              )
                            else
                              ..._todayPlanner!.events.map(
                                (PlannerEventItem ev) => Card(
                                  margin: const EdgeInsets.only(bottom: 8),
                                  child: ListTile(
                                    title: Text(ev.title),
                                    subtitle: Text(ev.startsAtDisplay),
                                    onTap: () => context.go('/planner'),
                                  ),
                                ),
                              ),
                            const SizedBox(height: 16),
                            Text(
                              l10n.quickGroups,
                              style: Theme.of(context)
                                  .textTheme
                                  .titleMedium
                                  ?.copyWith(fontWeight: FontWeight.w700),
                            ),
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: _groups
                                  .take(6)
                                  .map(
                                    (AcademicGroup g) => ActionChip(
                                      label: Text(g.name),
                                      onPressed: () {
                                        if (g.conversationId != null) {
                                          context.push(
                                            '/chats/${g.conversationId}?title=${Uri.encodeQueryComponent(g.name)}&readOnly=${g.isReadOnly}',
                                          );
                                        } else {
                                          context.go('/groups');
                                        }
                                      },
                                    ),
                                  )
                                  .toList(),
                            ),
                          ],
                        ),
                      ),
          ),
        ],
      ),
    );
  }
}

class _MetricTile extends StatelessWidget {
  const _MetricTile({
    required this.label,
    required this.value,
    required this.onTap,
  });

  final String label;
  final String value;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(label, style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(height: 6),
              Text(
                value,
                style: Theme.of(context)
                    .textTheme
                    .headlineSmall
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
