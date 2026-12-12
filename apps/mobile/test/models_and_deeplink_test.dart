import 'package:flutter_test/flutter_test.dart';
import 'package:unichat_mobile/core/notifications/fcm_notification_service.dart';
import 'package:unichat_mobile/features/chats/domain/chat_models.dart';
import 'package:unichat_mobile/features/notices/domain/notice_models.dart';

void main() {
  group('Push deep link resolution', () {
    test('routes conversation, notice, deadline, and verification payloads', () {
      expect(
        FcmNotificationService.resolveDeepLinkFromPayload(
          const <String, dynamic>{'conversation_id': '01JCONV1'},
        ),
        '/chats/01JCONV1',
      );
      expect(
        FcmNotificationService.resolveDeepLinkFromPayload(
          const <String, dynamic>{'notice_id': '01JNOTICE1'},
        ),
        '/notices?highlight=01JNOTICE1',
      );
      expect(
        FcmNotificationService.resolveDeepLinkFromPayload(
          const <String, dynamic>{'notification_type': 'deadline_approaching'},
        ),
        '/planner',
      );
      expect(
        FcmNotificationService.resolveDeepLinkFromPayload(
          const <String, dynamic>{'notification_type': 'verification_approved'},
        ),
        '/verification',
      );
    });
  });

  group('Model JSON deserialization', () {
    test('deserializes NoticeCenterItem with user_state and source_groups', () {
      final NoticeCenterItem notice = NoticeCenterItem.fromJson(
        const <String, dynamic>{
          'id': '01JNOTICE1',
          'title': 'Quiz 2 on Graphs',
          'body': 'Covers BFS, DFS, Dijkstra',
          'notice_type': 'quiz',
          'priority': 'urgent',
          'status': 'published',
          'requires_acknowledgement': true,
          'course': <String, dynamic>{'code': 'CSE221', 'title': 'Algorithms'},
          'source_groups': <Map<String, dynamic>>[
            <String, dynamic>{'id': 'g1', 'name': 'CSE221-61_A'},
          ],
          'user_state': <String, dynamic>{
            'is_read': true,
            'is_saved': true,
            'is_acknowledged': false,
            'is_completed': false,
          },
        },
      );

      expect(notice.courseCode, 'CSE221');
      expect(notice.sourceGroups, <String>['CSE221-61_A']);
      expect(notice.isRead, isTrue);
      expect(notice.isSaved, isTrue);
    });

    test('resolves direct chat peer name excluding current membership', () {
      final ConversationItem conv = ConversationItem.fromJson(
        const <String, dynamic>{
          'conversation_id': 'c1',
          'type': 'direct',
          'unread_count': 2,
          'is_pinned': false,
          'participants': <Map<String, dynamic>>[
            <String, dynamic>{'membership_id': 'm1', 'name': 'Tanvir'},
            <String, dynamic>{'membership_id': 'm2', 'name': 'Nusrat'},
          ],
        },
      );

      expect(conv.displayTitle('m1'), 'Nusrat');
      expect(conv.unreadCount, 2);
    });
  });
}
