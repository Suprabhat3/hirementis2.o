import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthShell, FormFallback } from "@/components/auth/auth-shell";

import { UnsubscribeForm } from "./unsubscribe-form";

export const metadata: Metadata = { title: "Streak reminders", robots: { index: false } };

/** Confirm page for the link in streak reminder emails. Public: the signed token is the proof. */
export default function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  return (
    <AuthShell title="Stop streak reminders?" intro="We email you when a streak is about to end, at most once a day.">
      <Suspense fallback={<FormFallback rows={1} />}>
        <Unsubscribe searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Unsubscribe({ searchParams }: { searchParams: PageProps<"/unsubscribe">["searchParams"] }) {
  const { token } = await searchParams;
  return <UnsubscribeForm token={typeof token === "string" ? token : ""} />;
}
