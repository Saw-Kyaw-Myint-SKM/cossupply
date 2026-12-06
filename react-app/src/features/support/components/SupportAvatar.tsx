import { SupportRobot } from './SupportRobot';

/**
 * The assistant's avatar: a gradient orb holding the animated robot face, a
 * soft halo and a tiny AI badge. Reused in the launcher, header, notes, typing
 * indicator and the pre-chat notice so the product reads as one assistant.
 */
const SIZES = {
  sm: { outer: 'h-7 w-7', robot: 'h-[72%] w-[72%]', badge: 'text-[6px] px-[3px] -bottom-0.5 -right-0.5' },
  md: { outer: 'h-9 w-9', robot: 'h-[76%] w-[76%]', badge: 'text-[7px] px-1 -bottom-0.5 -right-0.5' },
  lg: { outer: 'h-10 w-10', robot: 'h-[78%] w-[78%]', badge: 'text-[7px] px-1 -bottom-1 -right-1' },
} as const;

export function SupportAvatar({ size = 'md' }: { size?: keyof typeof SIZES }) {
  const s = SIZES[size];

  return (
    <span
      aria-hidden="true"
      className={`relative grid flex-none place-items-center rounded-full bg-[conic-gradient(from_140deg,#a5f3fc,#c7d2fe,#ddd6fe,#a5f3fc)] p-[2px] shadow-[0_8px_18px_-12px_rgba(49,46,129,0.7)] ${s.outer}`}
    >
      <span className="relative grid h-full w-full place-items-center overflow-hidden rounded-full bg-gradient-to-br from-[#0a86c7] via-[#2f7de0] to-[#5b5ff0]">
        <span className="support-robot-halo absolute inset-[14%] rounded-full bg-cyan-200/40 blur-[3px]" />
        <SupportRobot className={`relative ${s.robot}`} />
      </span>
      <span
        className={`absolute rounded-full bg-white font-bold leading-[1.4] text-primary ring-1 ring-primary/20 ${s.badge}`}
      >
        AI
      </span>
    </span>
  );
}
