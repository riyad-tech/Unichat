class ChatParticipant {
  const ChatParticipant({
    required this.membershipId,
    this.name,
  });

  final String membershipId;
  final String? name;

  factory ChatParticipant.fromJson(Map<String, dynamic> json) {
    return ChatParticipant(
      membershipId: json['membership_id'] as String? ?? '',
      name: json['name'] as String?,
    );
  }
}

class ConversationItem {
  const ConversationItem({
    required this.conversationId,
    required this.type,
    required this.unreadCount,
    required this.isPinned,
    required this.isReadOnly,
    required this.participants,
    this.groupName,
    this.groupType,
    this.lastMessageBody,
    this.lastMessageAt,
  });

  final String conversationId;
  final String type;
  final int unreadCount;
  final bool isPinned;
  final bool isReadOnly;
  final List<ChatParticipant> participants;
  final String? groupName;
  final String? groupType;
  final String? lastMessageBody;
  final DateTime? lastMessageAt;

  String displayTitle(String? myMembershipId) {
    if (type == 'group' && groupName != null && groupName!.isNotEmpty) {
      return groupName!;
    }
    for (final ChatParticipant p in participants) {
      if (p.membershipId != myMembershipId && p.name != null) {
        return p.name!;
      }
    }
    return 'Direct Chat';
  }

  factory ConversationItem.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic>? group = json['group'] as Map<String, dynamic>?;
    final Map<String, dynamic>? lastMsg =
        json['last_message'] as Map<String, dynamic>?;
    final List<dynamic> rawParticipants =
        (json['participants'] as List<dynamic>?) ?? const <dynamic>[];
    final String? rawLastAt = json['last_message_at'] as String?;

    return ConversationItem(
      conversationId: json['conversation_id'] as String? ?? '',
      type: json['type'] as String? ?? 'direct',
      unreadCount: (json['unread_count'] as num?)?.toInt() ?? 0,
      isPinned: json['is_pinned'] as bool? ?? false,
      isReadOnly: group?['is_read_only'] as bool? ?? false,
      groupName: group?['name'] as String?,
      groupType: group?['type'] as String?,
      lastMessageBody: lastMsg?['body'] as String? ??
          (lastMsg?['message_type'] as String?),
      lastMessageAt:
          rawLastAt != null ? DateTime.tryParse(rawLastAt)?.toUtc() : null,
      participants: rawParticipants
          .whereType<Map<String, dynamic>>()
          .map(ChatParticipant.fromJson)
          .toList(),
    );
  }
}

class ChatAttachment {
  const ChatAttachment({
    required this.id,
    required this.fileObjectId,
    required this.originalName,
    this.mimeType,
  });

  final String id;
  final String fileObjectId;
  final String originalName;
  final String? mimeType;

  factory ChatAttachment.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic>? fileObj =
        json['file_object'] as Map<String, dynamic>?;
    return ChatAttachment(
      id: json['id'] as String? ?? '',
      fileObjectId: json['file_object_id'] as String? ?? '',
      originalName: fileObj?['original_name'] as String? ?? 'Attachment',
      mimeType: fileObj?['mime_type'] as String?,
    );
  }
}

class ChatReaction {
  const ChatReaction({
    required this.emoji,
    required this.membershipId,
  });

  final String emoji;
  final String membershipId;

  factory ChatReaction.fromJson(Map<String, dynamic> json) {
    return ChatReaction(
      emoji: json['emoji'] as String? ?? '',
      membershipId: json['membership_id'] as String? ?? '',
    );
  }
}

class ChatMessage {
  const ChatMessage({
    required this.id,
    required this.conversationId,
    required this.senderMembershipId,
    required this.messageType,
    required this.createdAt,
    required this.readReceiptsCount,
    this.senderName,
    this.body,
    this.replyToBody,
    this.isEdited = false,
    this.attachments = const <ChatAttachment>[],
    this.reactions = const <ChatReaction>[],
  });

  final String id;
  final String conversationId;
  final String senderMembershipId;
  final String messageType;
  final DateTime createdAt;
  final int readReceiptsCount;
  final String? senderName;
  final String? body;
  final String? replyToBody;
  final bool isEdited;
  final List<ChatAttachment> attachments;
  final List<ChatReaction> reactions;

  factory ChatMessage.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic>? sender =
        json['sender'] as Map<String, dynamic>?;
    final Map<String, dynamic>? senderUser =
        sender?['user'] as Map<String, dynamic>?;
    final Map<String, dynamic>? reply =
        json['reply_to'] as Map<String, dynamic>?;
    final List<dynamic> rawAtts =
        (json['attachments'] as List<dynamic>?) ?? const <dynamic>[];
    final List<dynamic> rawReacts =
        (json['reactions'] as List<dynamic>?) ?? const <dynamic>[];
    final String? createdRaw = json['created_at'] as String?;

    return ChatMessage(
      id: json['id'] as String? ?? '',
      conversationId: json['conversation_id'] as String? ?? '',
      senderMembershipId: json['sender_membership_id'] as String? ?? '',
      messageType: json['message_type'] as String? ?? 'text',
      senderName: senderUser?['name'] as String?,
      body: json['body'] as String?,
      replyToBody: reply?['body'] as String?,
      isEdited: json['edited_at'] != null,
      readReceiptsCount: (json['read_receipts_count'] as num?)?.toInt() ?? 0,
      createdAt: createdRaw != null
          ? DateTime.tryParse(createdRaw)?.toUtc() ?? DateTime.now().toUtc()
          : DateTime.now().toUtc(),
      attachments: rawAtts
          .whereType<Map<String, dynamic>>()
          .map(ChatAttachment.fromJson)
          .toList(),
      reactions: rawReacts
          .whereType<Map<String, dynamic>>()
          .map(ChatReaction.fromJson)
          .toList(),
    );
  }
}
