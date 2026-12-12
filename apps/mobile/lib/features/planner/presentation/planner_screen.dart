import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/core/network/api_envelope.dart';
import 'package:unichat_mobile/core/time/countdown_utils.dart';
import 'package:unichat_mobile/core/widgets/common_widgets.dart';
import 'package:unichat_mobile/features/planner/data/planner_repository.dart';
import 'package:unichat_mobile/features/planner/domain/planner_models.dart';

class PlannerScreen extends ConsumerStatefulWidget {
  const PlannerScreen({super.key});

  @override
  ConsumerState<PlannerScreen> createState() => _PlannerScreenState();
}

class _PlannerScreenState extends ConsumerState<PlannerScreen> {
  String _view = 'agenda';
  PlannerViewData? _data;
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
      final PlannerViewData data =
          await ref.read(plannerRepositoryProvider).fetchView(view: _view);
      if (!mounted) return;
      setState(() {
        _data = data;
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

  Future<void> _showAddReminderSheet() async {
    final TextEditingController titleCtrl = TextEditingController();
    DateTime pickedDateTime = DateTime.now().add(const Duration(hours: 2));

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (BuildContext ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          20,
          20,
          MediaQuery.of(ctx).viewInsets.bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(
              AppLocalizations.of(context).addPersonalReminder,
              style: Theme.of(ctx).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            TextField(
              controller: titleCtrl,
              decoration: const InputDecoration(labelText: 'Reminder Title'),
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () async {
                if (titleCtrl.text.trim().isEmpty) return;
                await ref.read(plannerRepositoryProvider).createPersonalReminder(
                      title: titleCtrl.text.trim(),
                      startsAtUtc: pickedDateTime.toUtc(),
                    );
                if (ctx.mounted) Navigator.pop(ctx);
                await _load();
              },
              child: Text(AppLocalizations.of(context).save),
            ),
          ],
        ),
      ),
    );
    titleCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.planner)),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _showAddReminderSheet,
        icon: const Icon(Icons.add),
        label: Text(l10n.addPersonalReminder),
      ),
      body: Column(
        children: <Widget>[
          const OfflineBanner(),
          Padding(
            padding: const EdgeInsets.all(12),
            child: SegmentedButton<String>(
              segments: const <ButtonSegment<String>>[
                ButtonSegment<String>(value: 'daily', label: Text('Daily')),
                ButtonSegment<String>(value: 'weekly', label: Text('Weekly')),
                ButtonSegment<String>(value: 'monthly', label: Text('Monthly')),
                ButtonSegment<String>(value: 'agenda', label: Text('Agenda')),
              ],
              selected: <String>{_view},
              onSelectionChanged: (Set<String> s) {
                setState(() => _view = s.first);
                _load();
              },
            ),
          ),
          if ((_data?.conflictCount ?? 0) > 0)
            Container(
              width: double.infinity,
              margin: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: Colors.amber.shade100,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                '${_data!.conflictCount} schedule conflict(s) detected.',
                style: TextStyle(
                  color: Colors.amber.shade900,
                  fontWeight: FontWeight.w600,
                  fontSize: 12,
                ),
              ),
            ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? UniChatErrorView(message: _error!, onRetry: _load)
                    : (_data?.events ?? const <PlannerEventItem>[]).isEmpty
                        ? const UniChatEmptyView(
                            icon: Icons.calendar_today_outlined,
                            title: 'No events scheduled in this window',
                          )
                        : RefreshIndicator(
                            onRefresh: _load,
                            child: ListView.separated(
                              padding: const EdgeInsets.fromLTRB(14, 8, 14, 80),
                              itemCount: _data!.events.length,
                              separatorBuilder: (BuildContext _, int __) =>
                                  const SizedBox(height: 8),
                              itemBuilder: (BuildContext context, int i) {
                                final PlannerEventItem ev = _data!.events[i];
                                return Card(
                                  child: ListTile(
                                    leading: Checkbox(
                                      value: ev.isCompleted,
                                      onChanged: (_) async {
                                        await ref
                                            .read(plannerRepositoryProvider)
                                            .toggleEventComplete(ev);
                                        await _load();
                                      },
                                    ),
                                    title: Text(
                                      ev.title,
                                      style: TextStyle(
                                        fontWeight: FontWeight.w600,
                                        decoration: ev.isCompleted
                                            ? TextDecoration.lineThrough
                                            : null,
                                      ),
                                    ),
                                    subtitle: Text(
                                      '${ev.eventType.replaceAll('_', ' ')} · ${ev.startsAtDisplay}',
                                    ),
                                    trailing: CountdownChip(
                                      deadlineUtc: ev.endsAtUtc ?? ev.startsAtUtc,
                                      isCompleted: ev.isCompleted,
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
