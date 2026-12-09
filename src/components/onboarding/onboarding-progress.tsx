"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LockIcon, Tick02Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";
import { ONBOARDING_DONE_PATH, ONBOARDING_STEPS } from "@/modules/onboarding/steps";

type StoneState = "current" | "done" | "open" | "locked";

/**
 * The wizard's path: its steps as stones in a pressed groove, ending at the
 * locked path. Every step that can be opened is a link, whichever step you're
 * on: finished steps (pine check) and the next one to do (raised, numbered).
 * Steps further on are flat and locked. The page's pine belongs to its submit
 * button, so the current stone is raised clay ringed in pine
 * (DESIGN.md › Auth pages, the One Pine variant).
 *
 * `finished` is User.onboardingStep. Without it (while the session loads)
 * only the steps before this page count as done.
 */
export function OnboardingProgress({ finished }: { finished?: number }) {
  const pathname = usePathname();
  const current =
    pathname === ONBOARDING_DONE_PATH
      ? ONBOARDING_STEPS.length
      : Math.max(0, ONBOARDING_STEPS.findIndex((step) => pathname.startsWith(step.path)));
  const reached = finished ?? current;

  const stateOf = (index: number): StoneState =>
    index === current ? "current" : index < reached ? "done" : index === reached ? "open" : "locked";

  return (
    <nav aria-label="Onboarding steps" className="w-full min-[980px]:w-auto">
      <ol className="flex items-center gap-2 rounded-section bg-sunken p-2 shadow-clay-press forced-colors:border forced-colors:border-[CanvasText]">
        {ONBOARDING_STEPS.map((step, index) => {
          const state = stateOf(index);
          // A finished step you've come back to keeps its check.
          const checked = index < reached;
          const well = (
            <span
              className={`grid size-8 shrink-0 place-items-center rounded-[10px] text-meta font-bold tabular-nums ${
                checked ? "bg-pine text-paper" : state === "locked" ? "text-ink-3" : "text-pine-ink shadow-clay-press"
              }`}
            >
              {checked ? <Icon icon={Tick02Icon} size={16} aria-hidden="true" /> : index + 1}
            </span>
          );
          const status = checked ? " (done)" : state === "locked" ? " (not yet)" : "";
          const label = (
            <span className={state === "current" ? "min-w-0 truncate" : "sr-only whitespace-nowrap sm:not-sr-only"}>
              {step.label}
              {status ? <span className="sr-only">{status}</span> : null}
            </span>
          );
          // Below 640px only the current stone has a label, so the others drop
          // their right padding and the current label truncates rather than
          // pushing the path past a 360px screen.
          const stone = `flex min-h-12 items-center gap-2.5 rounded-full py-2 pl-2 text-ui font-semibold ${
            state === "locked" ? "text-ink-3" : "bg-raised text-ink shadow-clay-1"
          } ${
            state === "current" ? "min-w-0 flex-1 pr-4 outline-2 -outline-offset-2 outline-pine sm:flex-none" : "pr-2 sm:pr-4"
          } forced-colors:border forced-colors:border-[CanvasText]`;

          return (
            <li key={step.slug} aria-current={state === "current" ? "step" : undefined} className={state === "current" ? "flex min-w-0 flex-1 sm:flex-none" : "flex"}>
              {state === "done" || state === "open" ? (
                <Link href={step.path} className={`${stone} clay-lift`}>
                  {well}
                  {label}
                </Link>
              ) : (
                <span className={stone}>
                  {well}
                  {label}
                </span>
              )}
            </li>
          );
        })}
        <li className="on-dark ml-auto flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-pine-deep py-2 pr-2 pl-2 md:pr-4 text-ui font-semibold text-on-dark shadow-clay-dark forced-colors:border forced-colors:border-[CanvasText]">
          <span className="grid size-8 place-items-center rounded-[10px] bg-pine-key text-mint shadow-[var(--clay-dark-key)]">
            <Icon icon={LockIcon} size={16} aria-hidden="true" />
          </span>
          <span className="sr-only whitespace-nowrap md:not-sr-only">Your path</span>
          <span className="sr-only"> (locked until your path is built)</span>
        </li>
      </ol>
    </nav>
  );
}
