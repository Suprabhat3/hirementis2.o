"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowLeft02Icon, ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "./icon";

export function useGuide() {
  const [page, setPage] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  function go(index: number) {
    setPage(index);
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }
  return { page, go, heading };
}

export function GuidedPanel({
  guide,
  labels,
  children,
  next,
  status,
  disabled,
  action,
}: {
  guide: ReturnType<typeof useGuide>;
  labels: string[];
  children: ReactNode;
  next?: string;
  status?: string;
  disabled?: boolean;
  action?: ReactNode;
}) {
  const { page, go, heading } = guide;
  return (
    <section className="min-w-0 rounded-card bg-paper shadow-paper forced-colors:border">
      <div className="rounded-t-card bg-pine px-5 py-5 text-white sm:px-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 ref={heading} tabIndex={-1} aria-live="polite" className="scroll-mt-36 text-lede font-bold">
            {labels[page]}
          </h2>
          <span className="text-ui tabular-nums">{status ?? `Step ${page + 1} of ${labels.length}`}</span>
        </div>
        <div className="mt-3 flex gap-1" aria-hidden="true">
          {labels.map((label, i) => (
            <span
              key={i}
              className={`h-2 flex-1 rounded-full ${i === page ? "bg-white" : i < page ? "bg-mint" : "bg-pine-deep"}`}
            />
          ))}
        </div>
      </div>
      <div className="space-y-5 p-5 sm:p-7">
        {children}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          {page > 0 && (
            <button
              type="button"
              disabled={disabled}
              className="quiet-link flex min-h-11 cursor-pointer items-center gap-2"
              onClick={() => go(page - 1)}
            >
              <Icon icon={ArrowLeft02Icon} size={18} /> Previous
            </button>
          )}
          <div className="ml-auto">
            {action ??
              (page < labels.length - 1 && (
                <button type="button" className="btn btn-pine" disabled={disabled} onClick={() => go(page + 1)}>
                  {next ?? "Continue"} <Icon icon={ArrowRight02Icon} />
                </button>
              ))}
          </div>
        </div>
      </div>
    </section>
  );
}
