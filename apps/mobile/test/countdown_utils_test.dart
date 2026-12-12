import 'package:flutter_test/flutter_test.dart';
import 'package:unichat_mobile/core/time/countdown_utils.dart';

void main() {
  group('CountdownUtils', () {
    final DateTime fixedNow = DateTime.utc(2026, 12, 12, 10, 0, 0);

    test('computes upcoming, dueSoon, urgent, and overdue states locally', () {
      expect(
        CountdownUtils.compute(
          deadlineUtc: fixedNow.add(const Duration(days: 3)),
          noticeStatus: 'published',
          isCompleted: false,
          nowUtcOverride: fixedNow,
        ).status,
        CountdownStatus.upcoming,
      );

      expect(
        CountdownUtils.compute(
          deadlineUtc: fixedNow.add(const Duration(hours: 10)),
          noticeStatus: 'published',
          isCompleted: false,
          nowUtcOverride: fixedNow,
        ).status,
        CountdownStatus.dueSoon,
      );

      expect(
        CountdownUtils.compute(
          deadlineUtc: fixedNow.add(const Duration(hours: 1, minutes: 30)),
          noticeStatus: 'published',
          isCompleted: false,
          nowUtcOverride: fixedNow,
        ).status,
        CountdownStatus.urgent,
      );

      expect(
        CountdownUtils.compute(
          deadlineUtc: fixedNow.subtract(const Duration(minutes: 10)),
          noticeStatus: 'published',
          isCompleted: false,
          nowUtcOverride: fixedNow,
        ).status,
        CountdownStatus.overdue,
      );
    });

    test('respects completed and cancelled precedence over deadline', () {
      expect(
        CountdownUtils.compute(
          deadlineUtc: fixedNow.subtract(const Duration(hours: 2)),
          noticeStatus: 'published',
          isCompleted: true,
          nowUtcOverride: fixedNow,
        ).status,
        CountdownStatus.completed,
      );

      expect(
        CountdownUtils.compute(
          deadlineUtc: fixedNow.add(const Duration(hours: 2)),
          noticeStatus: 'cancelled',
          isCompleted: false,
          nowUtcOverride: fixedNow,
        ).status,
        CountdownStatus.cancelled,
      );
    });

    test('converts UTC timestamps to Asia/Dhaka (+06:00)', () {
      final DateTime dhaka = CountdownUtils.toDhakaTime(fixedNow);
      expect(dhaka.hour, 16);
      expect(CountdownUtils.formatDhakaTimestamp(fixedNow), contains('BST'));
    });
  });
}
