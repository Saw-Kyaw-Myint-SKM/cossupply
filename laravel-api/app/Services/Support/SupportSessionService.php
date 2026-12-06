<?php

namespace App\Services\Support;

use App\Models\Customer;
use App\Models\SupportVisitor;

/**
 * Resolves the visitor token for a support request.
 *
 * A token is bound to one identity (the authenticated customer id, or null
 * for a guest). When the identity changes — a guest signs in, or a different
 * customer uses the same browser — a new visitor row and token are issued so
 * one account can never read another account's history.
 */
class SupportSessionService
{
    /**
     * @return array{visitor: SupportVisitor, token: string|null, rotated: bool}
     */
    public function resolve(?string $rawToken, ?Customer $customer, string $locale, ?string $ip): array
    {
        $locale = in_array($locale, ['en', 'my'], true) ? $locale : 'en';
        $identity = $customer?->id;

        if ($rawToken !== null && $rawToken !== '') {
            $visitor = $this->findByToken($rawToken);

            if ($visitor !== null && $visitor->customer_id === $identity) {
                $visitor->forceFill([
                    'ip_address' => $ip,
                    'locale' => $locale,
                    'last_seen_at' => now(),
                ])->save();

                return ['visitor' => $visitor, 'token' => null, 'rotated' => false];
            }
        }

        $token = SupportVisitor::newToken();

        $visitor = SupportVisitor::create([
            'token_hash' => SupportVisitor::hashToken($token),
            'ip_address' => $ip,
            'locale' => $locale,
            'customer_id' => $identity,
            'last_seen_at' => now(),
        ]);

        return ['visitor' => $visitor, 'token' => $token, 'rotated' => $rawToken !== null && $rawToken !== ''];
    }

    public function findByToken(string $rawToken): ?SupportVisitor
    {
        return SupportVisitor::query()
            ->where('token_hash', SupportVisitor::hashToken($rawToken))
            ->first();
    }
}
