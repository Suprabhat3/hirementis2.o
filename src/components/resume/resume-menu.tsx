"use client";

import { Add01Icon, ArrowDown01Icon, CheckListIcon, File01Icon, Files01Icon } from "@hugeicons/core-free-icons";
import Link from "next/link";
import { useId, useRef } from "react";

import { Icon } from "@/components/ui/icon";

// The same paper popover and pressed-while-open trigger as the account menu.
import "@/components/account/account-menu.css";

/*
 * The header's Resume menu (docs/RESUME_BUILDER_PLAN.md § 14.1): quick ways
 * into the resume builder from any app page. Like the account menu, it's a
 * short list of places, so it's navigation in a native popover (Esc, light
 * dismiss and focus return for free), not an ARIA menu.
 */
export function ResumeMenu({ latest }: { latest: { id: string; title: string } | null }) {
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const close = () => menuRef.current?.hidePopover();

  const item = "flex min-h-11 w-full items-center gap-3 rounded-chip px-3 text-left text-ui font-semibold text-ink no-underline transition-colors hover:bg-mint-wash";

  return (
    <>
      <button
        type="button"
        popoverTarget={menuId}
        className="hm-account-trigger clay-lift flex min-h-12 items-center gap-2 rounded-full bg-raised py-1.5 pr-3 pl-4 text-ui font-semibold text-ink shadow-clay-1 forced-colors:border forced-colors:border-[CanvasText]"
      >
        Resume
        <Icon icon={ArrowDown01Icon} size={16} className="text-ink-2" aria-hidden="true" />
      </button>

      <div ref={menuRef} id={menuId} popover="auto" className="hm-account-menu">
        <nav aria-label="Resume" className="py-0.5">
          <ul className="flex flex-col">
            <li>
              <Link href="/resumes?new=1" onClick={close} className={item}>
                <Icon icon={Add01Icon} size={20} className="text-pine-ink" aria-hidden="true" />
                New resume
              </Link>
            </li>
            <li>
              <Link href={latest ? `/resumes/${latest.id}?panel=ats` : "/ats-checker"} onClick={close} className={item}>
                <Icon icon={CheckListIcon} size={20} className="text-pine-ink" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block">Check ATS score</span>
                  {latest ? <span className="block truncate text-meta font-medium text-ink-3">{latest.title}</span> : null}
                </span>
              </Link>
            </li>
            {latest ? (
              <li>
                <Link href={`/resumes/${latest.id}`} onClick={close} className={item}>
                  <Icon icon={File01Icon} size={20} className="text-pine-ink" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block">Open latest resume</span>
                    <span className="block truncate text-meta font-medium text-ink-3">{latest.title}</span>
                  </span>
                </Link>
              </li>
            ) : null}
          </ul>
        </nav>
        <hr className="mx-1 my-1 border-line" />
        <Link href="/resumes" onClick={close} className={`${item} text-ink-2 hover:bg-paper-tint hover:text-ink`}>
          <Icon icon={Files01Icon} size={20} aria-hidden="true" />
          All resumes
        </Link>
      </div>
    </>
  );
}
