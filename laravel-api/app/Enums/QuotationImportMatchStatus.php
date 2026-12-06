<?php

namespace App\Enums;

use App\Enums\Concerns\HasValues;

enum QuotationImportMatchStatus: string
{
    use HasValues;

    case MATCHED = 'matched';
    case POSSIBLE = 'possible';
    case AMBIGUOUS = 'ambiguous';
    case UNMATCHED = 'unmatched';
}
