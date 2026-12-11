import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiBriefcase, FiLock, FiMail, FiPhone, FiUser } from 'react-icons/fi';
import { useAuth } from '../../../lib/auth-context';
import { useI18n } from '../../../lib/i18n-context';
import { AuthError, AuthField, AuthShell, AuthSubmit } from '../components/AuthShell';

interface FormData {
  name: string;
  phone: string;
  email: string;
  company_name: string;
  password: string;
  password_confirmation: string;
}

/**
 * Customer registration page.
 *
 * Shares the sign-in shell so the two account screens feel like one place.
 */
export default function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const { t } = useI18n();

  const [formData, setFormData] = useState<FormData>({
    name: '',
    phone: '',
    email: '',
    company_name: '',
    password: '',
    password_confirmation: '',
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const setField = (field: keyof FormData) => (value: string) =>
    setFormData((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setFieldErrors({});

    const response = await register({
      name: formData.name,
      phone: formData.phone,
      email: formData.email,
      company_name: formData.company_name || undefined,
      password: formData.password,
      password_confirmation: formData.password_confirmation,
    });

    setIsLoading(false);

    if (response.success) {
      navigate('/dashboard');
    } else {
      setError(response.message || t('registrationFailed'));
      if (response.errors) {
        setFieldErrors(response.errors);
      }
    }
  };

  const footer = (
    <p className="text-center text-[12.5px] text-muted my:text-[12px]">
      {t('alreadyAccount')}{' '}
      <Link to="/login" className="font-semibold text-primary hover:text-primary-hover">
        {t('loginHere')}
      </Link>
    </p>
  );

  return (
    <AuthShell
      kind="customer"
      title={t('registerTitle')}
      subtitle={t('registerSubtitle')}
      footer={footer}
    >
      {error ? (
        <div className="mb-5">
          <AuthError message={error} />
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <AuthField
            id="name"
            label={t('fullName')}
            value={formData.name}
            onChange={setField('name')}
            icon={<FiUser className="h-4 w-4" />}
            autoComplete="name"
            autoFocus
            required
            error={fieldErrors.name?.[0]}
          />

          <AuthField
            id="phone"
            label={t('phoneNumber')}
            type="text"
            value={formData.phone}
            onChange={setField('phone')}
            icon={<FiPhone className="h-4 w-4" />}
            placeholder="09xxxxxxxxx"
            autoComplete="tel"
            inputMode="tel"
            required
            error={fieldErrors.phone?.[0]}
          />
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <AuthField
            id="email"
            label={t('email')}
            type="email"
            value={formData.email}
            onChange={setField('email')}
            icon={<FiMail className="h-4 w-4" />}
            autoComplete="email"
            inputMode="email"
            required
            error={fieldErrors.email?.[0]}
          />

          <AuthField
            id="company_name"
            label={t('companyNameOptional')}
            value={formData.company_name}
            onChange={setField('company_name')}
            icon={<FiBriefcase className="h-4 w-4" />}
            placeholder={t('companyNamePlaceholder')}
            autoComplete="organization"
            error={fieldErrors.company_name?.[0]}
          />
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <AuthField
            id="password"
            label={t('password')}
            type="password"
            value={formData.password}
            onChange={setField('password')}
            icon={<FiLock className="h-4 w-4" />}
            autoComplete="new-password"
            required
            minLength={8}
            error={fieldErrors.password?.[0]}
          />

          <AuthField
            id="password_confirmation"
            label={t('confirmPassword')}
            type="password"
            value={formData.password_confirmation}
            onChange={setField('password_confirmation')}
            icon={<FiLock className="h-4 w-4" />}
            autoComplete="new-password"
            required
            error={fieldErrors.password_confirmation?.[0]}
          />
        </div>

        <div className="pt-1">
          <AuthSubmit loading={isLoading} label={isLoading ? t('creatingAccount') : t('register')} />
        </div>
      </form>
    </AuthShell>
  );
}
