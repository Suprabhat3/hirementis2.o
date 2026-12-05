import { ArrowLeft02Icon } from "@hugeicons/core-free-icons";
import Link from "next/link";
import type { ReactNode } from "react";

import { AppHeader } from "@/components/app/app-header";
import { Icon } from "@/components/ui/icon";

export function LearningShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1120px] flex-col px-4 sm:px-6">
      <AppHeader />
      <main className="flex flex-1 flex-col pt-8 pb-20 sm:pt-10">{children}</main>
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="quiet-link inline-flex min-h-11 items-center gap-1.5 self-start">
      <Icon icon={ArrowLeft02Icon} size={18} aria-hidden="true" />
      {children}
    </Link>
  );
}

export function LearningFallback() {
  return (
    <div aria-hidden="true" className="mt-6 flex max-w-[760px] flex-col gap-8">
      <div className="h-12 w-96 max-w-full rounded-full bg-sunken" />
      <div className="h-48 rounded-paper bg-sunken" />
    </div>
  );
}
