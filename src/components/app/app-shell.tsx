import { ArrowLeft02Icon } from "@hugeicons/core-free-icons";
import Link from "next/link";
import type { ReactNode } from "react";

import { Icon } from "@/components/ui/icon";

import { AppHeader } from "./app-header";

/**
 * The signed-in app's page frame (DESIGN.md › Layout): content up to 1280px,
 * 24px gutters (16px on phones), the app header, and one <main>.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1280px] flex-col px-4 sm:px-6">
      <AppHeader />
      <main className="flex flex-1 flex-col pt-8 pb-20 sm:pt-10">{children}</main>
    </div>
  );
}

/** "Back to …": a quiet link with a leading arrow, 44px tall. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="quiet-link inline-flex min-h-11 items-center gap-1.5 self-start text-ui">
      <Icon icon={ArrowLeft02Icon} size={18} aria-hidden="true" />
      {children}
    </Link>
  );
}

/** Page title style shared by app pages (DESIGN.md › Headline). */
export const HEADLINE = "text-[clamp(2rem,4vw,3rem)] leading-[1.04] font-bold tracking-[-0.03em] text-ink";

/**
 * A loading placeholder: the shapes are decorative, the sentence is for
 * screen readers so a slow load isn't silent.
 */
export function LoadingNote({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="sr-only">
      {children}
    </p>
  );
}
