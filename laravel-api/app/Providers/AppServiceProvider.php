<?php

namespace App\Providers;

use App\Models\SupportVisitor;
use App\Services\Setting\SettingService;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // The settings service memoizes reads. A scoped binding shares that
        // memo inside one request or queued job, then discards it, so long
        // running workers never serve a stale master setting.
        $this->app->scoped(SettingService::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // The AI SDK cannot set a per-provider connect timeout yet, and
        // Laravel's default is 10 seconds. A slow provider handshake was
        // surfacing as a user-facing "cannot answer" fallback.
        Http::globalOptions([
            'connect_timeout' => max(1, (int) config('ai_support.connect_timeout', 20)),
        ]);

        // Task 12: credential endpoints are rate limited per identity + IP so
        // password guessing is bounded without locking out unrelated users
        // behind the same shared connection.
        RateLimiter::for('customer-login', function (Request $request): Limit {
            $email = Str::lower(trim((string) $request->input('email')));

            return Limit::perMinute(5)->by($email.'|'.$request->ip());
        });

        RateLimiter::for('admin-login', function (Request $request): Limit {
            $email = Str::lower(trim((string) $request->input('email')));

            return Limit::perMinute(5)->by($email.'|'.$request->ip());
        });

        RateLimiter::for('register', fn (Request $request): Limit => Limit::perMinute(10)->by($request->ip()));

        // The 60-second poll is cheap; the cap only exists to contain runaway
        // clients that keep calling the endpoint after logout or on many tabs.
        RateLimiter::for('notifications', fn (Request $request): Limit => Limit::perMinute(120)
            ->by((string) ($request->user()?->getAuthIdentifier() ?? 'guest').'|'.$request->ip()));

        // AI support: cap per visitor token + IP so a single browser cannot
        // burn the monthly budget. The monthly cost stop is enforced separately.
        RateLimiter::for('ai-support', function (Request $request): Limit {
            $token = (string) $request->header('X-Support-Token', '');
            $identity = $token !== '' ? SupportVisitor::hashToken($token) : 'guest';

            return Limit::perHour(max(1, (int) config('ai_support.hourly_ip_limit', 20)))
                ->by($identity.'|'.$request->ip());
        });

        // Session creation and history reads are cheap and must keep working
        // for a shared campus/office IP; only paid model calls use the tight
        // `ai-support` limit above.
        RateLimiter::for('support-session', fn (Request $request): Limit => Limit::perHour(60)
            ->by($request->ip()));

        RateLimiter::for('support-read', function (Request $request): Limit {
            $token = (string) $request->header('X-Support-Token', '');

            return Limit::perMinute(120)
                ->by(($token !== '' ? SupportVisitor::hashToken($token) : 'guest').'|'.$request->ip());
        });

        // The SDK stores the participant class name in `participant_type`.
        // Keep the alias stable so a class rename cannot orphan conversations.
        Relation::morphMap([
            'support_visitor' => SupportVisitor::class,
        ]);
    }
}
