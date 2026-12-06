<?php

namespace App\Enums;

use App\Enums\Concerns\HasValues;

enum QuotationImportRowStatus: string
{
    use HasValues;

    case ACCEPTED = 'accepted';
    case SKIPPED = 'skipped';
}
