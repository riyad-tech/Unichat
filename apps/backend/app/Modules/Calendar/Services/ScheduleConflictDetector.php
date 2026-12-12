<?php

declare(strict_types=1);

namespace App\Modules\Calendar\Services;

use Carbon\Carbon;

/**
 * Detects overlapping academic & personal schedules in O(n log n) time using UTC intervals.
 */
final class ScheduleConflictDetector
{
    private const DEFAULT_DURATION_MINUTES = 60;

    /**
     * @param  list<array<string, mixed>>  $items
     * @return array{
     *     conflicts: list<array{event_a_id: string, event_b_id: string, event_a_title: string, event_b_title: string, overlap_starts_utc: string, overlap_ends_utc: string}>,
     *     conflicting_ids_by_event: array<string, list<string>>
     * }
     */
    public function detect(array $items): array
    {
        $intervals = [];

        foreach ($items as $item) {
            if (($item['is_all_day'] ?? false) === true || ($item['is_completed'] ?? false) === true) {
                continue;
            }

            $startIso = $item['starts_at_utc'] ?? null;
            if (! is_string($startIso) || $startIso === '') {
                continue;
            }

            $start = Carbon::parse($startIso)->utc();
            $endIso = $item['ends_at_utc'] ?? null;
            $end = is_string($endIso) && $endIso !== ''
                ? Carbon::parse($endIso)->utc()
                : $start->copy()->addMinutes(self::DEFAULT_DURATION_MINUTES);

            if ($end->lessThanOrEqualTo($start)) {
                $end = $start->copy()->addMinutes(self::DEFAULT_DURATION_MINUTES);
            }

            $intervals[] = [
                'id' => (string) $item['id'],
                'title' => (string) $item['title'],
                'start' => $start,
                'end' => $end,
            ];
        }

        usort($intervals, static fn (array $a, array $b): int => $a['start']->timestamp <=> $b['start']->timestamp);

        $conflicts = [];
        $map = [];
        $count = count($intervals);

        for ($i = 0; $i < $count; $i++) {
            for ($j = $i + 1; $j < $count; $j++) {
                if ($intervals[$j]['start']->greaterThanOrEqualTo($intervals[$i]['end'])) {
                    break;
                }

                $overlapStart = $intervals[$j]['start'];
                $overlapEnd = $intervals[$i]['end']->lessThan($intervals[$j]['end'])
                    ? $intervals[$i]['end']
                    : $intervals[$j]['end'];

                $idA = $intervals[$i]['id'];
                $idB = $intervals[$j]['id'];

                $conflicts[] = [
                    'event_a_id' => $idA,
                    'event_b_id' => $idB,
                    'event_a_title' => $intervals[$i]['title'],
                    'event_b_title' => $intervals[$j]['title'],
                    'overlap_starts_utc' => $overlapStart->toIso8601ZuluString(),
                    'overlap_ends_utc' => $overlapEnd->toIso8601ZuluString(),
                ];

                $map[$idA] = array_values(array_unique([...($map[$idA] ?? []), $idB]));
                $map[$idB] = array_values(array_unique([...($map[$idB] ?? []), $idA]));
            }
        }

        return [
            'conflicts' => $conflicts,
            'conflicting_ids_by_event' => $map,
        ];
    }
}
