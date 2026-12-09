import { Fire03Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";

/** Streak pill (DESIGN.md › Progress and rewards): Amber Wash, flame and words, raised. */
export function StreakPill({ streak, freezes, earn = false, compact = false, flat = false }: {
  streak: number;
  freezes?: number;
  earn?: boolean;
  compact?: boolean;
  /** Inside a raised surface (the marketing nav): no clay of its own. */
  flat?: boolean;
}) {
  const label = streak === 1 ? "1-day streak" : `${streak}-day streak`;
  return (
    <span className={`clay-pill bg-amber-wash text-amber-ink tabular-nums ${compact ? "min-h-9 px-3 text-label" : ""} ${flat ? "shadow-none" : ""} ${earn ? "earn" : ""}`}>
      <Icon icon={Fire03Icon} size={compact ? 16 : 18} />
      {streak ? label : "No streak yet"}
      {freezes ? <span className="font-semibold">· {freezes === 1 ? "1 freeze" : `${freezes} freezes`}</span> : null}
    </span>
  );
}

/** Level pill: Mint Wash with Pine Ink. */
export function LevelPill({ level, suffix, earn = false, compact = false, flat = false }: {
  level: number;
  suffix?: string;
  earn?: boolean;
  compact?: boolean;
  /** Inside a raised surface (the marketing nav): no clay of its own. */
  flat?: boolean;
}) {
  return (
    <span className={`clay-pill bg-mint-wash text-pine-ink tabular-nums ${compact ? "min-h-9 px-3 text-label" : ""} ${flat ? "shadow-none" : ""} ${earn ? "earn" : ""}`}>
      Level {level}{suffix ? ` ${suffix}` : ""}
    </span>
  );
}

/** A pressed track with a pine fill and its numbers in words. */
export function ProgressBar({ value, max, label, valueText }: { value: number; max: number; label: string; valueText: string }) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      className="h-2.5 w-full overflow-hidden rounded-full bg-sunken shadow-clay-press"
    >
      <div className="h-full rounded-full bg-pine" style={{ width: `${ratio * 100}%` }} />
    </div>
  );
}
