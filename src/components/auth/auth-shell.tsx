import type { ReactNode } from "react";

import { Logo } from "@/components/brand/logo";

/**
 * Frame for every auth page: the logo, a heading block, the form column and an
 * optional aside (the path preview). Forms sit straight on the sage ground,
 * never inside a clay card, so the pine button is not clay-in-clay.
 */
export function AuthShell({
  title,
  intro,
  children,
  aside,
}: {
  title: string;
  intro: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-[1120px] items-center px-4 pt-6 sm:px-6 sm:pt-8">
        <Logo height={28} />
      </header>
      <main
        className={`mx-auto grid w-full flex-1 items-start gap-x-24 gap-y-14 px-4 pt-10 pb-16 sm:px-6 sm:pt-14 ${
          aside ? "max-w-[1120px] min-[980px]:grid-cols-[minmax(0,440px)_minmax(0,1fr)]" : "max-w-[488px]"
        }`}
      >
        <div className="flex min-w-0 flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h1 className="text-[clamp(2rem,4vw,3rem)] leading-[1.02] font-bold tracking-[-0.03em] text-ink">
              {title}
            </h1>
            <div className="text-strong text-ink-2">{intro}</div>
          </div>
          {children}
        </div>
        {aside ? <div className="min-w-0 min-[980px]:pt-2">{aside}</div> : null}
      </main>
    </div>
  );
}

/** Small skeleton shown while a form reads its URL params on the client. */
export function FormFallback({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-5" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <div className="h-5 w-28 rounded-full bg-sunken" />
          <div className="h-14 rounded-well bg-ground shadow-clay-press" />
        </div>
      ))}
      <div className="h-14 rounded-full bg-ground shadow-clay-press" />
    </div>
  );
}
