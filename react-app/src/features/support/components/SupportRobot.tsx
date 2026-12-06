import { useId } from 'react';

/**
 * The assistant's face: a friendly robot drawn inline so the eyes can blink,
 * the antenna can pulse and the whole head can float. The animation is CSS
 * only and stops for `prefers-reduced-motion`.
 */
export function SupportRobot({ className = '' }: { className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const headId = `support-robot-head-${uid}`;

  return (
    <svg
      viewBox="0 0 48 48"
      role="presentation"
      aria-hidden="true"
      className={`support-robot ${className}`}
      fill="none"
    >
      <defs>
        <linearGradient id={headId} x1="12" y1="12" x2="38" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#d9f3ff" />
        </linearGradient>
      </defs>

      {/* Antenna */}
      <path d="M24 9.5v3.5" stroke="#eaffff" strokeWidth="2" strokeLinecap="round" />
      <circle className="support-robot-antenna" cx="24" cy="7.2" r="2.4" fill="#7df3ff" />

      {/* Ears */}
      <rect x="6.5" y="22" width="3.6" height="8" rx="1.8" fill="#eaffff" opacity=".9" />
      <rect x="37.9" y="22" width="3.6" height="8" rx="1.8" fill="#eaffff" opacity=".9" />

      {/* Head */}
      <rect x="10" y="13" width="28" height="24.5" rx="9.5" fill={`url(#${headId})`} />
      <rect x="10" y="13" width="28" height="24.5" rx="9.5" stroke="#ffffff" strokeOpacity=".6" />

      {/* Eyes */}
      <rect className="support-robot-eye" x="17" y="22.4" width="4.6" height="6.2" rx="2.3" fill="#0b3d5c" />
      <rect className="support-robot-eye" x="26.4" y="22.4" width="4.6" height="6.2" rx="2.3" fill="#0b3d5c" />

      {/* Smile */}
      <path
        d="M19.6 32.2c1.4 1.7 2.9 2.5 4.4 2.5s3-.8 4.4-2.5"
        stroke="#0b3d5c"
        strokeWidth="1.7"
        strokeLinecap="round"
        opacity=".8"
      />
    </svg>
  );
}
