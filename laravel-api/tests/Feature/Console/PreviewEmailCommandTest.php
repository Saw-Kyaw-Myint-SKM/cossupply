<?php

namespace Tests\Feature\Console;

use App\Models\Quotation;
use App\Models\QuotationRequest;
use App\Models\QuotationVersionItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class PreviewEmailCommandTest extends TestCase
{
    use RefreshDatabase;

    private ?string $previewPath = null;

    protected function tearDown(): void
    {
        if ($this->previewPath !== null) {
            File::delete($this->previewPath);
        }

        parent::tearDown();
    }

    public function test_it_renders_the_quotation_email_to_a_file(): void
    {
        config(['app.frontend_url' => 'https://cosupply.example/']);

        $quotation = $this->quotation();
        $this->previewPath = storage_path("app/preview/quotation-{$quotation->id}.html");

        $this->artisan('email:preview', ['quotation' => (string) $quotation->id])
            ->expectsOutputToContain('Rendered quotation')
            ->assertExitCode(0);

        $this->assertFileExists($this->previewPath);

        $html = File::get($this->previewPath);

        // The email is a short notice; details live on the quotation page and
        // in the attached PDF, not in the message body.
        $this->assertStringContainsString('View quotation details', $html);
        $this->assertStringContainsString(
            sprintf(
                'https://cosupply.example/quotations/%d/versions/%d',
                $quotation->quotation_request_id,
                $quotation->id,
            ),
            $html,
        );
        $this->assertStringContainsString($quotation->quotation_number, $html);
        $this->assertStringContainsString('attached as a PDF', $html);
        $this->assertStringNotContainsString('Subtotal', $html);
        $this->assertStringNotContainsString('Total (cash on delivery)', $html);
        $this->assertStringNotContainsString('Payment terms', $html);
    }

    public function test_it_accepts_a_quotation_number(): void
    {
        $quotation = $this->quotation();
        $this->previewPath = storage_path("app/preview/quotation-{$quotation->id}.html");

        $this->artisan('email:preview', ['quotation' => $quotation->quotation_number])
            ->assertExitCode(0);

        $this->assertFileExists($this->previewPath);
    }

    public function test_it_fails_for_an_unknown_quotation(): void
    {
        $this->artisan('email:preview', ['quotation' => 'QT-DOES-NOT-EXIST'])
            ->expectsOutputToContain('No quotation found')
            ->assertExitCode(1);
    }

    private function quotation(): Quotation
    {
        $request = QuotationRequest::factory()->create([
            'customer_name' => 'Aung Aung',
            'email' => 'buyer@example.com',
        ]);

        $quotation = Quotation::factory()
            ->sent()
            ->for($request, 'quotationRequest')
            ->priced(19000, 0, 0, 0)
            ->create([
                'quotation_number' => $request->quotation_number,
                'valid_until' => now()->addDays(7)->toDateString(),
                'payment_terms' => 'Full payment on delivery (COD).',
                'admin_note' => 'Delivery within three working days.',
            ]);

        QuotationVersionItem::factory()
            ->forQuotation($quotation)
            ->create([
                'product_name_snapshot' => 'Laser Toner Cartridge',
                'quantity' => 2,
                'unit_price' => 9500,
                'discount' => 0,
                'line_total' => 19000,
            ]);

        return $quotation->refresh();
    }
}
