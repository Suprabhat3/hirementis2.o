"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { EDITOR_TIMING } from "@/modules/resumes/config";
import { stableStringify } from "@/modules/resumes/content";
import type { VersionSnapshot } from "@/modules/resumes/versions";

/*
 * The live preview (docs/RESUME_BUILDER_PLAN.md § 4.2). The same react-pdf
 * document the download uses is rendered in the browser and every page is
 * painted to a canvas with pdf.js, so what you see is the PDF, page breaks
 * included. A new frame replaces the old one only once every page is drawn,
 * so typing never makes the preview flicker or jump.
 */

type Status = "loading" | "ready" | "error";

/** Width ÷ height of each paper size, for the placeholder before the first frame. */
const PAPER_RATIO = { A4: 210 / 297, LETTER: 8.5 / 11 } as const;

export function ResumePreview({ snapshot, onPages, className = "" }: {
  snapshot: VersionSnapshot;
  /** Called with the page count after every frame. */
  onPages?: (count: number) => void;
  className?: string;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);
  // The latest snapshot and callback, read when a frame is drawn. Only a real
  // change to the resume (`key`) draws again, not a new object with the same content.
  const key = stableStringify(snapshot);
  const snapshotRef = useRef(snapshot);
  const onPagesRef = useRef(onPages);
  useEffect(() => {
    snapshotRef.current = snapshot;
    onPagesRef.current = onPages;
  });

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      // Ignore sub-pixel jitter so a scrollbar appearing doesn't redraw every page.
      setWidth((current) => (Math.abs(current - next) > 4 ? next : current));
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const canvases = await drawPages(snapshotRef.current, width, () => cancelled);
        if (cancelled || !canvases) return;
        frameRef.current?.replaceChildren(...canvases);
        setStatus("ready");
        onPagesRef.current?.(canvases.length);
      } catch (error) {
        if (cancelled) return;
        console.error("[resumes] Could not draw the preview.", error);
        setStatus("error");
      }
    }, status === "loading" ? 0 : EDITOR_TIMING.previewMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // `status` is read only to skip the delay on the first frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, width, attempt]);

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((value) => value + 1);
  }, []);

  return (
    <div className={`relative ${className}`}>
      {status === "loading" ? (
        <div
          aria-hidden="true"
          className="w-full animate-pulse bg-paper shadow-paper motion-reduce:animate-none"
          style={{ aspectRatio: PAPER_RATIO[snapshot.design.paper] }}
        />
      ) : null}
      {status === "loading" ? <p role="status" className="sr-only">Drawing the preview…</p> : null}
      {status === "error" ? (
        <div className="mb-4 rounded-paper bg-copper-wash px-4 py-3 text-meta text-copper-ink">
          <p>The preview couldn’t be drawn. Your changes are still saved.</p>
          <button type="button" className="quiet-link mt-1 min-h-11 text-meta font-semibold" onClick={retry}>
            Try again
          </button>
        </div>
      ) : null}
      {/* Pages are placed here directly, so a finished frame swaps in at once. */}
      <div ref={frameRef} className={`flex flex-col gap-5 ${status === "loading" ? "absolute inset-x-0 top-0 opacity-0" : ""}`} />
    </div>
  );
}

/**
 * Render the resume and paint every page at the given CSS width. Returns null
 * when `isCancelled` turns true part way, so a stale frame is never shown.
 */
async function drawPages(snapshot: VersionSnapshot, cssWidth: number, isCancelled: () => boolean): Promise<HTMLCanvasElement[] | null> {
  const { openPdf, renderResumeBlob } = await import("@/modules/resumes/pdf/browser");
  const blob = await renderResumeBlob(snapshot, { highlightPlaceholders: true });
  if (isCancelled()) return null;
  const { document, close } = await openPdf(blob);
  try {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
    const canvases: HTMLCanvasElement[] = [];
    for (let number = 1; number <= document.numPages; number += 1) {
      if (isCancelled()) return null;
      const page = await document.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: (cssWidth * pixelRatio) / base.width });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = "100%";
      canvas.style.height = "auto";
      canvas.className = "block bg-paper shadow-paper";
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", `Preview of page ${number} of ${document.numPages}`);
      await page.render({ canvas, viewport }).promise;
      page.cleanup();
      canvases.push(canvas);
    }
    return canvases;
  } finally {
    await close();
  }
}
