import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/core/time/countdown_utils.dart';
import 'package:unichat_mobile/core/widgets/common_widgets.dart';
import 'package:unichat_mobile/features/notices/data/notice_repository.dart';
import 'package:unichat_mobile/features/notices/domain/notice_models.dart';

class NoticesScreen extends ConsumerStatefulWidget {
  const NoticesScreen({super.key, this.highlightNoticeId});

  final String? highlightNoticeId;

  @override
  ConsumerState<NoticesScreen> createState() => _NoticesScreenState();
}

class _NoticesScreenState extends ConsumerState<NoticesScreen> {
  static const List<String> _filters = <String>[
    'all',
    'unread',
    'upcoming',
    'overdue',
    'quiz',
    'assignment',
    'presentation',
    'class_test',
    'exam',
    'lab_task',
    'general',
    'completed',
    'saved',
  ];

  String _activeFilter = 'all';
  final TextEditingController _searchCtrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();

  List<NoticeCenterItem> _items = const <NoticeCenterItem>[];
  int _page = 1;
  bool _hasMore = false;
  bool _loading = true;
  bool _loadingMore = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load(reset: true);
    _scrollCtrl.addListener(_onScroll);
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (_scrollCtrl.position.pixels >=
            _scrollCtrl.position.maxScrollExtent - 160 &&
        _hasMore &&
        !_loadingMore) {
      _load(reset: false);
    }
  }

  Future<void> _load({required bool reset}) async {
    if (reset) {
      setState(() {
        _loading = true;
        _error = null;
        _page = 1;
      });
    } else {
      setState(() => _loadingMore = true);
    }
    try {
      final ApiEnvelope<List<NoticeCenterItem>> res =
          await ref.read(noticeRepositoryProvider).fetchNoticeCenter(
                filter: _activeFilter,
                search: _searchCtrl.text,
                page: reset ? 1 : _page + 1,
                perPage: 25,
              );
      if (!mounted) return;
      setState(() {
        _items = reset ? res.data : <NoticeCenterItem>[..._items, ...res.data];
        _page = res.offsetPagination?.currentPage ?? 1;
        _hasMore = res.offsetPagination?.hasMore ?? false;
        _loading = false;
        _loadingMore = false;
      });
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _error = e.message;
          _loading = false;
          _loadingMore = false;
        });
      }
    }
  }

  Future<void> _mutate(Future<void> Function() action) async {
    try {
      await action();
      await _load(reset: true);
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

    return Scaffold(
      appBar: AppBar(title: Text(l10n.notices)),
      body: Column(
        children: <Widget>[
          const OfflineBanner(),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 6),
            child: TextField(
              controller: _searchCtrl,
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _load(reset: true),
              decoration: InputDecoration(
                hintText: l10n.search,
                prefixIcon: const Icon(Icons.search),
                isDense: true,
              ),
            ),
          ),
          SizedBox(
            height: 44,
            child: ListView.separated(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              scrollDirection: Axis.horizontal,
              itemCount: _filters.length,
              separatorBuilder: (BuildContext _, int __) =>
                  const SizedBox(width: 8),
              itemBuilder: (BuildContext context, int i) {
                final String f = _filters[i];
                final bool selected = f == _activeFilter;
                return ChoiceChip(
                  label: Text(f.replaceAll('_', ' ')),
                  selected: selected,
                  onSelected: (_) {
                    setState(() => _activeFilter = f);
                    _load(reset: true);
                  },
                );
              },
            ),
          ),
          const SizedBox(height: 6),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? UniChatErrorView(
                        message: _error!,
                        onRetry: () => _load(reset: true),
                      )
                    : _items.isEmpty
                        ? const UniChatEmptyView(
                            icon: Icons.campaign_outlined,
                            title: 'No academic notices found',
                          )
                        : RefreshIndicator(
                            onRefresh: () => _load(reset: true),
                            child: ListView.separated(
                              controller: _scrollCtrl,
                              padding: const EdgeInsets.all(14),
                              itemCount: _items.length + (_loadingMore ? 1 : 0),
                              separatorBuilder: (BuildContext _, int __) =>
                                  const SizedBox(height: 10),
                              itemBuilder: (BuildContext context, int i) {
                                if (i >= _items.length) {
                                  return const Padding(
                                    padding: EdgeInsets.all(16),
                                    child: Center(
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    ),
                                  );
                                }
                                final NoticeCenterItem n = _items[i];
                                final NoticeRepository repo =
                                    ref.read(noticeRepositoryProvider);
                                return Card(
                                  child: Padding(
                                    padding: const EdgeInsets.all(14),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: <Widget>[
                                        Row(
                                          mainAxisAlignment:
                                              MainAxisAlignment.spaceBetween,
                                          children: <Widget>[
                                            Expanded(
                                              child: Text(
                                                '${n.courseCode ?? n.noticeType.replaceAll('_', ' ')}${n.sourceGroups.isNotEmpty ? ' · ${n.sourceGroups.join(', ')}' : ''}',
                                                style: Theme.of(context)
                                                    .textTheme
                                                    .labelSmall,
                                                overflow: TextOverflow.ellipsis,
                                              ),
                                            ),
                                            CountdownChip(
                                              deadlineUtc: n.deadlineAt,
                                              noticeStatus: n.status,
                                              isCompleted: n.isCompleted,
                                            ),
                                          ],
                                        ),
                                        const SizedBox(height: 6),
                                        Text(
                                          n.title,
                                          style: Theme.of(context)
                                              .textTheme
                                              .titleSmall
                                              ?.copyWith(
                                                fontWeight: n.isRead
                                                    ? FontWeight.w500
                                                    : FontWeight.w700,
                                              ),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          n.body,
                                          maxLines: 3,
                                          overflow: TextOverflow.ellipsis,
                                          style: Theme.of(context)
                                              .textTheme
                                              .bodySmall,
                                        ),
                                        if (n.deadlineAt != null) ...<Widget>[
                                          const SizedBox(height: 6),
                                          Text(
                                            'Deadline: ${CountdownUtils.formatDhakaTimestamp(n.deadlineAt)}',
                                            style: Theme.of(context)
                                                .textTheme
                                                .labelSmall,
                                          ),
                                        ],
                                        const SizedBox(height: 10),
                                        Wrap(
                                          spacing: 6,
                                          children: <Widget>[
                                            if (!n.isRead)
                                              ActionChip(
                                                label: const Text('Mark Read'),
                                                onPressed: () => _mutate(
                                                  () => repo.markRead(n.id),
                                                ),
                                              ),
                                            ActionChip(
                                              label: Text(
                                                n.isCompleted
                                                    ? 'Completed'
                                                    : 'Complete',
                                              ),
                                              onPressed: () => _mutate(
                                                () => repo.toggleComplete(n.id),
                                              ),
                                            ),
                                            ActionChip(
                                              label: Text(
                                                n.isSaved ? 'Saved' : 'Save',
                                              ),
                                              onPressed: () => _mutate(
                                                () => repo.toggleSave(n.id),
                                              ),
                                            ),
                                            if (n.requiresAcknowledgement &&
                                                !n.isAcknowledged)
                                              ActionChip(
                                                label:
                                                    const Text('Acknowledge'),
                                                onPressed: () => _mutate(
                                                  () => repo.acknowledge(n.id),
                                                ),
                                              ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                );
                              },
                            ),
                          ),
          ),
        ],
      ),
    );
  }
}
