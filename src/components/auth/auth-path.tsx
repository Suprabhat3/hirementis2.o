import { Suspense, type ReactNode } from "react";
import { Tick02Icon } from "@hugeicons/core-free-icons";

import { Illustration } from "@/components/art/illustration";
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
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_8rem] sm:gap-4">
        <div>
          <h2 id="auth-path-title" className="text-[22px] leading-[1.2] font-bold tracking-[-0.015em] text-ink">
            What happens next
          </h2>
          <p className="mt-2 text-[15px] text-ink-2">
            Every path starts with these three stones. The interview is the last one, and it opens only
            when you have done the work before it.
          </p>
        </div>
        <Illustration name="auth-path-start" loading="lazy" />
      </div>

      <ol className="relative mt-7 grid gap-4 before:absolute before:top-8 before:bottom-24 before:left-6 before:w-6 before:rounded-full before:bg-sunken before:shadow-clay-press">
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
          <span className="w-20 shrink-0 sm:w-24">
            <Illustration name="interview-stage" loading="lazy" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="font-display text-lg leading-tight font-bold tracking-[-0.015em]">Module interview</span>
            <span className="text-[14px] text-on-dark-muted">A live AI mock interview. Opens when your path is done.</span>
          </span>
        </li>
      </ol>
    </section>
  );
}
