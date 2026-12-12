import 'dart:async';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/core/realtime/reverb_websocket_service.dart';
import 'package:unichat_mobile/core/time/countdown_utils.dart';
import 'package:unichat_mobile/core/widgets/common_widgets.dart';
import 'package:unichat_mobile/features/auth/presentation/auth_controller.dart';
import 'package:unichat_mobile/features/chats/data/chat_repository.dart';
import 'package:unichat_mobile/features/chats/domain/chat_models.dart';

class ChatDetailScreen extends ConsumerStatefulWidget {
  const ChatDetailScreen({
    super.key,
    required this.conversationId,
    this.title,
    this.isReadOnly = false,
  });

  final String conversationId;
  final String? title;
  final bool isReadOnly;

  @override
  ConsumerState<ChatDetailScreen> createState() => _ChatDetailScreenState();
}

class _ChatDetailScreenState extends ConsumerState<ChatDetailScreen> {
  final TextEditingController _composerCtrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();

  List<ChatMessage> _messages = const <ChatMessage>[];
  String? _nextCursor;
  bool _loading = true;
  bool _loadingOlder = false;
  bool _sending = false;
  String? _error;
  String? _typingText;
  ChatMessage? _replyingTo;
  final List<String> _pendingFiles = <String>[];
  DateTime _lastTypingPing = DateTime.fromMillisecondsSinceEpoch(0);
  StreamSubscription<RealtimeEvent>? _realtimeSub;
  Timer? _typingClearTimer;

  static const List<String> _quickEmojis = <String>['👍', '❤️', '🔥', '🎉', '✅'];

  @override
  void initState() {
    super.initState();
    _loadInitial();
    _subscribeRealtime();
  }

  @override
  void dispose() {
    _realtimeSub?.cancel();
    _typingClearTimer?.cancel();
    final String? univId =
        ref.read(authControllerProvider).activeUniversityId;
    if (univId != null && univId.isNotEmpty) {
      ref.read(reverbServiceProvider).unsubscribe(
            'university.$univId.conversation.${widget.conversationId}',
          );
    }
    _composerCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  Future<void> _subscribeRealtime() async {
    final String? univId =
        ref.read(authControllerProvider).activeUniversityId;
    if (univId == null || univId.isEmpty) return;
    final String channelKey =
        'university.$univId.conversation.${widget.conversationId}';
    final ReverbWebSocketService reverb = ref.read(reverbServiceProvider);
    await reverb.subscribePrivate(channelKey);

    _realtimeSub = reverb.events.listen((RealtimeEvent evt) {
      if (evt.channel != 'private-$channelKey') {
        return;
      }
      if (evt.event == 'message.sent' || evt.event == '.message.sent') {
        final Map<String, dynamic> raw = evt.data['message'] is Map<String, dynamic>
            ? evt.data['message'] as Map<String, dynamic>
            : evt.data;
        if (raw['id'] != null && mounted) {
          final ChatMessage incoming = ChatMessage.fromJson(raw);
          if (!_messages.any((ChatMessage m) => m.id == incoming.id)) {
            setState(() => _messages = <ChatMessage>[..._messages, incoming]);
            _scrollToBottom();
          }
        }
      } else if (evt.event == 'user.typing' || evt.event == '.user.typing') {
        final String? myId =
            ref.read(authControllerProvider).activeMembership?.id;
        if (evt.data['membership_id'] == myId) return;
        final String name = (evt.data['user_name'] as String?) ?? 'Someone';
        if (mounted) {
          setState(() => _typingText = '$name is typing...');
          _typingClearTimer?.cancel();
          _typingClearTimer = Timer(const Duration(seconds: 4), () {
            if (mounted) setState(() => _typingText = null);
          });
        }
      }
    });
  }

  Future<void> _loadInitial() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final PaginatedMessages page = await ref
          .read(chatRepositoryProvider)
          .fetchMessages(widget.conversationId);
      if (!mounted) return;
      setState(() {
        _messages = page.messages;
        _nextCursor = page.nextCursor;
        _loading = false;
      });
      if (_messages.isNotEmpty) {
        await ref.read(chatRepositoryProvider).markRead(
              conversationId: widget.conversationId,
              messageId: _messages.last.id,
            );
      }
      _scrollToBottom();
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _error = e.message;
          _loading = false;
        });
      }
    }
  }

  Future<void> _loadOlder() async {
    if (_nextCursor == null || _loadingOlder) return;
    setState(() => _loadingOlder = true);
    try {
      final PaginatedMessages older = await ref
          .read(chatRepositoryProvider)
          .fetchMessages(widget.conversationId, cursor: _nextCursor);
      if (!mounted) return;
      setState(() {
        _messages = <ChatMessage>[...older.messages, ..._messages];
        _nextCursor = older.nextCursor;
        _loadingOlder = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loadingOlder = false);
    }
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollCtrl.hasClients) {
        _scrollCtrl.animateTo(
          _scrollCtrl.position.maxScrollExtent,
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOut,
        );
      }
    });
  }

  void _onComposerChanged(String val) {
    if (val.trim().isEmpty) return;
    final DateTime now = DateTime.now();
    if (now.difference(_lastTypingPing).inMilliseconds > 2500) {
      _lastTypingPing = now;
      ref.read(chatRepositoryProvider).sendTyping(
            conversationId: widget.conversationId,
            isTyping: true,
          );
    }
  }

  Future<void> _pickFiles() async {
    final FilePickerResult? result =
        await FilePicker.platform.pickFiles(allowMultiple: true);
    if (result == null) return;
    final List<String> paths = result.paths
        .whereType<String>()
        .take(5 - _pendingFiles.length)
        .toList();
    setState(() => _pendingFiles.addAll(paths));
  }

  Future<void> _send() async {
    final String text = _composerCtrl.text.trim();
    if (text.isEmpty && _pendingFiles.isEmpty) return;

    setState(() => _sending = true);
    try {
      final String idempotencyKey =
          'mob-${DateTime.now().microsecondsSinceEpoch}';
      final ChatMessage created =
          await ref.read(chatRepositoryProvider).sendMessage(
                conversationId: widget.conversationId,
                idempotencyKey: idempotencyKey,
                body: text.isNotEmpty ? text : null,
                replyToMessageId: _replyingTo?.id,
                attachmentPaths: List<String>.from(_pendingFiles),
              );
      if (!mounted) return;
      setState(() {
        if (!_messages.any((ChatMessage m) => m.id == created.id)) {
          _messages = <ChatMessage>[..._messages, created];
        }
        _composerCtrl.clear();
        _replyingTo = null;
        _pendingFiles.clear();
      });
      _scrollToBottom();
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  void _showMessageActions(ChatMessage msg) {
    showModalBottomSheet<void>(
      context: context,
      builder: (BuildContext ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: _quickEmojis
                    .map(
                      (String e) => IconButton(
                        onPressed: () async {
                          Navigator.pop(ctx);
                          await ref.read(chatRepositoryProvider).toggleReaction(
                                conversationId: widget.conversationId,
                                messageId: msg.id,
                                emoji: e,
                              );
                          await _loadInitial();
                        },
                        icon: Text(e, style: const TextStyle(fontSize: 22)),
                      ),
                    )
                    .toList(),
              ),
              ListTile(
                leading: const Icon(Icons.reply),
                title: const Text('Reply'),
                onTap: () {
                  Navigator.pop(ctx);
                  setState(() => _replyingTo = msg);
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String? myId =
        ref.watch(authControllerProvider).activeMembership?.id;
    final ColorScheme scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(widget.title ?? l10n.chats, style: const TextStyle(fontSize: 16)),
            if (_typingText != null)
              Text(
                _typingText!,
                style: TextStyle(fontSize: 11, color: scheme.primary),
              ),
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
                    ? UniChatErrorView(
                        message: _error!,
                        onRetry: _loadInitial,
                      )
                    : ListView.builder(
                        controller: _scrollCtrl,
                        padding: const EdgeInsets.all(12),
                        itemCount:
                            _messages.length + (_nextCursor != null ? 1 : 0),
                        itemBuilder: (BuildContext context, int index) {
                          if (_nextCursor != null && index == 0) {
                            return Center(
                              child: TextButton(
                                onPressed: _loadingOlder ? null : _loadOlder,
                                child: Text(l10n.loadOlder),
                              ),
                            );
                          }
                          final ChatMessage msg =
                              _messages[_nextCursor != null ? index - 1 : index];
                          final bool isMine = msg.senderMembershipId == myId;
                          return Align(
                            alignment: isMine
                                ? Alignment.centerRight
                                : Alignment.centerLeft,
                            child: GestureDetector(
                              onLongPress: () => _showMessageActions(msg),
                              child: Container(
                                margin: const EdgeInsets.symmetric(vertical: 4),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 8,
                                ),
                                constraints: BoxConstraints(
                                  maxWidth:
                                      MediaQuery.of(context).size.width * 0.78,
                                ),
                                decoration: BoxDecoration(
                                  color: isMine
                                      ? scheme.primaryContainer
                                      : scheme.surfaceContainerHighest,
                                  borderRadius: BorderRadius.circular(14),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: <Widget>[
                                    if (!isMine && msg.senderName != null)
                                      Text(
                                        msg.senderName!,
                                        style: TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.w700,
                                          color: scheme.primary,
                                        ),
                                      ),
                                    if (msg.replyToBody != null)
                                      Container(
                                        margin: const EdgeInsets.only(
                                          top: 2,
                                          bottom: 4,
                                        ),
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 8,
                                          vertical: 4,
                                        ),
                                        decoration: BoxDecoration(
                                          border: Border(
                                            left: BorderSide(
                                              color: scheme.primary,
                                              width: 2,
                                            ),
                                          ),
                                          color: Colors.black12,
                                        ),
                                        child: Text(
                                          msg.replyToBody!,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(fontSize: 11),
                                        ),
                                      ),
                                    if (msg.body != null) Text(msg.body!),
                                    if (msg.attachments.isNotEmpty)
                                      Padding(
                                        padding: const EdgeInsets.only(top: 6),
                                        child: Wrap(
                                          spacing: 6,
                                          children: msg.attachments
                                              .map(
                                                (ChatAttachment a) => Chip(
                                                  avatar: const Icon(
                                                    Icons.attach_file,
                                                    size: 14,
                                                  ),
                                                  label: Text(
                                                    a.originalName,
                                                    style: const TextStyle(
                                                      fontSize: 11,
                                                    ),
                                                  ),
                                                ),
                                              )
                                              .toList(),
                                        ),
                                      ),
                                    const SizedBox(height: 4),
                                    Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: <Widget>[
                                        Text(
                                          CountdownUtils.formatDhakaTimestamp(
                                            msg.createdAt,
                                          ).split(', ').last,
                                          style: const TextStyle(fontSize: 10),
                                        ),
                                        if (isMine) ...<Widget>[
                                          const SizedBox(width: 4),
                                          Icon(
                                            msg.readReceiptsCount > 0
                                                ? Icons.done_all
                                                : Icons.done,
                                            size: 14,
                                            color: msg.readReceiptsCount > 0
                                                ? scheme.primary
                                                : null,
                                          ),
                                        ],
                                      ],
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          );
                        },
                      ),
          ),
          if (widget.isReadOnly)
            const Padding(
              padding: EdgeInsets.all(12),
              child: Text(
                'Announcement-only group — only teachers and moderators can post.',
                style: TextStyle(fontSize: 12),
              ),
            )
          else
            SafeArea(
              top: false,
              child: Container(
                padding: const EdgeInsets.fromLTRB(8, 6, 8, 8),
                decoration: BoxDecoration(
                  color: scheme.surface,
                  border: Border(top: BorderSide(color: scheme.outlineVariant)),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    if (_replyingTo != null)
                      ListTile(
                        dense: true,
                        title: Text(
                          'Replying to: ${_replyingTo!.body ?? 'Attachment'}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 12),
                        ),
                        trailing: IconButton(
                          icon: const Icon(Icons.close, size: 16),
                          onPressed: () => setState(() => _replyingTo = null),
                        ),
                      ),
                    if (_pendingFiles.isNotEmpty)
                      Align(
                        alignment: Alignment.centerLeft,
                        child: Wrap(
                          spacing: 6,
                          children: _pendingFiles
                              .map(
                                (String p) => InputChip(
                                  label: Text(
                                    p.split('/').last,
                                    style: const TextStyle(fontSize: 11),
                                  ),
                                  onDeleted: () => setState(
                                    () => _pendingFiles.remove(p),
                                  ),
                                ),
                              )
                              .toList(),
                        ),
                      ),
                    Row(
                      children: <Widget>[
                        IconButton(
                          onPressed: _pickFiles,
                          icon: const Icon(Icons.attach_file),
                        ),
                        Expanded(
                          child: TextField(
                            controller: _composerCtrl,
                            onChanged: _onComposerChanged,
                            decoration: InputDecoration(
                              hintText: l10n.writeMessage,
                              isDense: true,
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        IconButton.filled(
                          onPressed: _sending ? null : _send,
                          icon: const Icon(Icons.send_rounded),
                        ),
                      ],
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
