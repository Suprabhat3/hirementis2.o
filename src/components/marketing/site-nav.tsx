import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";

import { AccountMenu } from "@/components/account/account-menu";
import { Logo } from "@/components/brand/logo";
import { LevelPill, StreakPill } from "@/components/gamification/pills";
import { Icon } from "@/components/ui/icon";
import { readSession } from "@/modules/auth/session";
import { loadStats } from "@/modules/gamification/queries";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

/**
 * Floating raised pill nav (DESIGN.md › Navigation › Marketing).
 * The bar is the one piece of clay: everything inside it is flat (no clay on
 * clay), and the hero owns the one pine button.
 * Signed out: Free ATS check (the public checker), Sign in and Start free. Signed in: the app's sections, the
 * streak and level, a way back into the app (Dashboard, or Finish setting up)
 * and the account avatar menu.
 * Landing section links (How it works, The interview, Reports) return when
 * those sections are built; until then the nav only links to pages that exist.
 */
export function SiteNav() {
  return (
    <header className="sticky top-4 z-10 mx-4 mt-4">
      <div className="mx-auto flex max-w-[1344px] items-center gap-2 rounded-full bg-raised py-2 pr-2 pl-5 shadow-clay-1 forced-colors:border forced-colors:border-[CanvasText] sm:gap-3">
        <Logo height={28} collapse />
        {/* The session is per request; the rest of the page stays static. */}
        <Suspense fallback={<div className="ml-auto h-12 w-[176px]" aria-hidden="true" />}>
          <NavActions />
        </Suspense>
      </div>
    </header>
  );
}

/** Quiet text link inside the bar: Ink 2, darkens on a Ground wash. */
const NAV_LINK =
  "inline-flex min-h-11 items-center rounded-full px-2.5 text-ui font-semibold text-ink-2 no-underline sm:px-3.5 transition-colors hover:bg-ground hover:text-ink";

/** The bar's call to action: flat Mint Wash with Pine Ink, a shade deeper on hover. */
const NAV_CTA =
  "inline-flex min-h-11 items-center gap-2 rounded-full bg-mint-wash px-4 text-ui font-bold text-pine-ink no-underline transition-colors hover:bg-mint/45 forced-colors:border forced-colors:border-[CanvasText]";

const APP_SECTIONS = [
  { href: "/roadmap", label: "Roadmap" },
  { href: "/interviews", label: "Interviews" },
] as const;

async function NavActions() {
  const session = await readSession(new Headers(await headers()));

  if (!session) {
    return (
      <>
        <nav aria-label="Main" className="ml-auto flex items-center">
          <Link href="/ats-checker" className={NAV_LINK}>
            <span className="sm:hidden">ATS check</span>
            <span className="hidden sm:inline">Free ATS check</span>
          </Link>
          <Link href="/sign-in" className={NAV_LINK}>
            Sign in
          </Link>
        </nav>
        <Link href="/sign-up" className={NAV_CTA}>
          Start free
        </Link>
      </>
    );
  }

  const onboarded = session.user.onboardingStep >= ONBOARDING_COMPLETE;
  const stats = onboarded ? await loadStats(session.user.id) : null;
  return (
    <>
      {onboarded ? (
        // Dashboard is the call to action, so the nav lists the other sections.
        <nav aria-label="Main" className="ml-4 hidden min-[980px]:block">
          <ul className="flex items-center gap-1">
            {APP_SECTIONS.map((section) => (
              <li key={section.href}>
                <Link href={section.href} className={NAV_LINK}>
                  {section.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        {stats && (stats.totalXp || stats.streak) ? (
          // Earned status, not a control.
          <p className="hidden items-center gap-2 sm:flex">
            <span className="sr-only">Your progress: </span>
            <StreakPill streak={stats.streak} compact flat />
            <span className="hidden lg:inline-flex">
              <LevelPill level={stats.level} compact flat />
            </span>
          </p>
        ) : null}
        <Link href={onboarded ? "/dashboard" : "/onboarding"} className={NAV_CTA}>
          <span className="sm:hidden">{onboarded ? "Dashboard" : "Set up"}</span>
          <span className="hidden sm:inline">{onboarded ? "Go to dashboard" : "Finish setting up"}</span>
          <Icon icon={ArrowRight02Icon} size={18} aria-hidden="true" />
        </Link>
        <AccountMenu
          name={session.user.name}
          email={session.user.email}
          image={session.user.image ?? null}
          onboarded={onboarded}
          flat
        />
      </div>
    </>
  );
}
