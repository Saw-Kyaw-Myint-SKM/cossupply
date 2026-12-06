<?php

namespace App\Console\Commands;

use App\Services\Support\SupportRetentionService;
use Illuminate\Console\Command;

/**
 * Removes AI support conversations and usage past the retention window.
 *
 * There is no Laravel scheduler in the MVP. Run this command from a cPanel
 * cron entry (for example weekly); do not add schedule:run or a queue worker.
 */
class SupportPurgeCommand extends Command
{
    protected $signature = 'support:purge {--days= : Retention window in days} {--limit=200 : Rows per batch}';

    protected $description = 'Purge AI support conversations and usage past the retention window';

    public function handle(SupportRetentionService $retention): int
    {
        $days = $this->option('days');
        $days = $days === null ? null : (int) $days;
        $limit = (int) $this->option('limit');

        $totals = ['conversations' => 0, 'messages' => 0, 'usage_days' => 0];

        do {
            $result = $retention->purge($days, max(1, $limit));

            foreach ($totals as $key => $value) {
                $totals[$key] = $value + $result[$key];
            }
        } while (array_sum($result) > 0);

        $this->info(sprintf(
            'Purged %d conversations, %d messages and %d usage days.',
            $totals['conversations'],
            $totals['messages'],
            $totals['usage_days'],
        ));

        return self::SUCCESS;
    }
}
