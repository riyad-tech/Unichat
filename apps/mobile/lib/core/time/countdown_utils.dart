import 'dart:async';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';

enum CountdownStatus {
  upcoming,
  dueSoon,
  urgent,
  overdue,
  completed,
  cancelled,
}

class LocalCountdownState {
  const LocalCountdownState({
    required this.status,
    required this.remainingSeconds,
    required this.formattedDuration,
  });

  final CountdownStatus status;
  final int? remainingSeconds;
  final String formattedDuration;

  String get statusKey => switch (status) {
        CountdownStatus.upcoming => 'upcoming',
        CountdownStatus.dueSoon => 'due_soon',
        CountdownStatus.urgent => 'urgent',
        CountdownStatus.overdue => 'overdue',
        CountdownStatus.completed => 'completed',
        CountdownStatus.cancelled => 'cancelled',
      };
}

abstract final class CountdownUtils {
  /// Converts UTC DateTime to Asia/Dhaka (UTC+6) display format without heavy tzdata bundles.
  static DateTime toDhakaTime(DateTime utcDateTime) =>
      utcDateTime.toUtc().add(const Duration(hours: 6));

  static String formatDhakaTimestamp(DateTime? utcDateTime) {
    if (utcDateTime == null) return '—';
    final DateTime dhaka = toDhakaTime(utcDateTime);
    return '${DateFormat('dd MMM yyyy, hh:mm a').format(dhaka)} BST';
  }

  static LocalCountdownState compute({
    required DateTime? deadlineUtc,
    required String noticeStatus,
    required bool isCompleted,
    DateTime? nowUtcOverride,
  }) {
    if (noticeStatus == 'cancelled') {
      return const LocalCountdownState(
        status: CountdownStatus.cancelled,
        remainingSeconds: null,
        formattedDuration: 'Cancelled',
      );
    }
    if (isCompleted) {
      return const LocalCountdownState(
        status: CountdownStatus.completed,
        remainingSeconds: null,
        formattedDuration: 'Completed',
      );
    }
    if (deadlineUtc == null) {
      return const LocalCountdownState(
        status: CountdownStatus.upcoming,
        remainingSeconds: null,
        formattedDuration: 'No deadline',
      );
    }

    final DateTime now = (nowUtcOverride ?? DateTime.now()).toUtc();
    final int remaining = deadlineUtc.toUtc().difference(now).inSeconds;
    if (remaining <= 0) {
      return LocalCountdownState(
        status: CountdownStatus.overdue,
        remainingSeconds: remaining,
        formattedDuration: 'Overdue',
      );
    }

    final int days = remaining ~/ 86400;
    final int hours = (remaining % 86400) ~/ 3600;
    final int minutes = (remaining % 3600) ~/ 60;
    final int seconds = remaining % 60;

    final CountdownStatus status;
    if (remaining <= 3 * 3600) {
      status = CountdownStatus.urgent;
    } else if (remaining <= 24 * 3600) {
      status = CountdownStatus.dueSoon;
    } else {
      status = CountdownStatus.upcoming;
    }

    final String label = days > 0
        ? '${days}d ${hours}h ${minutes}m'
        : '${hours}h ${minutes}m ${seconds}s';

    return LocalCountdownState(
      status: status,
      remainingSeconds: remaining,
      formattedDuration: label,
    );
  }
}

/// Live client-side 1-second countdown badge — performs ZERO backend polling.
class CountdownChip extends StatefulWidget {
  const CountdownChip({
    super.key,
    required this.deadlineUtc,
    this.noticeStatus = 'published',
    this.isCompleted = false,
  });

  final DateTime? deadlineUtc;
  final String noticeStatus;
  final bool isCompleted;

  @override
  State<CountdownChip> createState() => _CountdownChipState();
}

class _CountdownChipState extends State<CountdownChip> {
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _maybeStartTimer();
  }

  @override
  void didUpdateWidget(CountdownChip oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.deadlineUtc != widget.deadlineUtc ||
        oldWidget.isCompleted != widget.isCompleted ||
        oldWidget.noticeStatus != widget.noticeStatus) {
      _timer?.cancel();
      _maybeStartTimer();
    }
  }

  void _maybeStartTimer() {
    if (widget.deadlineUtc != null &&
        !widget.isCompleted &&
        widget.noticeStatus != 'cancelled') {
      _timer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (mounted) setState(() {});
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final LocalCountdownState state = CountdownUtils.compute(
      deadlineUtc: widget.deadlineUtc,
      noticeStatus: widget.noticeStatus,
      isCompleted: widget.isCompleted,
    );

    final (Color bg, Color fg) = switch (state.status) {
      CountdownStatus.upcoming => (Colors.blue.shade50, Colors.blue.shade800),
      CountdownStatus.dueSoon => (Colors.amber.shade50, Colors.amber.shade900),
      CountdownStatus.urgent => (Colors.red.shade50, Colors.red.shade800),
      CountdownStatus.overdue => (Colors.red.shade100, Colors.red.shade900),
      CountdownStatus.completed => (Colors.green.shade50, Colors.green.shade800),
      CountdownStatus.cancelled => (Colors.grey.shade200, Colors.grey.shade800),
    };

    final String statusText = l10n.countdownLabel(state.statusKey);
    final bool showTimer = widget.deadlineUtc != null &&
        state.status != CountdownStatus.completed &&
        state.status != CountdownStatus.cancelled &&
        state.status != CountdownStatus.overdue;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        showTimer ? '$statusText · ${state.formattedDuration}' : statusText,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          color: fg,
          fontFeatures: const <FontFeature>[FontFeature.tabularFigures()],
        ),
      ),
    );
  }
}
