import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";

import { ErrorScene } from "@/components/app/error-scene";
import { Icon } from "@/components/ui/icon";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

/** Any URL that doesn't match a page, and every notFound() call. */
export default function NotFound() {
  return (
    <ErrorScene
      art="page-not-found"
      title="We can’t find that page"
      actions={
        <>
          <Link href="/dashboard" className="btn btn-pine">
            Go to my dashboard
            <Icon icon={ArrowRight02Icon} aria-hidden="true" />
          </Link>
          <Link href="/" className="quiet-link inline-flex min-h-11 items-center self-start sm:self-auto">
            Back to the home page
          </Link>
        </>
      }
    >
      <p>The link may be old, or the page has moved. Your path and progress are safe.</p>
    </ErrorScene>
  );
}
