"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/roadmap", label: "Roadmap" },
  { href: "/interviews", label: "Interviews" },
] as const;

/**
 * The app's sections (DESIGN.md › Navigation › App) as one pressed groove,
 * the same material as an input well. The section you are in sits in it as a
 * small raised segment; the others are Ink 2 text that darkens on hover, with
 * no lift, so the nav never competes with real buttons. Below 980px the groove
 * spans its own row and the three segments share it equally, so it fits a
 * 320px screen without scrolling.
 *
 * The pathname is request data, so with Cache Components it must sit inside
 * Suspense or it blocks prerendering. The fallback is the same groove with no
 * current segment, so nothing shifts when the highlight streams in.
 */
export function AppNav() {
  return (
    <Suspense fallback={<NavLinks pathname={null} />}>
      <CurrentNav />
    </Suspense>
  );
}

function CurrentNav() {
  return <NavLinks pathname={usePathname()} />;
}

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main">
      <ul className="grid grid-cols-3 gap-1 rounded-full bg-sunken p-1 shadow-[inset_3px_3px_6px_rgb(74_104_90/0.16),inset_-3px_-3px_6px_rgb(255_255_255/0.8)] forced-colors:border forced-colors:border-[CanvasText] min-[980px]:inline-grid min-[980px]:auto-cols-max min-[980px]:grid-flow-col min-[980px]:grid-cols-none">
        {LINKS.map((link) => {
          const current = pathname !== null && (pathname === link.href || pathname.startsWith(`${link.href}/`));
          return (
            <li key={link.href} className="min-w-0">
              <Link
                href={link.href}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-10 items-center justify-center rounded-full px-3 text-meta font-semibold whitespace-nowrap no-underline transition-[color,background-color,box-shadow] duration-150 ease-out min-[980px]:px-5 min-[980px]:text-ui ${
                  current
                    ? "bg-raised text-ink shadow-[3px_3px_6px_rgb(74_104_90/0.18),-3px_-3px_6px_rgb(255_255_255/0.9)] forced-colors:border forced-colors:border-[Highlight]"
                    : "text-ink-2 hover:text-ink"
                }`}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
