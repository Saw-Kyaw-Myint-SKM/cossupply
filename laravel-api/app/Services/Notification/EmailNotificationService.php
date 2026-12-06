<?php

namespace App\Services\Notification;

use App\Enums\EmailType;
use App\Models\Admin;
use App\Models\EmailLog;
use App\Models\Order;
use App\Models\OrderInvoice;
use App\Models\Quotation;
use App\Services\Setting\SettingService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Sends the documented transactional emails synchronously (LogicFlow §14)
 * and records every attempt in `email_logs`.
 *
 * Mail failure never throws: the delivery failure is stored so the business
 * record stays committed and an Admin can resend the email from the email
 * log. Every send method is safe to call after the business transaction.
 */
class EmailNotificationService
{
    public function __construct(
        private readonly SettingService $settings,
    ) {}

    /**
     * Revise and resend a previously attempted email.
     */
    public function resend(EmailLog $log): EmailLog
    {
        $type = EmailType::tryFrom($log->email_type);

        if ($type === null || ! $type->isResendable()) {
            throw ValidationException::withMessages([
                'email_log' => ['This email type cannot be resent.'],
            ]);
        }

        if ($type === EmailType::QUOTATION_SENT) {
            $quotation = Quotation::query()->find($log->related_id);

            if ($quotation === null || $quotation->sent_at === null) {
                throw ValidationException::withMessages([
                    'email_log' => ['This quotation email can no longer be resent.'],
                ]);
            }

            return $this->sendQuotation($quotation, true);
        }

        $order = $log->related_type === Order::class
            ? Order::query()->find($log->related_id)
            : null;

        if ($order === null) {
            throw ValidationException::withMessages([
                'email_log' => ['This order email can no longer be resent.'],
            ]);
        }

        return match ($type) {
            EmailType::ORDER_CONFIRMED => $this->sendOrderConfirmed($order),
            EmailType::ORDER_READY_TO_SHIP => $this->sendOrderReadyToShip($order),
            EmailType::ORDER_OUT_FOR_DELIVERY => $this->sendOrderOutForDelivery($order),
            EmailType::PAYMENT_CONFIRMED => $this->sendPaymentConfirmed($order),
            EmailType::ORDER_CANCELLED => $this->sendOrderCancelled($order),
            default => throw ValidationException::withMessages([
                'email_log' => ['This email type cannot be resent.'],
            ]),
        };
    }

    public function sendQuotation(Quotation $quotation, bool $resend = false): EmailLog
    {
        $data = $this->quotationViewData($quotation, $resend);
        $recipient = trim((string) $quotation->quotationRequest?->email);
        $pdf = $quotation->pdfs->sortByDesc('generated_at')->first();

        return $this->deliver(
            view: 'emails.quotation',
            data: $data,
            recipient: $recipient,
            subject: $data['subject'],
            type: EmailType::QUOTATION_SENT,
            related: $quotation,
            attachmentPath: $pdf?->file_path,
            attachmentName: $pdf?->file_name,
            error: $recipient === ''
                ? 'The customer has no email address on this quotation request.'
                : null,
        );
    }

    /**
     * View data for the quotation email.
     *
     * Shared by the sender and the `email:preview` command so the rendered
     * preview is identical to the delivered message.
     *
     * @return array<string, mixed>
     */
    public function quotationViewData(Quotation $quotation, bool $resend = false): array
    {
        $quotation->loadMissing(['quotationRequest', 'items', 'pdfs']);

        return [
            'subject' => $this->quotationSubject($quotation, $resend),
            'quotation' => $quotation,
            'ctaUrl' => $this->quotationUrl($quotation),
            'frontendUrl' => $this->frontendUrl(),
            ...$this->companyDetails(),
        ];
    }

    /**
     * Alert one Admin about customer activity that needs a response.
     *
     * These alerts are operational, not customer-facing, so they are logged
     * with their own type and cannot be resent from the email log.
     */
    public function sendAdminAlert(
        Admin $admin,
        string $title,
        string $message,
        Model $related,
        string $actionUrl,
        string $actionLabel = 'Open admin workspace',
    ): EmailLog {
        $recipient = trim((string) $admin->email);

        return $this->deliver(
            view: 'emails.admin-alert',
            data: [
                'adminName' => $admin->name,
                'title' => $title,
                'alertMessage' => $message,
                'actionUrl' => $actionUrl,
                'actionLabel' => $actionLabel,
            ],
            recipient: $recipient,
            subject: sprintf('[CoSupply] %s', $title),
            type: EmailType::ADMIN_ALERT,
            related: $related,
            error: $recipient === '' ? 'The admin has no email address.' : null,
        );
    }

    public function sendOrderConfirmed(Order $order, ?OrderInvoice $invoice = null): EmailLog
    {
        $order->loadMissing('items');

        $invoice ??= OrderInvoice::query()->where('order_id', $order->id)->first();

        return $this->deliver(
            view: 'emails.order-confirmed',
            data: ['order' => $order],
            recipient: trim((string) $order->email),
            subject: sprintf('Order %s confirmed', $order->order_number),
            type: EmailType::ORDER_CONFIRMED,
            related: $order,
            attachmentPath: $invoice?->file_path,
            attachmentName: $invoice !== null
                ? sprintf('%s.pdf', $invoice->invoice_number)
                : null,
            error: trim((string) $order->email) === ''
                ? 'The order has no customer email address.'
                : null,
        );
    }

    public function sendOrderReadyToShip(Order $order): EmailLog
    {
        $order->loadMissing('items');

        return $this->deliver(
            view: 'emails.order-ready-to-ship',
            data: ['order' => $order],
            recipient: trim((string) $order->email),
            subject: sprintf('Order %s is ready to ship', $order->order_number),
            type: EmailType::ORDER_READY_TO_SHIP,
            related: $order,
            error: trim((string) $order->email) === ''
                ? 'The order has no customer email address.'
                : null,
        );
    }

    public function sendOrderOutForDelivery(Order $order): EmailLog
    {
        $order->loadMissing('items');

        return $this->deliver(
            view: 'emails.order-out-for-delivery',
            data: ['order' => $order],
            recipient: trim((string) $order->email),
            subject: sprintf('Order %s is out for delivery', $order->order_number),
            type: EmailType::ORDER_OUT_FOR_DELIVERY,
            related: $order,
            error: trim((string) $order->email) === ''
                ? 'The order has no customer email address.'
                : null,
        );
    }

    public function sendPaymentConfirmed(Order $order): EmailLog
    {
        $order->loadMissing(['items', 'cashPayment']);

        return $this->deliver(
            view: 'emails.payment-confirmed',
            data: ['order' => $order],
            recipient: trim((string) $order->email),
            subject: sprintf('Payment confirmed for order %s', $order->order_number),
            type: EmailType::PAYMENT_CONFIRMED,
            related: $order,
            error: trim((string) $order->email) === ''
                ? 'The order has no customer email address.'
                : null,
        );
    }

    public function sendOrderCancelled(Order $order): EmailLog
    {
        $order->loadMissing('items');

        return $this->deliver(
            view: 'emails.order-cancelled',
            data: ['order' => $order],
            recipient: trim((string) $order->email),
            subject: sprintf('Order %s cancelled', $order->order_number),
            type: EmailType::ORDER_CANCELLED,
            related: $order,
            error: trim((string) $order->email) === ''
                ? 'The order has no customer email address.'
                : null,
        );
    }

    /**
     * Render, send and log one email attempt.
     *
     * @param  array<string, mixed>  $data
     */
    private function deliver(
        string $view,
        array $data,
        string $recipient,
        string $subject,
        EmailType $type,
        Model $related,
        ?string $attachmentPath = null,
        ?string $attachmentName = null,
        ?string $error = null,
    ): EmailLog {
        // Every template needs the master company details for its footer.
        // A caller may override them, which keeps the preview command honest.
        $data = [
            ...$this->companyDetails(),
            'subject' => $subject,
            'frontendUrl' => $this->frontendUrl(),
            ...$data,
        ];

        if ($error !== null) {
            return $this->record($related, $type, $recipient, $subject, 'FAILED', null, $error);
        }

        $fromAddress = trim((string) config('mail.from.address', 'hello@example.com'));
        $fromName = trim((string) config('mail.from.name', 'CoSupply'));

        try {
            Mail::send($view, $data, function (Message $message) use ($recipient, $subject, $attachmentPath, $attachmentName, $fromAddress, $fromName): void {
                $message->to($recipient)->subject($subject);

                if ($fromAddress !== '') {
                    // cPanel rejects a sender that differs from the SMTP
                    // mailbox, so keep From and Reply-To on that address.
                    $message->from($fromAddress, $fromName !== '' ? $fromName : null);
                    $message->replyTo($fromAddress, $fromName !== '' ? $fromName : null);
                }

                if (
                    $attachmentPath !== null
                    && $attachmentName !== null
                    && Storage::disk('local')->exists($attachmentPath)
                ) {
                    $message->attach(Storage::disk('local')->path($attachmentPath), [
                        'as' => $attachmentName,
                        'mime' => 'application/pdf',
                    ]);
                }
            });

            return $this->record($related, $type, $recipient, $subject, 'SENT', now(), null);
        } catch (Throwable $exception) {
            return $this->record(
                $related,
                $type,
                $recipient,
                $subject,
                'FAILED',
                null,
                substr($exception->getMessage(), 0, 2000),
            );
        }
    }

    /**
     * Build the subject shown in the inbox and email log.
     */
    private function quotationSubject(Quotation $quotation, bool $resend): string
    {
        $subject = sprintf('Your quotation %s is ready', $quotation->quotation_number);

        if ($quotation->valid_until !== null) {
            $subject .= ' — valid until '.$quotation->valid_until->format('d M Y');
        }

        return $resend ? 'Reminder: '.$subject : $subject;
    }

    /**
     * Customer SPA link for this quotation version.
     */
    private function quotationUrl(Quotation $quotation): string
    {
        return sprintf(
            '%s/quotations/%d/versions/%d',
            $this->frontendUrl(),
            $quotation->quotation_request_id,
            $quotation->id,
        );
    }

    /**
     * Public contact details from the master settings, empty fields included
     * so the shared layout can hide them.
     *
     * @return array<string, string>
     */
    private function companyDetails(): array
    {
        $name = trim((string) $this->settings->get('company_name', 'CoSupply'));

        return [
            'companyName' => $name !== '' ? $name : 'CoSupply',
            'companyPhone' => trim((string) $this->settings->get('company_phone', '')),
            'companyEmail' => trim((string) $this->settings->get('company_email', '')),
            'companyAddress' => trim((string) $this->settings->get('company_address', '')),
        ];
    }

    private function frontendUrl(): string
    {
        return rtrim((string) config('app.frontend_url', 'http://localhost:5173'), '/');
    }

    private function record(
        Model $related,
        EmailType $type,
        string $recipient,
        string $subject,
        string $status,
        mixed $sentAt,
        ?string $error,
    ): EmailLog {
        $log = new EmailLog;
        $log->forceFill([
            'recipient_email' => $recipient !== '' ? $recipient : 'unknown@example.invalid',
            'related_type' => $related::class,
            'related_id' => $related->getKey(),
            'email_type' => $type->value,
            'subject' => $subject,
            'status' => $status,
            'sent_at' => $sentAt,
            'error_message' => $error,
        ])->save();

        return $log->refresh();
    }
}
