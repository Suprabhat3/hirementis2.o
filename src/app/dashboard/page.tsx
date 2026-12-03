import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import { readSession } from "@/modules/auth/session";

import { SignOutButton } from "./sign-out-button";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * Placeholder landing after sign-in, so the auth flow can be tested end to
 * end. src/proxy.ts guards this route. Replace with the real dashboard.
 */
export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1120px] flex-col px-4 sm:px-6">
      <header className="flex items-center justify-between gap-4 pt-6 sm:pt-8">
        <Logo height={28} collapse />
        <SignOutButton />
      </header>
      <main className="flex flex-1 flex-col gap-4 pt-14 pb-16">
        <Suspense fallback={<div className="h-12 w-72 rounded-full bg-sunken" aria-hidden="true" />}>
          <Welcome searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Welcome({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  const session = await readSession(new Headers(await headers()));
  const { role } = await searchParams;
  const targetRole = typeof role === "string" ? role.trim().slice(0, 80) : null;
  const firstName = session?.user.name.split(" ")[0];

  return (
    <>
      <h1 className="text-[clamp(2rem,4vw,3rem)] leading-[1.02] font-bold tracking-[-0.03em] text-ink">
        {firstName ? `You’re in, ${firstName}.` : "You’re in."}
      </h1>
      <p className="max-w-[60ch] text-[17px] text-ink-2">
        Signed in as <strong className="font-semibold text-ink">{session?.user.email}</strong>.
        {targetRole ? (
          <>
            {" "}
            Your target role: <strong className="font-semibold text-ink">{targetRole}</strong>.
          </>
        ) : null}{" "}
        The dashboard and your path come next.
      </p>
    </>
  );
}
