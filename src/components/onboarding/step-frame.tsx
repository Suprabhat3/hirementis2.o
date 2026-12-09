import type { ReactNode } from "react";

/**
 * One onboarding step: a headline, a one-line intro, the step's content on the
 * sage ground, and its illustration beside it from 980px. Below 980px the
 * illustration is left out so the form starts on the first screen.
 */
export function StepFrame({
  title,
  intro,
  art,
  wide = false,
  children,
}: {
  title: ReactNode;
  intro: ReactNode;
  art?: ReactNode;
  /** Wide steps (review) use the full width and put the art above the content. */
  wide?: boolean;
  children: ReactNode;
}) {
  const heading = (
    <>
      <h1 className="text-[clamp(2rem,4vw,3rem)] leading-[1.02] font-bold tracking-[-0.03em] text-ink">{title}</h1>
      <div className="mt-3 max-w-[56ch] text-strong text-ink-2">{intro}</div>
    </>
  );

  if (wide) {
    return (
      <div className="mx-auto w-full max-w-[880px]">
        <div className="flex items-center justify-between gap-8">
          <div>{heading}</div>
          {art ? <div className="hidden w-[200px] shrink-0 min-[980px]:block">{art}</div> : null}
        </div>
        <div className="mt-10">{children}</div>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-12 min-[980px]:grid-cols-[minmax(0,520px)_minmax(0,1fr)] min-[980px]:gap-16">
      <div>
        {heading}
        <div className="mt-10">{children}</div>
      </div>
      {art ? <div className="hidden justify-center pt-8 min-[980px]:flex">{art}</div> : null}
    </div>
  );
}
