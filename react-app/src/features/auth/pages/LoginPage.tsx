import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiLock, FiMail } from 'react-icons/fi';
import { useAuth } from '../../../lib/auth-context';
import { useI18n } from '../../../lib/i18n-context';
import { AuthError, AuthField, AuthShell, AuthSubmit } from '../components/AuthShell';

/**
 * Customer login page.
 *
 * The split layout keeps the brand story on the left and the form on the
 * right; phones show the form only. All copy comes from the i18n catalog so
 * the English and Myanmar screens stay identical.
 */
export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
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

    const response = await login(formData.email, formData.password);

    setIsLoading(false);

    if (response.success) {
      navigate('/dashboard');
    } else {
      setError(response.message || t('loginFailed'));
      if (response.errors) {
        setFieldErrors(response.errors);
      }
    }
  };

  const footer = (
    <div className="space-y-4">
      <p className="text-center text-sm text-muted">
        {t('authNewHere')}{' '}
        <Link to="/register" className="font-semibold text-primary hover:text-primary-hover">
          {t('authCreateAccount')}
        </Link>
      </p>

      <div className="flex items-center justify-between gap-3 rounded-xl border border-line/60 bg-paper/70 px-4 py-3 text-xs">
        <span className="text-muted">{t('adminQuestion')}</span>
        <Link to="/admin/login" className="font-semibold text-ink hover:text-primary">
          {t('loginHere')}
        </Link>
      </div>
    </div>
  );

  return (
    <AuthShell
      kind="customer"
      title={t('loginWelcome')}
      subtitle={t('loginSubtitle')}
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
          placeholder="you@example.com"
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
