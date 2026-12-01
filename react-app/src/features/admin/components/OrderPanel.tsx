/**
 * Shared card shell for the admin order workspace.
 *
 * Every panel on the order detail page — items, supplier confirmation,
 * delivery, payment, history, customer, documents — uses the same header
 * rhythm so the page scans as one document instead of a pile of unrelated
 * cards. The tone only tints the icon tile; the card itself stays quiet.
 */
import { useId, type ReactNode } from 'react';

export type OrderPanelTone = 'sky' | 'emerald' | 'amber' | 'violet' | 'slate';

const TONE_CLASSES: Record<OrderPanelTone, string> = {
  sky: 'bg-sky-50 text-sky-700 ring-sky-200/70',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200/70',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200/70',
  slate: 'bg-slate-50 text-slate-600 ring-slate-200/70',
};

interface OrderPanelProps {
  icon: ReactNode;
  title: string;
  /** One plain sentence explaining what the panel is for. */
  hint?: string;
  /** Small contextual value shown at the top-right of the header. */
  meta?: ReactNode;
  tone?: OrderPanelTone;
  id?: string;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

export function OrderPanel({
  icon,
  title,
  hint,
  meta,
  tone = 'slate',
  id,
  className = '',
  bodyClassName = 'px-5 py-5',
  children,
}: OrderPanelProps) {
  const headingId = useId();

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={`overflow-hidden rounded-2xl border border-line/60 bg-plate shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-22px_rgba(15,23,42,0.22)] ${className}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-line/50 px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className={`flex h-9 w-9 flex-none items-center justify-center rounded-xl ring-1 ring-inset ${TONE_CLASSES[tone]}`}
          >
            {icon}
          </span>

          <div className="min-w-0">
            <h2 id={headingId} className="text-[15px] font-semibold leading-snug text-ink">
              {title}
            </h2>
            {hint ? (
              <p className="mt-0.5 max-w-[60ch] text-xs leading-relaxed text-muted">{hint}</p>
            ) : null}
          </div>
        </div>

        {meta ? <div className="flex-none text-right">{meta}</div> : null}
      </header>

      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/** Neutral empty state used inside a panel. */
export function PanelNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-line/70 bg-paper/60 px-4 py-3 text-sm leading-relaxed text-muted">
      {children}
    </p>
  );
}
