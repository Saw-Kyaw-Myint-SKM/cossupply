/**
 * Slim storefront announcement strip that sits directly below the header.
 *
 * The message scrolls like a ticker (two identical copies make the loop
 * seamless) and pauses on hover. Users who ask for reduced motion get a
 * static, horizontally scrollable line instead. Screen readers hear the
 * message once through the visually hidden paragraph.
 */
import { FiZap } from 'react-icons/fi';
import { useI18n } from '../../lib/i18n-context';

/** Repetitions per copy — enough to fill wide screens without excess DOM. */
const REPEATS = 4;

function MarqueeCopy({ text }: { text: string }) {
  return (
    <div className="flex shrink-0 items-center">
      {Array.from({ length: REPEATS }).map((_, index) => (
        <span key={index} className="flex shrink-0 items-center gap-2.5 px-4 sm:px-6">
          <FiZap
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 text-white motion-safe:animate-icon-flash"
          />
          <span className="whitespace-nowrap">{text}</span>
          <span aria-hidden="true" className="text-base leading-none text-white/40">
            •
          </span>
        </span>
      ))}
    </div>
  );
}

export function AnnouncementBar() {
  const { t, locale } = useI18n();
  const text = t('announcementBarText');

  return (
    <section
      role="region"
      aria-label={t('announcementBarLabel')}
      className="sticky top-[55px] z-30 overflow-hidden bg-[linear-gradient(90deg,#007cae_0%,#009edb_52%,#007cae_100%)] text-white shadow-[inset_0_-1px_0_rgba(255,255,255,0.14)]"
    >
      <p className="sr-only">{text}</p>

      {/* Reduced-motion fallback: static text, scrollable if it overflows. */}
      <div
        aria-hidden="true"
        className="hidden items-center justify-center gap-2.5 overflow-x-auto px-4 py-2 text-[11.5px] font-medium leading-relaxed tracking-wide motion-reduce:flex sm:text-xs"
      >
        <FiZap className="h-3.5 w-3.5 shrink-0 text-white motion-safe:animate-icon-flash" />
        <span className="whitespace-nowrap">{text}</span>
      </div>

      {/* Ticker: the duplicate copy keeps the -50% loop seamless. */}
      <div
        key={locale}
        aria-hidden="true"
        className="flex w-max items-center py-2 text-[11.5px] font-medium leading-relaxed tracking-wide hover:[animation-play-state:paused] focus-within:[animation-play-state:paused] motion-safe:animate-marquee motion-reduce:hidden sm:text-xs"
      >
        <MarqueeCopy text={text} />
        <MarqueeCopy text={text} />
      </div>
    </section>
  );
}
