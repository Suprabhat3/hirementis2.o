"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RefreshIcon } from "@hugeicons/core-free-icons";

import { ErrorScene } from "@/components/app/error-scene";
import { Icon } from "@/components/ui/icon";

/**
 * Unexpected errors in any page under the root layout. The reference is the
 * server log's digest, so support can find what happened; the message itself
 * is never shown (in production it's generic anyway).
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorScene
      art="page-error"
      title="Something went wrong"
      actions={
        <>
          <button type="button" className="btn btn-pine" onClick={() => retry()}>
            <Icon icon={RefreshIcon} aria-hidden="true" />
            Try again
          </button>
          <Link href="/dashboard" className="quiet-link inline-flex min-h-11 items-center self-start sm:self-auto">
            Go to my dashboard
          </Link>
        </>
      }
    >
      <p>We couldn’t load this page. Your work is saved. Try again, or head back to your dashboard.</p>
      {digest ? <p className="mt-3 text-meta text-ink-3">Error reference: <span className="tabular-nums">{digest}</span></p> : null}
    </ErrorScene>
  );
}
