"use client";

import { useEffect, useId, useRef } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";

import "./unsaved-changes.css";

/*
 * Asks before leaving a form with unsaved changes.
 * - In-app links (step stones, "Back to …", the logo): a click on any
 *   same-site link is caught before Next's <Link> handles it, and a modal
 *   <dialog> asks "Leave without saving?". Leaving continues to that link.
 * - Reload, closing the tab, or typing a new address: the browser's own
 *   beforeunload prompt (browsers don't allow custom text there).
 * Submitting the form itself isn't a link click, so saving never asks.
 * Browser Back inside the app isn't caught: Next gives no way to cancel it.
 */
export function UnsavedChangesGuard({ dirty }: { dirty: boolean }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pendingHref = useRef<string | null>(null);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    if (!dirty) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };

    // Capture phase on document runs before React's own listeners on the
    // app root, so stopping here keeps <Link> from navigating.
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const url = new URL(link.href, window.location.href);
      // Other sites are left to beforeunload; same-page anchors don't leave.
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      event.preventDefault();
      event.stopPropagation();
      pendingHref.current = url.pathname + url.search + url.hash;
      dialogRef.current?.showModal();
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  function onClose() {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Esc and the back gesture close with no value: that means "keep editing".
    const choice = dialog.returnValue;
    dialog.returnValue = "";
    const href = pendingHref.current;
    pendingHref.current = null;
    if (choice === "leave" && href) router.push(href);
  }

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} aria-describedby={bodyId} onClose={onClose} className="hm-leave-dialog">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-well bg-copper-wash text-copper-ink">
          <Icon icon={AlertCircleIcon} size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 id={titleId} className="text-[22px] leading-tight font-bold tracking-[-0.015em] text-ink">
            Leave without saving?
          </h1>
          <p id={bodyId} className="mt-2 text-[16px] leading-relaxed text-ink-2">
            You’ve changed things on this page that aren’t saved yet. If you leave now, those changes are lost.
          </p>
        </div>
      </div>
      <form method="dialog" className="mt-7 flex flex-col gap-3 sm:flex-row-reverse">
        {/* The safe choice is focused first and is the page's one pine. */}
        <button type="submit" value="stay" autoFocus className="btn btn-pine sm:flex-1">
          Keep editing
        </button>
        <button type="submit" value="leave" className="btn btn-clay">
          Leave without saving
        </button>
      </form>
    </dialog>
  );
}
