import { Suspense, type ReactNode } from "react";
import { LockIcon, Tick02Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";
import { TargetRoleMeta } from "./target-role-meta";

type StepState = "done" | "current" | "upcoming";

const STEPS = ["Create your account", "Verify your email", "Build your path"] as const;

function stateFor(index: number, current: number): StepState {
  if (index < current) return "done";
  if (index === current) return "current";
  return "upcoming";
}

function StepStone({ index, state, children }: { index: number; state: StepState; children: ReactNode }) {
  // The page's pine is its submit button (One Pine Rule), so the current
  // stone here is raised clay ringed in pine instead of solid pine.
  const material =
    state === "upcoming"
      ? "bg-ground text-ink-2 shadow-clay-press"
      : `bg-raised text-ink shadow-clay-2 ${state === "current" ? "outline-2 outline-pine" : ""}`;
  const well =
    state === "done" ? "bg-pine text-paper" : "text-ink-2 shadow-clay-press" + (state === "current" ? " text-pine-ink" : "");
  return (
    <li
      aria-current={state === "current" ? "step" : undefined}
      className={`relative flex min-h-[72px] items-center gap-3.5 rounded-tile px-[18px] py-3.5 forced-colors:border forced-colors:border-[CanvasText] ${material}`}
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-chip font-bold tabular-nums ${well}`}>
        {state === "done" ? <Icon icon={Tick02Icon} aria-hidden="true" /> : index + 1}
      </span>
      <span className="flex min-w-0 flex-col">{children}</span>
    </li>
  );
}

/**
 * The aside on sign-up and verify: the first stones of the path and the locked
 * interview at its end, so the "earned, not opened" promise is visible while
 * the account is being made. `current` is the 0-based step the page is on.
 */
export function AuthPath({ current }: { current: 0 | 1 }) {
  return (
    <section aria-labelledby="auth-path-title" className="mx-auto w-full max-w-[460px] min-[980px]:mx-0">
      <h2 id="auth-path-title" className="text-[22px] leading-[1.2] font-bold tracking-[-0.015em] text-ink">
        What happens next
      </h2>
      <p className="mt-2 max-w-[44ch] text-[15px] text-ink-2">
        Every path starts with these three stones. The interview is the last one, and it opens only
        when you have done the work before it.
      </p>

      <ol className="relative mt-7 grid gap-4">
        {/* The pressed groove the stones sit in. */}
        <span
          aria-hidden="true"
          className="absolute top-8 bottom-24 left-[24px] w-6 rounded-full bg-sunken shadow-clay-press"
        />
        {STEPS.map((label, index) => {
          const state = stateFor(index, current);
          const meta =
            state === "done" ? "Done" : state === "current" ? "You are here" : index === 1 ? "6-digit code by email" : null;
          return (
            <StepStone key={label} index={index} state={state}>
              <span className="text-[15px] leading-tight font-bold">{label}</span>
              {index === 2 ? (
                <Suspense fallback={<span className="text-[13px] font-medium text-ink-3">From your resume and target role</span>}>
                  <TargetRoleMeta />
                </Suspense>
              ) : meta ? (
                <span className={`text-[13px] font-medium ${state === "upcoming" ? "text-ink-3" : "text-ink-2"}`}>
                  {meta}
                </span>
              ) : null}
            </StepStone>
          );
        })}
        <li className="on-dark relative flex items-center gap-4 rounded-stone bg-pine-deep p-5 text-on-dark shadow-clay-dark forced-colors:border forced-colors:border-[CanvasText]">
          <span className="relative grid size-16 shrink-0 place-items-center rounded-tile bg-stage shadow-[inset_4px_4px_12px_rgb(0_0_0/0.4)]">
            <span className="size-10 rounded-full bg-[radial-gradient(circle_at_32%_30%_in_oklab,#e9fff5,var(--mint)_45%,#3e9c7c)]" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="font-display text-lg leading-tight font-bold tracking-[-0.015em]">Module interview</span>
            <span className="text-[14px] text-on-dark-muted">A live AI mock interview. Opens when your path is done.</span>
          </span>
          <span className="ml-auto grid size-10 shrink-0 place-items-center rounded-[14px] bg-pine-key text-mint shadow-[var(--clay-dark-key)]">
            <Icon icon={LockIcon} aria-label="Locked" />
          </span>
        </li>
      </ol>
    </section>
  );
}
