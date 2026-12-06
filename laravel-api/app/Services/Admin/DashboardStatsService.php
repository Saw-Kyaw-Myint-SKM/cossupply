<?php

namespace App\Services\Admin;

use App\Models\Order;
use App\Models\QuotationRequest;
use App\Services\Setting\SettingService;
use Carbon\CarbonImmutable;
use InvalidArgumentException;

/**
 * Builds the admin dashboard activity series.
 *
 * Counts are based on `created_at` and bucketed in the configured master
 * timezone so a request placed shortly after midnight in Yangon is counted on
 * the correct local day. A single-day range returns 24 hourly buckets; longer
 * ranges return one bucket per day.
 */
class DashboardStatsService
{
    /**
     * Keep the dashboard fast enough to load without a long custom range.
     */
    public const MAX_RANGE_DAYS = 366;

    public function __construct(
        private readonly SettingService $settings,
    ) {}

    /**
     * @return array{
     *     range: array{from: string, to: string, timezone: string, granularity: string, bucket_count: int},
     *     totals: array{orders: int, quotation_requests: int, requesting_customers: int},
     *     series: list<array{date: string, hour: int|null, orders: int, quotation_requests: int, requesting_customers: int}>
     * }
     */
    public function build(?string $from, ?string $to): array
    {
        $timezone = $this->resolveTimezone();

        // A partially supplied range should not silently span from "today";
        // treat the supplied date as both ends.
        if ($from === null) {
            $from = $to;
        }

        if ($to === null) {
            $to = $from;
        }

        $today = CarbonImmutable::now($timezone)->startOfDay();
        $startLocal = $from !== null
            ? CarbonImmutable::createFromFormat('!Y-m-d', $from, $timezone)
            : $today;
        $endLocal = $to !== null
            ? CarbonImmutable::createFromFormat('!Y-m-d', $to, $timezone)
            : $today;

        if ($startLocal === false || $endLocal === false) {
            throw new InvalidArgumentException('The date range is invalid.');
        }

        if ($endLocal->lt($startLocal)) {
            throw new InvalidArgumentException('The start date must be on or before the end date.');
        }

        $dayCount = (int) $startLocal->diffInDays($endLocal) + 1;

        if ($dayCount > self::MAX_RANGE_DAYS) {
            throw new InvalidArgumentException(
                'The date range cannot exceed '.self::MAX_RANGE_DAYS.' days.',
            );
        }

        // The database stores UTC timestamps; query with the local range
        // converted to UTC, then bucket each row back into local time.
        $utcStart = $startLocal->setTimezone('UTC');
        $utcEnd = $endLocal->endOfDay()->setTimezone('UTC');

        $orders = Order::query()
            ->whereBetween('created_at', [$utcStart, $utcEnd])
            ->get(['created_at']);

        $quotationRequests = QuotationRequest::query()
            ->whereBetween('created_at', [$utcStart, $utcEnd])
            ->get(['created_at', 'customer_id']);

        $hourly = $startLocal->equalTo($endLocal);
        $keys = $this->bucketKeys($startLocal, $endLocal, $hourly);

        $buckets = array_fill_keys($keys, [
            'orders' => 0,
            'quotation_requests' => 0,
        ]);
        $bucketCustomers = array_fill_keys($keys, []);
        $rangeCustomers = [];

        foreach ($orders as $order) {
            $key = $this->bucketKey(
                CarbonImmutable::instance($order->created_at)->setTimezone($timezone),
                $hourly,
            );

            if (isset($buckets[$key])) {
                $buckets[$key]['orders']++;
            }
        }

        foreach ($quotationRequests as $request) {
            $key = $this->bucketKey(
                CarbonImmutable::instance($request->created_at)->setTimezone($timezone),
                $hourly,
            );

            if (! isset($buckets[$key])) {
                continue;
            }

            $buckets[$key]['quotation_requests']++;

            if ($request->customer_id !== null) {
                $customerId = (int) $request->customer_id;
                $bucketCustomers[$key][$customerId] = true;
                $rangeCustomers[$customerId] = true;
            }
        }

        $series = [];

        foreach ($keys as $key) {
            $series[] = [
                'date' => $hourly ? $startLocal->toDateString() : $key,
                'hour' => $hourly ? (int) $key : null,
                'orders' => $buckets[$key]['orders'],
                'quotation_requests' => $buckets[$key]['quotation_requests'],
                'requesting_customers' => count($bucketCustomers[$key]),
            ];
        }

        return [
            'range' => [
                'from' => $startLocal->toDateString(),
                'to' => $endLocal->toDateString(),
                'timezone' => $timezone,
                'granularity' => $hourly ? 'hour' : 'day',
                'bucket_count' => count($keys),
            ],
            'totals' => [
                'orders' => $orders->count(),
                'quotation_requests' => $quotationRequests->count(),
                'requesting_customers' => count($rangeCustomers),
            ],
            'series' => $series,
        ];
    }

    /**
     * Lightweight counters for the admin sidebar badges.
     *
     * @return array{date: string, timezone: string, orders: int, quotation_requests: int}
     */
    public function todayCounters(): array
    {
        $timezone = $this->resolveTimezone();
        $startLocal = CarbonImmutable::now($timezone)->startOfDay();
        $utcStart = $startLocal->setTimezone('UTC');
        $utcEnd = $startLocal->endOfDay()->setTimezone('UTC');

        return [
            'date' => $startLocal->toDateString(),
            'timezone' => $timezone,
            'orders' => Order::query()
                ->whereBetween('created_at', [$utcStart, $utcEnd])
                ->count(),
            'quotation_requests' => QuotationRequest::query()
                ->whereBetween('created_at', [$utcStart, $utcEnd])
                ->count(),
        ];
    }

    /**
     * The configured timezone, with a safe fallback when the setting is
     * missing or malformed.
     */
    private function resolveTimezone(): string
    {
        $timezone = $this->settings->get('timezone', 'Asia/Yangon');

        if (! is_string($timezone) || ! in_array($timezone, timezone_identifiers_list(), true)) {
            return 'Asia/Yangon';
        }

        return $timezone;
    }

    /**
     * @return list<string>
     */
    private function bucketKeys(
        CarbonImmutable $start,
        CarbonImmutable $end,
        bool $hourly,
    ): array {
        $keys = [];

        if ($hourly) {
            for ($hour = 0; $hour < 24; $hour++) {
                $keys[] = (string) $hour;
            }

            return $keys;
        }

        for ($day = $start; $day->lte($end); $day = $day->addDay()) {
            $keys[] = $day->toDateString();
        }

        return $keys;
    }

    private function bucketKey(CarbonImmutable $local, bool $hourly): string
    {
        return $hourly ? $local->format('G') : $local->toDateString();
    }
}
