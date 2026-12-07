<?php

namespace App\Services\Support;

use RuntimeException;

/**
 * The AI provider could not be reached. This is temporary and retryable, so
 * the API returns a 503 instead of pretending the model handed off to a human.
 */
class SupportUnavailableException extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('The support assistant is temporarily unavailable.');
    }
}
