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

class ChatsListScreen extends ConsumerStatefulWidget {
  const ChatsListScreen({super.key});

  @override
  ConsumerState<ChatsListScreen> createState() => _ChatsListScreenState();
}

class _ChatsListScreenState extends ConsumerState<ChatsListScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();

  List<ConversationItem> _items = const <ConversationItem>[];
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
      final ApiEnvelope<List<ConversationItem>> res =
          await ref.read(chatRepositoryProvider).fetchConversations(
                page: reset ? 1 : _page + 1,
                perPage: 25,
              );
      if (!mounted) return;
      setState(() {
        _items = reset ? res.data : <ConversationItem>[..._items, ...res.data];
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

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String? myMembershipId =
        ref.watch(authControllerProvider).activeMembership?.id;
    final String query = _searchCtrl.text.trim().toLowerCase();

    final List<ConversationItem> filtered = _items.where((ConversationItem c) {
      if (query.isEmpty) return true;
      return c.displayTitle(myMembershipId).toLowerCase().contains(query) ||
          (c.lastMessageBody ?? '').toLowerCase().contains(query);
    }).toList();

    return Scaffold(
      appBar: AppBar(title: Text(l10n.chats)),
      body: Column(
        children: <Widget>[
          const OfflineBanner(),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
            child: TextField(
              controller: _searchCtrl,
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(
                hintText: l10n.search,
                prefixIcon: const Icon(Icons.search),
                isDense: true,
              ),
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? UniChatErrorView(
                        message: _error!,
                        onRetry: () => _load(reset: true),
                      )
                    : filtered.isEmpty
                        ? const UniChatEmptyView(
                            icon: Icons.chat_bubble_outline,
                            title: 'No conversations yet',
                          )
                        : RefreshIndicator(
                            onRefresh: () => _load(reset: true),
                            child: ListView.separated(
                              controller: _scrollCtrl,
                              itemCount:
                                  filtered.length + (_loadingMore ? 1 : 0),
                              separatorBuilder: (BuildContext _, int __) =>
                                  const Divider(height: 1),
                              itemBuilder: (BuildContext context, int index) {
                                if (index >= filtered.length) {
                                  return const Padding(
                                    padding: EdgeInsets.all(16),
                                    child: Center(
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    ),
                                  );
                                }
                                final ConversationItem item = filtered[index];
                                final String title =
                                    item.displayTitle(myMembershipId);
                                return ListTile(
                                  leading: CircleAvatar(
                                    child: Text(
                                      title.isNotEmpty
                                          ? title.substring(0, 1).toUpperCase()
                                          : 'C',
                                    ),
                                  ),
                                  title: Text(
                                    title,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                  subtitle: Text(
                                    item.lastMessageBody ?? 'No messages yet',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  trailing: Column(
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    crossAxisAlignment: CrossAxisAlignment.end,
                                    children: <Widget>[
                                      if (item.lastMessageAt != null)
                                        Text(
                                          CountdownUtils.formatDhakaTimestamp(
                                            item.lastMessageAt,
                                          ).split(', ').last,
                                          style: const TextStyle(fontSize: 11),
                                        ),
                                      if (item.unreadCount > 0)
                                        Container(
                                          margin: const EdgeInsets.only(top: 4),
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 7,
                                            vertical: 2,
                                          ),
                                          decoration: BoxDecoration(
                                            color: Theme.of(context)
                                                .colorScheme
                                                .primary,
                                            borderRadius:
                                                BorderRadius.circular(12),
                                          ),
                                          child: Text(
                                            '${item.unreadCount}',
                                            style: const TextStyle(
                                              color: Colors.white,
                                              fontSize: 11,
                                              fontWeight: FontWeight.w700,
                                            ),
                                          ),
                                        ),
                                    ],
                                  ),
                                  onTap: () => context.push(
                                    '/chats/${item.conversationId}?title=${Uri.encodeQueryComponent(title)}&readOnly=${item.isReadOnly}',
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
