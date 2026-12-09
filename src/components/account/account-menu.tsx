"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown01Icon, DashboardSquare01Icon, Logout01Icon, UserEdit01Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";
import { authClient } from "@/lib/auth-client";

import "./account-menu.css";

/*
 * The signed-in avatar and its menu. It's a short list of places plus Sign
 * out, so it behaves as navigation (Tab through it), not an ARIA menu: a
 * native popover gives Esc, light dismiss and focus return for free, and the
 * popover sits right after its trigger so Tab moves straight into it.
 */

type Props = {
  name: string;
  email: string;
  image: string | null;
  /** Onboarding finished: "Edit profile" goes to Review instead of the wizard. */
  onboarded: boolean;
  /** Inside a raised surface (the marketing nav): a flat trigger, so clay never sits on clay. */
  flat?: boolean;
};

function initials(name: string, email: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? email).slice(0, 2);
  return letters.toUpperCase();
}

export function AccountMenu({ name, email, image, onboarded, flat = false }: Props) {
  const router = useRouter();
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const close = () => menuRef.current?.hidePopover();

  async function signOut() {
    setSigningOut(true);
    setSignOutError(false);
    try {
      const result = await authClient.signOut();
      if (result?.error) throw result.error;
      close();
      // Stay on this page; the server re-renders the nav as signed out.
      router.refresh();
    } catch {
      setSignOutError(true);
    } finally {
      setSigningOut(false);
    }
  }

  const item =
    "flex min-h-11 w-full items-center gap-3 rounded-chip px-3 text-left text-ui font-semibold no-underline transition-colors";

  return (
    <>
      <button
        type="button"
        popoverTarget={menuId}
        aria-label={`Account menu for ${name || email}`}
        className={`hm-account-trigger flex min-h-12 items-center gap-1.5 rounded-full p-1.5 pr-3 text-ink-2 ${
          flat
            ? "transition-colors hover:bg-ground hover:text-ink"
            : "clay-lift bg-raised shadow-clay-1 forced-colors:border forced-colors:border-[CanvasText]"
        }`}
      >
        <span className="grid size-9 place-items-center overflow-hidden rounded-full bg-mint-wash text-meta font-bold tracking-[0.02em] text-pine-ink">
          {image && !imageFailed ? (
            // Google profile photos; next/image would need their host allow-listed.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" width={36} height={36} referrerPolicy="no-referrer" className="size-full object-cover" onError={() => setImageFailed(true)} />
          ) : (
            <span aria-hidden="true">{initials(name, email)}</span>
          )}
        </span>
        <Icon icon={ArrowDown01Icon} size={16} aria-hidden="true" />
      </button>

      <div ref={menuRef} id={menuId} popover="auto" className="hm-account-menu">
        <div className="px-3 pt-2 pb-3">
          <p className="truncate font-bold text-ink">{name || "Your account"}</p>
          <p className="truncate text-meta text-ink-3">{email}</p>
        </div>
        <hr className="mx-1 border-line" />
        <nav aria-label="Account" className="py-1.5">
          <ul className="flex flex-col">
            <li>
              <Link href={onboarded ? "/dashboard" : "/onboarding"} onClick={close} className={`${item} text-ink hover:bg-mint-wash`}>
                <Icon icon={DashboardSquare01Icon} size={20} className="text-pine-ink" aria-hidden="true" />
                {onboarded ? "Dashboard" : "Finish setting up"}
              </Link>
            </li>
            {onboarded ? (
              <li>
                <Link href="/onboarding/review" onClick={close} className={`${item} text-ink hover:bg-mint-wash`}>
                  <Icon icon={UserEdit01Icon} size={20} className="text-pine-ink" aria-hidden="true" />
                  Edit profile
                </Link>
              </li>
            ) : null}
          </ul>
        </nav>
        <hr className="mx-1 border-line" />
        <div className="pt-1.5">
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            aria-busy={signingOut || undefined}
            className={`${item} text-ink-2 hover:bg-paper-tint hover:text-ink disabled:text-ink-3`}
          >
            <Icon icon={Logout01Icon} size={20} aria-hidden="true" />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
          <p role="status" className="px-3 text-meta leading-snug font-medium text-copper-ink empty:absolute">
            {signOutError ? "Couldn’t sign out. Check your connection and try again." : ""}
          </p>
        </div>
      </div>
    </>
  );
}
