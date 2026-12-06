<?php

namespace App\Services\Support;

use RuntimeException;

class SupportLimitException extends RuntimeException
{
    public function __construct(public readonly string $reason)
    {
        parent::__construct('AI support limit reached: '.$reason);
    }
}
