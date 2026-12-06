<?php

namespace Tests\Unit\Support;

use App\Services\Support\SupportMessageContent;
use PHPUnit\Framework\TestCase;

class SupportMessageContentTest extends TestCase
{
    public function test_it_unwraps_the_structured_assistant_envelope(): void
    {
        $parsed = SupportMessageContent::parse(
            '{"outcome":"answer_with_caveat","answer":"A4 notebook costs 2,000 MMK.","product_ids":[4,12]}',
            'assistant',
        );

        $this->assertSame('A4 notebook costs 2,000 MMK.', $parsed['content']);
        $this->assertSame('answer_with_caveat', $parsed['outcome']);
        $this->assertSame([4, 12], $parsed['product_ids']);
    }

    public function test_it_keeps_plain_user_and_assistant_text_unchanged(): void
    {
        $this->assertSame(
            'Do you have a t-shirt?',
            SupportMessageContent::parse('Do you have a t-shirt?', 'user')['content'],
        );

        $this->assertSame(
            'Plain answer',
            SupportMessageContent::parse('Plain answer', 'assistant')['content'],
        );
    }
}
