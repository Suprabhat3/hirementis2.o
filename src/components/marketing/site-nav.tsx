import Link from "next/link";

import { Logo } from "@/components/brand/logo";

/**
 * Floating raised pill nav (DESIGN.md › Navigation › Marketing).
 * The CTA is secondary clay because the hero owns the one pine button.
 * Section links (How it works, The interview, Reports) return when those
 * sections are built; until then the nav only links to pages that exist.
 */
export function SiteNav() {
  return (
    <header className="sticky top-4 z-10 mx-4 mt-4">
      <div className="mx-auto flex max-w-[1344px] items-center gap-4 rounded-full bg-raised py-2 pr-2 pl-5 shadow-clay-1 forced-colors:border forced-colors:border-[CanvasText] sm:gap-7">
        <span className="mr-auto">
          <Logo height={28} collapse />
        </span>
        <nav aria-label="Account">
          <Link
            href="/sign-in"
            className="inline-flex min-h-11 items-center px-2 text-[15px] font-semibold text-ink-2 no-underline hover:text-ink"
          >
            Sign in
          </Link>
        </nav>
        <Link href="/sign-up" className="btn btn-clay">
          Start free
        </Link>
      </div>
    </header>
  );
}
