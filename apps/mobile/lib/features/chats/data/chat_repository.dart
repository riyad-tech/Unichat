import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/network/api_client.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/features/chats/domain/chat_models.dart';

class PaginatedMessages {
  const PaginatedMessages({
    required this.messages,
    required this.nextCursor,
  });

  final List<ChatMessage> messages;
  final String? nextCursor;
}

class ChatRepository {
  const ChatRepository(this._api);

  final ApiClient _api;

  Future<ApiEnvelope<List<ConversationItem>>> fetchConversations({
    int page = 1,
    int perPage = 25,
  }) {
    return _api.get<List<ConversationItem>>(
      '/conversations',
      queryParameters: <String, dynamic>{
        'page': page,
        'per_page': perPage,
      },
      parser: (Object? json) => ((json as List<dynamic>?) ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(ConversationItem.fromJson)
          .toList(),
    );
  }

  Future<PaginatedMessages> fetchMessages(
    String conversationId, {
    String? cursor,
    int perPage = 40,
  }) async {
    final ApiEnvelope<List<ChatMessage>> res =
        await _api.get<List<ChatMessage>>(
      '/conversations/$conversationId/messages',
      queryParameters: <String, dynamic>{
        'per_page': perPage,
        if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
      },
      parser: (Object? json) => ((json as List<dynamic>?) ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .map(ChatMessage.fromJson)
          .toList(),
    );

    return PaginatedMessages(
      messages: res.data.reversed.toList(),
      nextCursor: res.cursorPagination?.nextCursor,
    );
  }

  Future<ChatMessage> sendMessage({
    required String conversationId,
    required String idempotencyKey,
    String? body,
    String? replyToMessageId,
    List<String> attachmentPaths = const <String>[],
  }) async {
    final Object payload;
    if (attachmentPaths.isNotEmpty) {
      final List<MultipartFile> files = <MultipartFile>[];
      for (final String path in attachmentPaths) {
        files.add(await MultipartFile.fromFile(path));
      }
      payload = FormData.fromMap(<String, dynamic>{
        if (body != null && body.trim().isNotEmpty) 'body': body.trim(),
        if (replyToMessageId != null) 'reply_to_message_id': replyToMessageId,
        'attachments[]': files,
      });
    } else {
      payload = <String, dynamic>{
        'body': body?.trim(),
        'message_type': 'text',
        if (replyToMessageId != null) 'reply_to_message_id': replyToMessageId,
      };
    }

    final ApiEnvelope<ChatMessage> res = await _api.post<ChatMessage>(
      '/conversations/$conversationId/messages',
      data: payload,
      idempotencyKey: idempotencyKey,
      parser: (Object? json) => ChatMessage.fromJson(
        (json as Map<String, dynamic>?) ?? const <String, dynamic>{},
      ),
    );
    return res.data;
  }

  Future<void> toggleReaction({
    required String conversationId,
    required String messageId,
    required String emoji,
  }) async {
    await _api.post<void>(
      '/conversations/$conversationId/messages/$messageId/reactions',
      data: <String, dynamic>{'emoji': emoji},
      parser: (_) {},
    );
  }

  Future<void> markRead({
    required String conversationId,
    required String messageId,
  }) async {
    await _api.post<void>(
      '/conversations/$conversationId/read',
      data: <String, dynamic>{'message_id': messageId},
      parser: (_) {},
    );
  }

  Future<void> sendTyping({
    required String conversationId,
    required bool isTyping,
  }) async {
    await _api.post<void>(
      '/conversations/$conversationId/typing',
      data: <String, dynamic>{'is_typing': isTyping},
      parser: (_) {},
    );
  }
}

final Provider<ChatRepository> chatRepositoryProvider =
    Provider<ChatRepository>((Ref ref) {
  return ChatRepository(ref.watch(apiClientProvider));
});
