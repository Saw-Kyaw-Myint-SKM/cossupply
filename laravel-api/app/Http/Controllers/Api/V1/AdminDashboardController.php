<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\Admin\DashboardStatsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

/**
 * Aggregate activity for the admin dashboard overview.
 */
class AdminDashboardController extends Controller
{
    public function __construct(
        private readonly DashboardStatsService $stats,
    ) {}

    /**
     * GET /admin/dashboard/counters
     *
     * Today's new order and quotation-request totals for the sidebar badges.
     */
    public function counters(): JsonResponse
    {
        return $this->successResponse($this->stats->todayCounters());
    }

    /**
     * GET /admin/dashboard/stats
     *
     * Defaults to today in the configured timezone. A one-day range returns
     * hourly buckets; a longer range returns daily buckets.
     */
    public function stats(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);

        try {
            $data = $this->stats->build(
                $filters['from'] ?? null,
                $filters['to'] ?? null,
            );
        } catch (InvalidArgumentException $exception) {
            return $this->errorResponse($exception->getMessage(), 422);
        }

        return $this->successResponse($data);
    }
}
