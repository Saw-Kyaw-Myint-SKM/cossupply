<?php

namespace Tests\Unit\Support;

use App\Services\Support\SupportPageContext;
use PHPUnit\Framework\TestCase;

class SupportPageContextTest extends TestCase
{
    public function test_it_normalizes_an_allow_listed_page(): void
    {
        $page = SupportPageContext::normalize([
            'key' => 'product_detail',
            'entity_id' => '12',
        ]);

        $this->assertSame([
            'key' => 'product_detail',
            'entity_id' => 12,
        ], $page);
    }

    public function test_it_drops_unknown_keys(): void
    {
        $this->assertNull(SupportPageContext::normalize(['key' => 'admin_dashboard']));
        $this->assertNull(SupportPageContext::normalize('product_detail'));
        $this->assertNull(SupportPageContext::normalize(null));
    }

    public function test_it_labels_product_context_and_next_steps(): void
    {
        $page = SupportPageContext::normalize([
            'key' => 'product_detail',
            'entity_id' => 12,
        ]);

        $this->assertNotNull($page);
        $this->assertSame('Product detail page (product_id=12)', SupportPageContext::label($page));
        $this->assertStringContainsString(
            'add this product to the order list',
            (string) SupportPageContext::nextStepHint($page['key']),
        );
    }

    public function test_it_labels_the_excel_request_page(): void
    {
        $page = SupportPageContext::normalize(['key' => 'quotation_form_excel']);

        $this->assertNotNull($page);
        $this->assertSame('Excel/CSV quotation request page', SupportPageContext::label($page));
        $this->assertStringContainsString(
            '.xlsx or .csv',
            (string) SupportPageContext::nextStepHint($page['key']),
        );
    }
}
