<?php

use App\Exceptions\InvalidStatusTransitionException;
use App\Http\Middleware\AssignRequestId;
use App\Http\Middleware\CheckAdminAbility;
use App\Http\Middleware\CheckCustomerAbility;
use App\Http\Middleware\EnsureActiveAccount;
use App\Http\Middleware\EnsureSuperAdmin;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Context;
use Symfony\Component\HttpFoundation\Response;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        apiPrefix: 'api/v1',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Token-only API: the SPA sends `Authorization: Bearer ...` and never
        // uses Sanctum's cookie/CSRF flow. Do not call `statefulApi()` here;
        // it adds ValidateCsrfToken to API requests whose Origin matches
        // SANCTUM_STATEFUL_DOMAINS, which makes login fail with HTTP 419.

        // Assign the correlation id first so it is in the log context before
        // anything else can log or throw.
        $middleware->prepend(AssignRequestId::class);

        // Register aliases for custom middleware
        $middleware->alias([
            'admin' => CheckAdminAbility::class,
            'customer' => CheckCustomerAbility::class,
            'active_account' => EnsureActiveAccount::class,
            'super_admin' => EnsureSuperAdmin::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Exception responses never pass back through AssignRequestId (the
        // throw unwinds the middleware pipeline), so the id is re-attached to
        // the rendered response here. The header is always set; JSON error
        // bodies also carry `request_id` so the SPA can log a copyable
        // reference without exposing the stack trace.
        $exceptions->respond(function (Response $response, Throwable $exception, Request $request): Response {
            $requestId = (string) Context::get('request_id', '');

            if ($requestId === '') {
                return $response;
            }

            $response->headers->set('X-Request-ID', $requestId);

            if ($response instanceof JsonResponse && $response->getStatusCode() >= 400) {
                $payload = $response->getData(true);

                if (is_array($payload) && ! array_key_exists('request_id', $payload)) {
                    $payload['request_id'] = $requestId;
                    $response->setData($payload);
                }
            }

            return $response;
        });

        $exceptions->render(function (InvalidStatusTransitionException $exception, Request $request) {
            if ($request->is('api/*')) {
                return response()->json([
                    'success' => false,
                    'message' => $exception->getMessage(),
                ], 409);
            }

            return null;
        });

        // Task 12: keep the API error envelope for rate-limited requests and
        // expose only the retry hint, never internals.
        $exceptions->render(function (ThrottleRequestsException $exception, Request $request) {
            if ($request->is('api/*')) {
                return response()->json([
                    'success' => false,
                    'message' => 'Too many attempts. Please wait and try again.',
                ], 429, ['Retry-After' => $exception->getHeaders()['Retry-After'] ?? '60']);
            }

            return null;
        });
    })->create();
