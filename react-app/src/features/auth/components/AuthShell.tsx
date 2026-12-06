import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  FiAlertCircle,
  FiArrowLeft,
  FiCreditCard,
  FiEye,
  FiEyeOff,
  FiFileText,
  FiLoader,
  FiShield,
  FiTruck,
  FiUserCheck,
} from 'react-icons/fi';
import { useI18n } from '../../../lib/i18n-context';

type AuthKind = 'customer' | 'admin';

interface AuthShellProps {
  kind: AuthKind;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

/**
 * Shared split layout for the storefront and admin sign-in screens.
 *
 * The left panel carries the product story (quotations, delivery, COD) so the
 * form itself stays quiet and focused. On phones the story panel is removed
 * and only the form remains.
 */
export function AuthShell({ kind, title, subtitle, children, footer }: AuthShellProps) {
  const { t } = useI18n();
  const isAdmin = kind === 'admin';

  const features = isAdmin
    ? [
        {
          icon: <FiUserCheck />,
          title: t('authAdminFeatureSupplier'),
          body: t('authAdminFeatureSupplierBody'),
        },
        {
          icon: <FiTruck />,
          title: t('authAdminFeatureDispatch'),
          body: t('authAdminFeatureDispatchBody'),
        },
        {
          icon: <FiCreditCard />,
          title: t('authAdminFeatureCash'),
          body: t('authAdminFeatureCashBody'),
        },
      ]
    : [
        {
          icon: <FiFileText />,
          title: t('authFeatureQuotations'),
          body: t('authFeatureQuotationsBody'),
        },
        {
          icon: <FiTruck />,
          title: t('authFeatureDeliveries'),
          body: t('authFeatureDeliveriesBody'),
        },
        {
          icon: <FiCreditCard />,
          title: t('authFeatureCash'),
          body: t('authFeatureCashBody'),
        },
      ];

  return (
    <div className="mx-auto w-full max-w-5xl py-2 sm:py-6 lg:py-10">
      <div className="overflow-hidden rounded-[26px] border border-white/70 bg-white/75 shadow-[0_2px_6px_rgba(15,23,42,0.04),0_30px_70px_-30px_rgba(15,23,42,0.35)] backdrop-blur-xl lg:grid lg:grid-cols-[1.02fr_1fr]">
        <aside
          className={`relative hidden overflow-hidden p-10 text-white lg:flex lg:flex-col lg:justify-between lg:p-11 xl:p-12 ${
            isAdmin ? 'bg-[#122033]' : 'bg-[#0b2239]'
          }`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-primary/30 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-32 -left-20 h-64 w-64 rounded-full bg-warm/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.13]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.55) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.55) 1px, transparent 1px)',
              backgroundSize: '34px 34px',
            }}
          />

          <div className="relative">
            <Link
              to="/"
              className="inline-flex items-baseline text-xl font-extrabold tracking-[-0.04em] text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-4 focus-visible:ring-offset-transparent"
            >
              Co<span className="text-[#5ec8f5]">Supply</span>
            </Link>

            <p className="mt-8 flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold text-white/75">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#5ec8f5]" />
              {isAdmin ? t('adminAuthAsideBadge') : t('authAsideBadge')}
            </p>

            <h2 className="mt-5 max-w-[17ch] text-[2rem] font-extrabold leading-[1.12] tracking-[-0.035em] xl:text-[2.35rem]">
              {isAdmin ? t('adminAsideHeadline') : t('authAsideHeadline')}
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/65">
              {isAdmin ? t('adminAsideBody') : t('authAsideBody')}
            </p>

            <ul className="mt-9 space-y-5">
              {features.map((feature) => (
                <li key={feature.title} className="flex gap-3.5">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-[#7dd3fc]">
                    {feature.icon}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-white">{feature.title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-white/55">
                      {feature.body}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="relative mt-10 flex items-start gap-2 text-[11px] leading-relaxed text-white/40">
            <FiShield aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {t('authSecureNote')}
          </p>
        </aside>

        <section className="flex items-center justify-center p-6 sm:p-10 lg:p-12">
          <div className="w-full max-w-sm">
            <Link
              to="/"
              className="mb-7 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink lg:hidden"
            >
              <FiArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
              {t('authBackToShop')}
            </Link>

            <p className="text-xs font-bold text-primary">
              {isAdmin ? t('authAdminBadge') : t('authCustomerBadge')}
            </p>
            <h1 className="mt-2 text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-[2rem]">
              {title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">{subtitle}</p>

            <div className="mt-7">{children}</div>
            <div className="mt-7">{footer}</div>
          </div>
        </section>
      </div>
    </div>
  );
}

interface AuthFieldProps {
  id: string;
  label: string;
  type?: 'text' | 'email' | 'password';
  value: string;
  onChange: (value: string) => void;
  icon: ReactNode;
  error?: string;
  placeholder?: string;
  autoComplete?: string;
  inputMode?: 'text' | 'email' | 'tel';
  autoFocus?: boolean;
  required?: boolean;
  minLength?: number;
}

export function AuthField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  icon,
  error,
  placeholder,
  autoComplete,
  inputMode,
  autoFocus,
  required,
  minLength,
}: AuthFieldProps) {
  const { t } = useI18n();
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword && revealed ? 'text' : type;
  const errorId = `${id}-error`;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 ${
            error ? 'text-error/70' : 'text-subtle'
          }`}
        >
          {icon}
        </span>
        <input
          id={id}
          name={id}
          type={inputType}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          inputMode={inputMode}
          autoFocus={autoFocus}
          required={required}
          minLength={minLength}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`w-full rounded-xl border bg-white/90 py-2.5 pl-11 text-sm text-ink shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] transition placeholder:text-subtle/70 focus:outline-none focus:ring-4 ${
            isPassword ? 'pr-11' : 'pr-4'
          } ${
            error
              ? 'border-error/60 focus:border-error focus:ring-error/10'
              : 'border-line/70 focus:border-primary focus:ring-primary/10'
          }`}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={() => setRevealed((current) => !current)}
            aria-label={revealed ? t('hidePassword') : t('showPassword')}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-subtle transition hover:text-ink focus:outline-none focus-visible:text-ink focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            {revealed ? (
              <FiEyeOff aria-hidden="true" className="h-4 w-4" />
            ) : (
              <FiEye aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className="mt-1.5 text-xs leading-relaxed text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function AuthError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex gap-2.5 rounded-xl border border-error/20 bg-error-soft px-4 py-3 text-sm leading-relaxed text-error"
    >
      <FiAlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{message}</p>
    </div>
  );
}

interface AuthSubmitProps {
  loading: boolean;
  label: string;
}

export function AuthSubmit({ loading, label }: AuthSubmitProps) {
  return (
    <button
      type="submit"
      disabled={loading}
      aria-busy={loading}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white shadow-[0_12px_26px_-14px_rgba(0,142,204,0.9)] transition-all hover:bg-primary-hover hover:shadow-[0_16px_30px_-14px_rgba(0,142,204,0.95)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
    >
      {loading ? <FiLoader aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
      {label}
    </button>
  );
}
