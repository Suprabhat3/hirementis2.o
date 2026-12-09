"use client";

import { useEffect } from "react";
import { RefreshIcon } from "@hugeicons/core-free-icons";

import { ErrorScene } from "@/components/app/error-scene";
import { Icon } from "@/components/ui/icon";

import "./globals.css";

/**
 * Errors in the root layout itself. This replaces the whole document, so it
 * brings its own <html> and <body>; the brand fonts don't load here and the
 * system-ui fallback takes over.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-dvh">
        <title>Something went wrong · HireMentis</title>
        <ErrorScene
          art="page-error"
          title="Something went wrong"
          actions={
            <>
              <button type="button" className="btn btn-pine" onClick={() => retry()}>
                <Icon icon={RefreshIcon} aria-hidden="true" />
                Try again
              </button>
              {/* A full page load on purpose: the app shell itself failed, so client navigation can't be trusted. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className="quiet-link inline-flex min-h-11 items-center self-start sm:self-auto">
                Back to the home page
              </a>
            </>
          }
        >
          <p>HireMentis didn’t load properly. Your work is saved. Try again in a moment.</p>
        </ErrorScene>
      </body>
    </html>
  );
}
