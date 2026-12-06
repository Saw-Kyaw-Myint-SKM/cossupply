import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiArrowLeft, FiLock, FiMail } from 'react-icons/fi';
import { useAuth } from '../../../lib/auth-context';
import { useI18n } from '../../../lib/i18n-context';
import { AuthError, AuthField, AuthShell, AuthSubmit } from '../../auth/components/AuthShell';

/**
 * Admin login page.
 *
 * Uses the same split shell as the customer sign-in, with copy and feature
 * lines written for the admin workflow.
 */
export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { adminLogin } = useAuth();
  const { t } = useI18n();

  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setFieldErrors({});

    const response = await adminLogin(formData.email, formData.password);

    setIsLoading(false);

    if (response.success) {
      navigate('/admin/dashboard');
    } else {
      setError(response.message || t('loginFailed'));
      if (response.errors) {
        setFieldErrors(response.errors);
      }
    }
  };

  const footer = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-line/60 bg-paper/70 px-4 py-3 text-xs">
        <span className="text-muted">{t('customerQuestion')}</span>
        <Link to="/login" className="font-semibold text-ink hover:text-primary">
          {t('loginHere')}
        </Link>
      </div>

      <Link
        to="/"
        className="hidden items-center justify-center gap-1.5 text-sm font-medium text-muted hover:text-ink lg:flex"
      >
        <FiArrowLeft aria-hidden="true" className="h-4 w-4" />
        {t('authBackToShop')}
      </Link>
    </div>
  );

  return (
    <AuthShell
      kind="admin"
      title={t('adminLoginTitle')}
      subtitle={t('adminLoginSubtitle')}
      footer={footer}
    >
      {error ? (
        <div className="mb-5">
          <AuthError message={error} />
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-5">
        <AuthField
          id="email"
          label={t('email')}
          type="email"
          value={formData.email}
          onChange={(value) => setFormData({ ...formData, email: value })}
          icon={<FiMail className="h-4 w-4" />}
          placeholder={t('adminEmailPlaceholder')}
          autoComplete="username"
          inputMode="email"
          autoFocus
          required
          error={fieldErrors.email?.[0]}
        />

        <AuthField
          id="password"
          label={t('password')}
          type="password"
          value={formData.password}
          onChange={(value) => setFormData({ ...formData, password: value })}
          icon={<FiLock className="h-4 w-4" />}
          autoComplete="current-password"
          required
          error={fieldErrors.password?.[0]}
        />

        <AuthSubmit loading={isLoading} label={isLoading ? t('loggingIn') : t('login')} />
      </form>
    </AuthShell>
  );
}
