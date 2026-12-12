import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/core/notifications/fcm_notification_service.dart';
import 'package:unichat_mobile/core/time/countdown_utils.dart';
import 'package:unichat_mobile/core/widgets/common_widgets.dart';
import 'package:unichat_mobile/features/notifications/data/notification_repository.dart';
import 'package:unichat_mobile/features/notifications/domain/notification_models.dart';

class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() =>
      _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  List<AppNotificationItem> _items = const <AppNotificationItem>[];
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
      final ApiEnvelope<List<AppNotificationItem>> res = await ref
          .read(notificationRepositoryProvider)
          .fetchNotifications(perPage: 40);
      if (!mounted) return;
      setState(() {
        _items = res.data;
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

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.notifications),
        actions: <Widget>[
          TextButton(
            onPressed: () async {
              await ref.read(notificationRepositoryProvider).markAllRead();
              await _load();
            },
            child: Text(l10n.markAllRead),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? UniChatErrorView(message: _error!, onRetry: _load)
              : _items.isEmpty
                  ? const UniChatEmptyView(
                      icon: Icons.notifications_none,
                      title: 'No notifications yet',
                    )
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView.separated(
                        itemCount: _items.length,
                        separatorBuilder: (BuildContext _, int __) =>
                            const Divider(height: 1),
                        itemBuilder: (BuildContext context, int i) {
                          final AppNotificationItem item = _items[i];
                          return ListTile(
                            tileColor: item.isRead
                                ? null
                                : Theme.of(context)
                                    .colorScheme
                                    .primaryContainer
                                    .withValues(alpha: 0.25),
                            title: Text(
                              item.title,
                              style: TextStyle(
                                fontWeight: item.isRead
                                    ? FontWeight.w500
                                    : FontWeight.w700,
                              ),
                            ),
                            subtitle: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                Text(item.body),
                                const SizedBox(height: 2),
                                Text(
                                  CountdownUtils.formatDhakaTimestamp(
                                    item.createdAt,
                                  ),
                                  style: const TextStyle(fontSize: 11),
                                ),
                              ],
                            ),
                            onTap: () async {
                              if (!item.isRead) {
                                await ref
                                    .read(notificationRepositoryProvider)
                                    .markRead(item.id);
                              }
                              final String route =
                                  FcmNotificationService.resolveDeepLinkFromPayload(
                                <String, dynamic>{
                                  ...item.data,
                                  'notification_type': item.notificationType,
                                },
                              );
                              if (context.mounted && route != '/notifications') {
                                context.push(route);
                              } else {
                                await _load();
                              }
                            },
                          );
                        },
                      ),
                    ),
    );
  }
}
