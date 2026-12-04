import flagEnglish from '../../assets/flag-english.png';
import flagMyanmar from '../../assets/flag-myanmar.png';
import { useI18n } from '../../lib/i18n-context';

interface LanguageSwitcherProps {
  className?: string;
  /** Visibility classes for the visible language name. */
  labelClassName?: string;
}

/**
 * Shared, keyboard-accessible locale control for storefront and role areas.
 *
 * The button shows the language it will switch *to* — in English it shows the
 * Myanmar flag and "မြန်မာ", so one tap changes the whole UI to Myanmar. The
 * starting flag image is decorative once the label collapses to an icon, so an
 * `aria-label` carries the action for screen readers.
 */
export function LanguageSwitcher({
  className = '',
  labelClassName = 'hidden text-xs font-semibold text-ink sm:inline',
}: LanguageSwitcherProps) {
  const { locale, setLocale, t } = useI18n();
  const nextLocale = locale === 'en' ? 'my' : 'en';
  const nextName = nextLocale === 'en' ? t('english') : t('myanmar');
  const nextFlag = nextLocale === 'en' ? flagEnglish : flagMyanmar;
  const nextFlagAlt =
    nextLocale === 'en' ? t('languageFlagEnglish') : t('languageFlagMyanmar');

  return (
    <button
      type="button"
      onClick={() => setLocale(nextLocale)}
      className={`relative inline-flex h-8 items-center gap-1.5 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-white px-2 shadow-sm hover:border-gray-300 hover:shadow active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-safe:transition-all ${className}`}
      aria-label={`${t('switchLanguage')}: ${nextName}`}
      title={`${t('switchLanguage')}: ${nextName}`}
    >
      <img
        src={nextFlag}
        alt={nextFlagAlt}
        className="h-5 w-6 rounded-sm object-cover"
      />
      <span className={labelClassName}>{nextName}</span>
    </button>
  );
}
