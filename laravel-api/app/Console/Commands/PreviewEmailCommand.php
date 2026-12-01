<?php

namespace App\Console\Commands;

use App\Models\Quotation;
use App\Services\Notification\EmailNotificationService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;

/**
 * Renders the customer quotation email to storage/app/preview without sending.
 *
 * Useful for checking the layout against real data and for designers who do
 * not have SMTP credentials. The rendered data comes from the same method the
 * sender uses, so the preview matches the delivered message.
 */
class PreviewEmailCommand extends Command
{
    /**
     * @var string
     */
    protected $signature = 'email:preview
                            {quotation : Quotation id or quotation number}';

    /**
     * @var string
     */
    protected $description = 'Render the quotation email to storage/app/preview without sending it';

    public function handle(EmailNotificationService $emails): int
    {
        $key = trim((string) $this->argument('quotation'));

        $quotation = is_numeric($key)
            ? Quotation::query()->find((int) $key)
            : Quotation::query()
                ->where('quotation_number', $key)
                ->orderByDesc('version')
                ->first();

        if ($quotation === null) {
            $this->error("No quotation found for [{$key}].");

            return self::FAILURE;
        }

        $html = view('emails.quotation', $emails->quotationViewData($quotation))->render();

        $path = storage_path("app/preview/quotation-{$quotation->id}.html");
        File::ensureDirectoryExists(dirname($path));
        File::put($path, $html);

        $this->info("Rendered quotation {$quotation->quotation_number} (v{$quotation->version}) to {$path}");

        return self::SUCCESS;
    }
}
