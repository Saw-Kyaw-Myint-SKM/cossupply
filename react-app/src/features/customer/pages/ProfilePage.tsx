/**
 * Customer profile page.
 *
 * One place for the buyer's own account: profile details (name, company,
 * email), password, and the delivery address book. `phone` is shown read-only
 * because the server treats it as the contact identifier; address CRUD and
 * password changes go through the existing `/customer/*` endpoints.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Field,
  LoadingPanel,
  PageHeader,
  StatusBadge,
  dangerSmallButtonClass,
  inputClass,
  joinIds,
  primaryButtonClass,
  secondaryButtonClass,
  smallButtonClass,
} from '../../../components/catalog-ui/CatalogUi';
import { useToast } from '../../../components/ui/Toast';
import { useAuth, type User } from '../../../lib/auth-context';
import { useI18n } from '../../../lib/i18n-context';
import { formatLocalDate } from '../../../lib/localization';
import {
  createCustomerAddress,
  deleteCustomerAddress,
  listCustomerAddresses,
  updateCustomerAddress,
  type CustomerAddress,
  type CustomerAddressInput,
} from '../api/addressesApi';
import {
  changeCustomerPassword,
  getCustomerProfile,
  updateCustomerProfile,
  type CustomerProfile,
} from '../api/profileApi';

const ADDRESS_PAGE_SIZE = 100;

interface AddressFormState {
  contact_name: string;
  phone: string;
  city: string;
  township: string;
  ward: string;
  street: string;
  building_no: string;
  landmark: string;
  full_address: string;
  is_default: boolean;
}

function emptyAddressForm(seed?: { name?: string; phone?: string; isDefault?: boolean }): AddressFormState {
  return {
    contact_name: seed?.name ?? '',
    phone: seed?.phone ?? '',
    city: '',
    township: '',
    ward: '',
    street: '',
    building_no: '',
    landmark: '',
    full_address: '',
    is_default: seed?.isDefault ?? false,
  };
}

function addressToForm(address: CustomerAddress): AddressFormState {
  return {
    contact_name: address.contact_name,
    phone: address.phone,
    city: address.city,
    township: address.township ?? '',
    ward: address.ward ?? '',
    street: address.street ?? '',
    building_no: address.building_no ?? '',
    landmark: address.landmark ?? '',
    full_address: address.full_address,
    is_default: address.is_default,
  };
}

function composeAddress(form: AddressFormState): string {
  return [form.building_no, form.street, form.ward, form.township, form.city]
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .join(', ');
}

function formToAddressInput(form: AddressFormState): CustomerAddressInput {
  const fullAddress = form.full_address.trim() || composeAddress(form);

  return {
    contact_name: form.contact_name.trim(),
    phone: form.phone.trim(),
    city: form.city.trim(),
    township: form.township.trim(),
    ward: form.ward.trim(),
    street: form.street.trim(),
    building_no: form.building_no.trim(),
    landmark: form.landmark.trim(),
    full_address: fullAddress,
    is_default: form.is_default,
  };
}

export default function ProfilePage() {
  const { t, locale } = useI18n();
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const [profileForm, setProfileForm] = useState({ name: '', company_name: '', email: '' });
  const [profileErrors, setProfileErrors] = useState<Record<string, string[]>>({});
  const [profileSaving, setProfileSaving] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    password: '',
    password_confirmation: '',
  });
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string[]>>({});
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [addresses, setAddresses] = useState<CustomerAddress[] | null>(null);
  const [addressForm, setAddressForm] = useState<AddressFormState | null>(null);
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null);
  const [addressErrors, setAddressErrors] = useState<Record<string, string[]>>({});
  const [addressSaving, setAddressSaving] = useState(false);
  const [busyAddressId, setBusyAddressId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      setNeedsLogin(false);

      const [profileResponse, addressResponse] = await Promise.all([
        getCustomerProfile(),
        listCustomerAddresses({ page: 1, per_page: ADDRESS_PAGE_SIZE }),
      ]);

      if (cancelled) return;

      if (profileResponse.success && profileResponse.data) {
        const customer = profileResponse.data.customer;
        setProfile(customer);
        setProfileForm({
          name: customer.name,
          company_name: customer.company_name ?? '',
          email: customer.email ?? '',
        });
      } else {
        setLoadError(profileResponse.message ?? t('profileLoadFailed'));
        setNeedsLogin(profileResponse.status === 401);
      }

      if (addressResponse.success && addressResponse.data) {
        setAddresses(addressResponse.data.addresses);
      } else if (addressResponse.status === 401) {
        setNeedsLogin(true);
      }

      setIsLoading(false);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [reloadToken, t]);

  const refreshAddresses = async () => {
    const response = await listCustomerAddresses({ page: 1, per_page: ADDRESS_PAGE_SIZE });
    if (response.success && response.data) {
      setAddresses(response.data.addresses);
    }
  };

  const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileSaving(true);
    setProfileErrors({});

    const response = await updateCustomerProfile({
      name: profileForm.name.trim(),
      company_name: profileForm.company_name.trim() || null,
      email: profileForm.email.trim(),
    });

    setProfileSaving(false);

    if (response.success && response.data) {
      const customer = response.data.customer;
      setProfile(customer);
      setProfileForm({
        name: customer.name,
        company_name: customer.company_name ?? '',
        email: customer.email ?? '',
      });

      const nextUser: User = {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        company_name: customer.company_name,
        customer_type: customer.customer_type,
        status: customer.status as User['status'],
      };
      updateUser(nextUser);

      showToast({
        title: t('profileSaved'),
        description: t('profileSavedHint'),
      });
    } else {
      setProfileErrors(response.errors ?? {});
      showToast({
        tone: 'error',
        title: t('profileSaveFailed'),
        description: response.message,
      });
    }
  };

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordErrors({});

    if (passwordForm.password !== passwordForm.password_confirmation) {
      setPasswordErrors({ password: [t('passwordMismatch')] });
      return;
    }

    setPasswordSaving(true);
    const response = await changeCustomerPassword(passwordForm);
    setPasswordSaving(false);

    if (response.success) {
      setPasswordForm({ current_password: '', password: '', password_confirmation: '' });
      showToast({
        title: t('passwordChanged'),
        description: t('passwordChangedHint'),
      });
    } else {
      setPasswordErrors(response.errors ?? {});
      showToast({
        tone: 'error',
        title: t('passwordChangeFailed'),
        description: response.message,
      });
    }
  };

  const openNewAddress = () => {
    setEditingAddressId(null);
    setAddressErrors({});
    setAddressForm(
      emptyAddressForm({
        name: user?.name,
        phone: user?.phone,
        isDefault: (addresses?.length ?? 0) === 0,
      }),
    );
  };

  const openEditAddress = (address: CustomerAddress) => {
    setEditingAddressId(address.id);
    setAddressErrors({});
    setAddressForm(addressToForm(address));
  };

  const closeAddressForm = () => {
    setEditingAddressId(null);
    setAddressErrors({});
    setAddressForm(null);
  };

  const handleAddressSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!addressForm) return;

    const errors: Record<string, string[]> = {};
    const fullAddress = addressForm.full_address.trim() || composeAddress(addressForm);

    if (addressForm.contact_name.trim() === '') {
      errors.contact_name = [t('contactPersonRequired')];
    }
    if (addressForm.phone.trim() === '') {
      errors.phone = [t('addressPhoneRequired')];
    }
    if (addressForm.city.trim() === '') {
      errors.city = [t('cityRequired')];
    }
    if (addressForm.township.trim() === '') {
      errors.township = [t('townshipRequired')];
    }
    if (fullAddress === '') {
      errors.full_address = [t('fullAddressRequired')];
    }

    if (Object.keys(errors).length > 0) {
      setAddressErrors(errors);
      return;
    }

    setAddressSaving(true);
    const input = formToAddressInput(addressForm);
    const response =
      editingAddressId === null
        ? await createCustomerAddress(input)
        : await updateCustomerAddress(editingAddressId, input);

    setAddressSaving(false);

    if (response.success) {
      await refreshAddresses();
      closeAddressForm();
      showToast({ title: t('addressSaved') });
    } else {
      setAddressErrors(response.errors ?? {});
      showToast({
        tone: 'error',
        title: t('addressSaveFailed'),
        description: response.message,
      });
    }
  };

  const handleDeleteAddress = async (address: CustomerAddress) => {
    if (!window.confirm(t('addressDeleteConfirm'))) return;

    setBusyAddressId(address.id);
    const response = await deleteCustomerAddress(address.id);
    setBusyAddressId(null);

    if (response.success) {
      await refreshAddresses();
      if (editingAddressId === address.id) closeAddressForm();
      showToast({ title: t('addressDeleted') });
    } else {
      showToast({
        tone: 'error',
        title: t('addressDeleteFailed'),
        description: response.message,
      });
    }
  };

  const handleMakeDefault = async (address: CustomerAddress) => {
    setBusyAddressId(address.id);
    const response = await updateCustomerAddress(address.id, {
      contact_name: address.contact_name,
      phone: address.phone,
      city: address.city,
      township: address.township ?? '',
      ward: address.ward ?? '',
      street: address.street ?? '',
      building_no: address.building_no ?? '',
      landmark: address.landmark ?? '',
      full_address: address.full_address,
      is_default: true,
    });
    setBusyAddressId(null);

    if (response.success) {
      await refreshAddresses();
    } else {
      showToast({
        tone: 'error',
        title: t('addressDefaultFailed'),
        description: response.message,
      });
    }
  };

  const header = (
    <PageHeader title={t('profileTitle')} description={t('profileDescription')} />
  );

  if (isLoading && profile === null) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingPanel label={t('loadingProfile')} />
      </div>
    );
  }

  if (loadError && profile === null) {
    return (
      <div className="space-y-6">
        {header}
        <div className="rounded-lg border border-red-200 bg-red-50 p-6" role="alert">
          <h2 className="text-lg font-semibold text-red-800">{t('profileUnavailable')}</h2>
          <p className="mt-1 text-sm text-red-700">{loadError}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setReloadToken((token) => token + 1)}
              className={primaryButtonClass}
            >
              {t('tryAgain')}
            </button>
            {needsLogin ? (
              <Link to="/login" className="text-sm font-semibold text-primary hover:text-primary-hover">
                {t('goToLogin')}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  const memberSince = profile ? formatLocalDate(profile.created_at, locale) : null;
  const initial = (profile?.name ?? user?.name ?? '').trim().charAt(0).toUpperCase();
  const addressRows = addresses ?? [];

  return (
    <div className="space-y-6">
      {header}

      {/* Identity summary */}
      <section className="glass-panel overflow-hidden">
        <div
          aria-hidden="true"
          className="h-0.5 w-full bg-gradient-to-r from-sky-400 via-amber-300 to-violet-400"
        />
        <div className="flex flex-wrap items-center gap-4 p-5">
          <span
            aria-hidden="true"
            className="flex h-16 w-16 flex-none items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 via-blue-950 to-cyan-800 text-2xl font-bold text-white shadow-lg ring-1 ring-white/20"
          >
            {initial || '?'}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold text-ink">{profile?.name}</h2>
            <p className="truncate text-sm text-muted">{profile?.email ?? t('noEmail')}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {profile ? <StatusBadge status={profile.status.toUpperCase()} /> : null}
              <span className="inline-flex items-center rounded-full bg-paper px-2.5 py-1 text-xs font-medium text-muted ring-1 ring-inset ring-line/40">
                {t(profile?.customer_type === 'business' ? 'business' : 'individual')}
              </span>
              {memberSince ? (
                <span className="text-xs text-subtle">{t('memberSince', { date: memberSince })}</span>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* Profile details */}
        <section className="glass-panel overflow-hidden">
          <div className="border-b border-slate-200/60 px-5 py-4">
            <h2 className="text-base font-semibold text-ink">{t('profileDetails')}</h2>
            <p className="mt-1 text-sm text-muted">{t('profileDetailsHint')}</p>
          </div>
          <form onSubmit={handleProfileSubmit} className="space-y-4 p-5">
            <Field label={t('fullName')} htmlFor="profile-name" required error={profileErrors.name}>
              <input
                id="profile-name"
                type="text"
                value={profileForm.name}
                onChange={(event) =>
                  setProfileForm((prev) => ({ ...prev, name: event.target.value }))
                }
                className={inputClass(Boolean(profileErrors.name))}
                autoComplete="name"
                required
              />
            </Field>

            <Field label={t('companyNameOptional')} htmlFor="profile-company" error={profileErrors.company_name}>
              <input
                id="profile-company"
                type="text"
                value={profileForm.company_name}
                onChange={(event) =>
                  setProfileForm((prev) => ({ ...prev, company_name: event.target.value }))
                }
                className={inputClass(Boolean(profileErrors.company_name))}
                autoComplete="organization"
              />
            </Field>

            <Field label={t('email')} htmlFor="profile-email" required error={profileErrors.email}>
              <input
                id="profile-email"
                type="email"
                value={profileForm.email}
                onChange={(event) =>
                  setProfileForm((prev) => ({ ...prev, email: event.target.value }))
                }
                className={inputClass(Boolean(profileErrors.email))}
                autoComplete="email"
                inputMode="email"
                required
              />
            </Field>

            <Field
              label={t('phoneNumber')}
              htmlFor="profile-phone"
              hint={t('phoneReadOnlyHint')}
              hintId="profile-phone-hint"
            >
              <input
                id="profile-phone"
                type="text"
                value={profile?.phone ?? ''}
                className={inputClass(false)}
                aria-describedby={joinIds('profile-phone-hint')}
                disabled
              />
            </Field>

            <div className="flex justify-end">
              <button type="submit" className={primaryButtonClass} disabled={profileSaving}>
                {profileSaving ? t('savingProfile') : t('saveProfile')}
              </button>
            </div>
          </form>
        </section>

        {/* Password */}
        <section className="glass-panel overflow-hidden">
          <div className="border-b border-slate-200/60 px-5 py-4">
            <h2 className="text-base font-semibold text-ink">{t('changePassword')}</h2>
            <p className="mt-1 text-sm text-muted">{t('changePasswordHint')}</p>
          </div>
          <form onSubmit={handlePasswordSubmit} className="space-y-4 p-5">
            <Field
              label={t('currentPassword')}
              htmlFor="profile-current-password"
              required
              error={passwordErrors.current_password}
            >
              <input
                id="profile-current-password"
                type="password"
                value={passwordForm.current_password}
                onChange={(event) =>
                  setPasswordForm((prev) => ({ ...prev, current_password: event.target.value }))
                }
                className={inputClass(Boolean(passwordErrors.current_password))}
                autoComplete="current-password"
                required
              />
            </Field>

            <Field
              label={t('newPassword')}
              htmlFor="profile-new-password"
              required
              error={passwordErrors.password}
            >
              <input
                id="profile-new-password"
                type="password"
                value={passwordForm.password}
                onChange={(event) =>
                  setPasswordForm((prev) => ({ ...prev, password: event.target.value }))
                }
                className={inputClass(Boolean(passwordErrors.password))}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </Field>

            <Field
              label={t('confirmNewPassword')}
              htmlFor="profile-confirm-password"
              required
            >
              <input
                id="profile-confirm-password"
                type="password"
                value={passwordForm.password_confirmation}
                onChange={(event) =>
                  setPasswordForm((prev) => ({
                    ...prev,
                    password_confirmation: event.target.value,
                  }))
                }
                className={inputClass(false)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </Field>

            <div className="flex justify-end">
              <button type="submit" className={primaryButtonClass} disabled={passwordSaving}>
                {passwordSaving ? t('updatingPassword') : t('updatePassword')}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Address book */}
      <section className="glass-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-ink">{t('addressBook')}</h2>
            <p className="mt-1 text-sm text-muted">{t('addressBookHint')}</p>
          </div>
          <button
            type="button"
            onClick={openNewAddress}
            className={secondaryButtonClass}
            disabled={addressForm !== null}
          >
            {t('addAddress')}
          </button>
        </div>

        {addressForm ? (
          <form onSubmit={handleAddressSubmit} className="border-b border-slate-200/60 bg-white/60 p-5">
            <h3 className="text-sm font-semibold text-ink">
              {editingAddressId === null ? t('newAddressTitle') : t('editAddressTitle')}
            </h3>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field
                label={t('contactPerson')}
                htmlFor="address-contact"
                required
                error={addressErrors.contact_name}
              >
                <input
                  id="address-contact"
                  type="text"
                  value={addressForm.contact_name}
                  onChange={(event) =>
                    setAddressForm((prev) =>
                      prev ? { ...prev, contact_name: event.target.value } : prev,
                    )
                  }
                  className={inputClass(Boolean(addressErrors.contact_name))}
                  autoComplete="name"
                  required
                />
              </Field>

              <Field
                label={t('addressPhone')}
                htmlFor="address-phone"
                required
                error={addressErrors.phone}
              >
                <input
                  id="address-phone"
                  type="tel"
                  value={addressForm.phone}
                  onChange={(event) =>
                    setAddressForm((prev) =>
                      prev ? { ...prev, phone: event.target.value } : prev,
                    )
                  }
                  className={inputClass(Boolean(addressErrors.phone))}
                  autoComplete="tel"
                  required
                />
              </Field>

              <Field label={t('city')} htmlFor="address-city" required error={addressErrors.city}>
                <input
                  id="address-city"
                  type="text"
                  value={addressForm.city}
                  onChange={(event) =>
                    setAddressForm((prev) =>
                      prev ? { ...prev, city: event.target.value } : prev,
                    )
                  }
                  className={inputClass(Boolean(addressErrors.city))}
                  autoComplete="address-level2"
                  required
                />
              </Field>

              <Field
                label={t('township')}
                htmlFor="address-township"
                required
                error={addressErrors.township}
              >
                <input
                  id="address-township"
                  type="text"
                  value={addressForm.township}
                  onChange={(event) =>
                    setAddressForm((prev) =>
                      prev ? { ...prev, township: event.target.value } : prev,
                    )
                  }
                  className={inputClass(Boolean(addressErrors.township))}
                  required
                />
              </Field>

              <Field label={t('ward')} htmlFor="address-ward">
                <input
                  id="address-ward"
                  type="text"
                  value={addressForm.ward}
                  onChange={(event) =>
                    setAddressForm((prev) =>
                      prev ? { ...prev, ward: event.target.value } : prev,
                    )
                  }
                  className={inputClass(false)}
                />
              </Field>

              <Field label={t('street')} htmlFor="address-street">
                <input
                  id="address-street"
                  type="text"
                  value={addressForm.street}
                  onChange={(event) =>
                    setAddressForm((prev) =>
                      prev ? { ...prev, street: event.target.value } : prev,
                    )
                  }
                  className={inputClass(false)}
                  autoComplete="address-line1"
                />
              </Field>

              <Field label={t('buildingNumber')} htmlFor="address-building">
                <input
                  id="address-building"
                  type="text"
                  value={addressForm.building_no}
                  onChange={(event) =>
                    setAddressForm((prev) =>
                      prev ? { ...prev, building_no: event.target.value } : prev,
                    )
                  }
                  className={inputClass(false)}
                />
              </Field>

              <Field label={t('landmark')} htmlFor="address-landmark">
                <input
                  id="address-landmark"
                  type="text"
                  value={addressForm.landmark}
                  onChange={(event) =>
                    setAddressForm((prev) =>
                      prev ? { ...prev, landmark: event.target.value } : prev,
                    )
                  }
                  className={inputClass(false)}
                />
              </Field>
            </div>

            <div className="mt-4">
              <Field
                label={t('fullAddress')}
                htmlFor="address-full"
                hint={t('fullAddressComposeHint')}
                hintId="address-full-hint"
                error={addressErrors.full_address}
              >
                <textarea
                  id="address-full"
                  rows={3}
                  value={addressForm.full_address}
                  onChange={(event) =>
                    setAddressForm((prev) =>
                      prev ? { ...prev, full_address: event.target.value } : prev,
                    )
                  }
                  className={inputClass(Boolean(addressErrors.full_address))}
                  aria-describedby={joinIds('address-full-hint')}
                />
              </Field>
            </div>

            <label className="mt-4 flex items-center gap-2 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={addressForm.is_default}
                onChange={(event) =>
                  setAddressForm((prev) =>
                    prev ? { ...prev, is_default: event.target.checked } : prev,
                  )
                }
                className="h-4 w-4 rounded border-line text-primary focus:ring-primary"
              />
              {t('addressIsDefault')}
            </label>

            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={closeAddressForm}
                className={secondaryButtonClass}
                disabled={addressSaving}
              >
                {t('cancel')}
              </button>
              <button type="submit" className={primaryButtonClass} disabled={addressSaving}>
                {addressSaving ? t('savingAddress') : t('saveAddressChanges')}
              </button>
            </div>
          </form>
        ) : null}

        {addressRows.length === 0 ? (
          <div className="flex flex-col items-center p-8 text-center">
            <h3 className="text-sm font-semibold text-ink">{t('noAddressesYet')}</h3>
            <p className="mt-1 max-w-md text-sm text-muted">{t('noAddressesHint')}</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200/60">
            {addressRows.map((address) => (
              <li key={address.id} className="flex flex-wrap items-start gap-4 p-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink">{address.contact_name}</p>
                    {address.is_default ? (
                      <span className="inline-flex items-center rounded-full bg-primary-light px-2 py-0.5 text-[11px] font-semibold text-primary ring-1 ring-inset ring-primary/20">
                        {t('defaultAddress')}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-muted">{address.phone}</p>
                  <p className="mt-1 text-sm leading-6 text-ink">{address.full_address}</p>
                </div>
                <div className="flex flex-none flex-wrap items-center gap-2">
                  {!address.is_default ? (
                    <button
                      type="button"
                      onClick={() => handleMakeDefault(address)}
                      className={smallButtonClass}
                      disabled={busyAddressId === address.id}
                    >
                      {t('setDefaultAddress')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => openEditAddress(address)}
                    className={smallButtonClass}
                    disabled={busyAddressId === address.id}
                  >
                    {t('editAddress')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(address)}
                    className={dangerSmallButtonClass}
                    disabled={busyAddressId === address.id}
                  >
                    {t('deleteAddress')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
