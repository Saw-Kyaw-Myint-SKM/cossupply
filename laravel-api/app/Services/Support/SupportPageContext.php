<?php

namespace App\Services\Support;

/**
 * Allow-listed storefront page metadata for the support prompt.
 *
 * The SPA sends a small page key (never the raw path or free text) so the
 * assistant can tailor its answer and suggest the next step. Everything is
 * validated against this list before it reaches the model, which keeps the
 * page context from becoming a prompt-injection channel.
 */
class SupportPageContext
{
    /**
     * @var list<string>
     */
    public const KEYS = [
        'home',
        'contact',
        'product_list',
        'product_detail',
        'category_list',
        'cart',
        'login',
        'register',
        'dashboard',
        'profile',
        'notifications',
        'quotation_list',
        'quotation_form',
        'quotation_form_excel',
        'quotation_detail',
        'order_list',
        'order_detail',
    ];

    /**
     * @var array<string, string>
     */
    private const LABELS = [
        'home' => 'Home page',
        'contact' => 'Contact section',
        'product_list' => 'Product listing page',
        'product_detail' => 'Product detail page',
        'category_list' => 'Category listing page',
        'cart' => 'Cart / order list page',
        'login' => 'Login page',
        'register' => 'Registration page',
        'dashboard' => 'Customer dashboard',
        'profile' => 'Profile page',
        'notifications' => 'Notifications page',
        'quotation_list' => 'My quotations page',
        'quotation_form' => 'Quotation request form',
        'quotation_form_excel' => 'Excel/CSV quotation request page',
        'quotation_detail' => 'Quotation detail page',
        'order_list' => 'My orders page',
        'order_detail' => 'Order detail page',
    ];

    /**
     * Normalise validated request input into the small shape the agent needs.
     *
     * @return array{key: string, entity_id: int|null}|null
     */
    public static function normalize(mixed $value): ?array
    {
        if (! is_array($value)) {
            return null;
        }

        $key = $value['key'] ?? null;

        if (! is_string($key) || ! in_array($key, self::KEYS, true)) {
            return null;
        }

        $entityId = $value['entity_id'] ?? null;

        if (is_string($entityId) && ctype_digit($entityId)) {
            $entityId = (int) $entityId;
        }

        if (! is_int($entityId) || $entityId < 1) {
            $entityId = null;
        }

        return [
            'key' => $key,
            'entity_id' => $entityId,
        ];
    }

    /**
     * Human-readable label used in the system prompt.
     *
     * @param  array{key: string, entity_id: int|null}  $page
     */
    public static function label(array $page): string
    {
        $label = self::LABELS[$page['key']] ?? 'Storefront page';

        if ($page['key'] === 'product_detail' && $page['entity_id'] !== null) {
            $label .= ' (product_id='.$page['entity_id'].')';
        }

        return $label;
    }

    /**
     * Page-specific next-step guidance. Kept short: the model turns one of
     * these into a single closing sentence, never a long checklist.
     */
    public static function nextStepHint(string $key): ?string
    {
        return match ($key) {
            'home' => 'search or browse a category, then open a product; sign in only when requesting a quotation',
            'contact' => 'choose Viber, Telegram, email or phone to reach the team',
            'product_list' => 'open a product, add it to the order list, then request a quotation',
            'product_detail' => 'add this product to the order list, then request a quotation (sign-in required)',
            'category_list' => 'open a category, add products to the order list, then request a quotation',
            'cart' => 'review the quantities, then request a quotation (sign-in required)',
            'login' => 'sign in, then return to the cart or quotation flow',
            'register' => 'create an account, then return to the cart or quotation flow',
            'dashboard' => 'continue with the cart, quotations or orders',
            'profile' => 'review your account details, then continue with the cart or quotations',
            'notifications' => 'open the quotation or order mentioned in the notification',
            'quotation_list' => 'open a quotation to review its version, validity and status',
            'quotation_form' => 'finish the item list, submit it, then follow the status in My quotations',
            'quotation_form_excel' => 'choose the .xlsx or .csv file, check the accepted rows, then submit; sign-in is required',
            'quotation_detail' => 'review the version and validity, then accept, reject or request a change when allowed',
            'order_list' => 'open an order to follow its delivery status and cash-on-delivery payment',
            'order_detail' => 'follow the delivery status; payment is cash on delivery, and the team can help with delivery issues',
            default => null,
        };
    }
}
