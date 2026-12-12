<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SendSupportMessageRequest;
use App\Models\Customer;
use App\Models\SupportVisitor;
use App\Services\Support\SupportChatService;
use App\Services\Support\SupportConversationService;
use App\Services\Support\SupportCostGuard;
use App\Services\Support\SupportLimitException;
use App\Services\Support\SupportPageContext;
use App\Services\Support\SupportRetentionService;
use App\Services\Support\SupportSessionService;
use App\Services\Support\SupportUnavailableException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * Public storefront AI support endpoints.
 *
 * The visitor token is opaque and bound to one identity. An optional Sanctum
 * bearer token identifies the customer; it is never taken from request input.
 */
class SupportController extends Controller
{
    public function __construct(
        private readonly SupportSessionService $sessions,
        private readonly SupportChatService $chat,
        private readonly SupportConversationService $conversations,
        private readonly SupportCostGuard $costGuard,
        private readonly SupportRetentionService $retention,
    ) {}

    /**
     * Public availability for the SPA launcher.
     */
    public function config(): JsonResponse
    {
        $blocked = $this->costGuard->blockReason();

        return $this->successResponse([
            'enabled' => $blocked === null,
            'disabled_reason' => $blocked,
        ]);
    }

    /**
     * Create or reuse a visitor token.
     */
    public function session(Request $request): JsonResponse
    {
        $data = $request->validate([
            'locale' => ['nullable', 'string', 'in:en,my'],
        ]);

        $resolved = $this->sessions->resolve(
            $request->header('X-Support-Token'),
            $this->customer($request),
            $data['locale'] ?? 'en',
            $request->ip(),
        );

        return $this->successResponse([
            'session_token' => $resolved['token'],
            'rotated' => $resolved['rotated'],
        ]);
    }

    /**
     * Send one message and receive one structured reply.
     */
    public function messages(SendSupportMessageRequest $request): JsonResponse
    {
        // A support turn can call the model more than once (tool steps plus
        // the non-thinking retry), so it can legitimately outlive PHP's
        // 30-second default. Give it room past the provider timeout.
        @set_time_limit(max(120, (int) config('ai_support.timeout', 60) + 60));

        $token = (string) $request->header('X-Support-Token', '');

        if ($token === '') {
            return $this->supportError('invalid_session', 401);
        }

        $existing = $this->sessions->findByToken($token);

        if ($existing === null) {
            return $this->supportError('invalid_session', 401);
        }

        $resolved = $this->sessions->resolve(
            $token,
            $this->customer($request),
            $request->input('locale', 'en'),
            $request->ip(),
        );

        $cacheKey = $this->dedupeKey($token, $request->input('client_message_id'));

        if ($cacheKey !== null && Cache::has($cacheKey)) {
            return $this->successResponse(Cache::get($cacheKey));
        }

        try {
            $payload = $this->chat->send(
                $resolved['visitor'],
                $this->customer($request),
                $request->string('message')->toString(),
                $request->input('locale', 'en'),
                SupportPageContext::normalize($request->input('page')),
            );
        } catch (SupportLimitException $exception) {
            return $this->supportError('limit_reached', 429, $exception->reason);
        } catch (SupportUnavailableException) {
            return $this->supportError('provider_unavailable', 503);
        }

        $payload['session_token'] = $resolved['token'];

        if ($cacheKey !== null) {
            Cache::put($cacheKey, $payload, now()->addMinutes(5));
        }

        $this->retention->maybePurge();

        return $this->successResponse($payload);
    }

    /**
     * History for the visitor's latest conversation.
     */
    public function history(Request $request): JsonResponse
    {
        $token = (string) $request->header('X-Support-Token', '');

        if ($token === '') {
            return $this->supportError('invalid_session', 401);
        }

        $existing = $this->sessions->findByToken($token);

        if ($existing === null) {
            return $this->supportError('invalid_session', 401);
        }

        $resolved = $this->sessions->resolve(
            $token,
            $this->customer($request),
            $existing->locale,
            $request->ip(),
        );

        return $this->successResponse([
            ...$this->chat->history($resolved['visitor']),
            'session_token' => $resolved['token'],
        ]);
    }

    /**
     * Close the current conversation so the next message starts fresh.
     */
    public function newConversation(Request $request): JsonResponse
    {
        $token = (string) $request->header('X-Support-Token', '');

        if ($token === '') {
            return $this->supportError('invalid_session', 401);
        }

        $visitor = $this->sessions->findByToken($token);

        if ($visitor === null) {
            return $this->supportError('invalid_session', 401);
        }

        $resolved = $this->sessions->resolve(
            $token,
            $this->customer($request),
            $visitor->locale,
            $request->ip(),
        );

        $this->conversations->closeOpen($resolved['visitor']);

        return $this->successResponse([
            'closed' => true,
            'session_token' => $resolved['token'],
        ]);
    }

    private function customer(Request $request): ?Customer
    {
        $user = $request->user('sanctum');

        return $user instanceof Customer ? $user : null;
    }

    private function dedupeKey(string $token, mixed $clientMessageId): ?string
    {
        if (! is_string($clientMessageId) || $clientMessageId === '') {
            return null;
        }

        return 'support:msg:'.SupportVisitor::hashToken($token).':'.$clientMessageId;
    }

    /**
     * Stable support error body: `{success:false, error, reason?, message}`.
     * The SPA maps `error`/`reason`; `message` keeps the shared client happy.
     */
    private function supportError(string $code, int $status, ?string $reason = null): JsonResponse
    {
        $body = [
            'success' => false,
            'error' => $code,
            'message' => $code,
        ];

        if ($reason !== null) {
            $body['reason'] = $reason;
        }

        return response()->json($body, $status);
    }
}
