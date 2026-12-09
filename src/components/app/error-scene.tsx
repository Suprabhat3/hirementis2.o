import type { ReactNode } from "react";

import { Illustration } from "@/components/art/illustration";
import type { ArtName } from "@/components/art/manifest";
import { Logo } from "@/components/brand/logo";

/**
 * The frame for "page not found" and "something went wrong": the logo, then
 * the words and the way back on the left, the state's illustration on the
 * right from 980px (above the words on phones, smaller). Works in server and
 * client components (no request APIs), so error boundaries can use it.
 */
export function ErrorScene({
  art,
  title,
  children,
  actions,
}: {
  art: ArtName;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1280px] flex-col px-4 sm:px-6">
      <header className="pt-6 sm:pt-8">
        <Logo height={28} collapse />
      </header>
      <main className="grid flex-1 content-center items-center gap-8 py-12 min-[980px]:grid-cols-[minmax(0,560px)_minmax(0,1fr)] min-[980px]:gap-16">
        <Illustration name={art} className="order-first mx-auto w-full max-w-[220px] min-[980px]:order-last min-[980px]:max-w-[400px]" />
        <div className="flex flex-col items-start">
          <h1 className="text-[clamp(2rem,4vw,3rem)] leading-[1.04] font-bold tracking-[-0.03em] text-ink">{title}</h1>
          <div className="mt-3 max-w-[52ch] text-strong text-ink-2">{children}</div>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">{actions}</div>
        </div>
      </main>
    </div>
  );
}
