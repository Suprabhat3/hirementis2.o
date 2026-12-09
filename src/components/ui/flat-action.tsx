import { PencilEdit02Icon } from "@hugeicons/core-free-icons";
import Link from "next/link";
import type { ReactNode } from "react";

import { Icon } from "./icon";

/** A flat pine-ink action on paper or clay (DESIGN.md: actions on paper are never raised). 44px tall. */
export const FLAT_ACTION =
  "-mx-3 inline-flex min-h-11 items-center gap-2 rounded-chip px-3 text-ui font-semibold text-pine-ink transition-colors hover:bg-mint-wash";

export function EditLink({ href, icon = PencilEdit02Icon, children }: { href: string; icon?: typeof PencilEdit02Icon; children: ReactNode }) {
  return (
    <Link href={href} className={FLAT_ACTION}>
      <Icon icon={icon} size={18} aria-hidden="true" />
      {children}
    </Link>
  );
}
