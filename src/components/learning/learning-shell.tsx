import type { ReactNode } from "react";

import { AppShell, BackLink, LoadingNote } from "@/components/app/app-shell";

/** Roadmap item and task pages share the app frame. */
export function LearningShell({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

export { BackLink };

export function LearningFallback() {
  return (
    <div className="mt-6 grid items-start gap-10 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
      <LoadingNote>Loading…</LoadingNote>
      <div aria-hidden="true" className="flex flex-col gap-8">
        <div className="h-12 w-96 max-w-full rounded-full bg-sunken" />
        <div className="h-48 rounded-paper bg-sunken" />
      </div>
      <div aria-hidden="true" className="h-56 rounded-card bg-sunken" />
    </div>
  );
}
