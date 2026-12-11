<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Context;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Give every request a correlation id.
 *
 * The id is added to the log context, so every error report written by the
 * exception handler carries it. It is also returned in the `X-Request-ID`
 * response header, which lets a user report a reference while APP_DEBUG stays
 * off and the browser still sees only the generic error envelope.
 *
 * A safe client-supplied id is reused so the SPA or a proxy can propagate one
 * trace; anything that does not look like an id is replaced with a UUID. The
 * pattern also blocks log injection through this header.
 */
class AssignRequestId
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $requestId = $this->requestId($request);

        Context::add('request_id', $requestId);
        $request->attributes->set('request_id', $requestId);

        $response = $next($request);
        $response->headers->set('X-Request-ID', $requestId);

        return $response;
    }

    /**
     * Reuse a safe client-supplied id, otherwise generate a UUID.
     */
    private function requestId(Request $request): string
    {
        $candidate = trim((string) $request->header('X-Request-ID', ''));

        if (preg_match('/^[A-Za-z0-9._-]{8,64}$/', $candidate) === 1) {
            return $candidate;
        }

        return (string) Str::uuid();
    }
}
