"use client";

import { useEffect, useRef, useState } from "react";

import { contentHash } from "@/modules/resumes/content";
import type { VersionSnapshot } from "@/modules/resumes/versions";

/*
 * A small picture of a resume's first page, for resume cards and the template
 * cards in the New resume dialog (docs/RESUME_BUILDER_PLAN.md § 4.1, § 9).
 * Rendered with the real templates in the browser, only once the card scrolls
 * into view, one at a time, and cached for the visit by content hash.
 */

/** Pixel width thumbnails are drawn at: sharp at card sizes on high-density screens. */
const DRAW_WIDTH = 520;
const PAPER_RATIO = { A4: 210 / 297, LETTER: 8.5 / 11 } as const;

const cache = new Map<string, Promise<string>>();
/** Thumbnails are drawn one after another so a page of cards doesn't stall typing or scrolling. */
let queue: Promise<unknown> = Promise.resolve();

function thumbnailUrl(snapshot: VersionSnapshot): Promise<string> {
  const key = contentHash(snapshot.content, snapshot.design, snapshot.templateKey);
  let url = cache.get(key);
  if (!url) {
    url = queue.then(() => drawFirstPage(snapshot));
    queue = url.catch(() => undefined);
    // A failed drawing isn't cached, so the next visit tries again.
    url.catch(() => cache.delete(key));
    cache.set(key, url);
  }
  return url;
}

async function drawFirstPage(snapshot: VersionSnapshot) {
  const { openPdf, renderResumeBlob } = await import("@/modules/resumes/pdf/browser");
  const { document, close } = await openPdf(await renderResumeBlob(snapshot));
  try {
    const page = await document.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: DRAW_WIDTH / base.width });
    const canvas = window.document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    await page.render({ canvas, viewport }).promise;
    page.cleanup();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The thumbnail couldn't be encoded.");
    return URL.createObjectURL(blob);
  } finally {
    await close();
  }
}

export function ResumeThumbnail({ snapshot, label, className = "" }: {
  snapshot: VersionSnapshot;
  /** Alt text, e.g. "First page of General resume". */
  label: string;
  className?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [drawn, setDrawn] = useState<{ key: string; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const key = contentHash(snapshot.content, snapshot.design, snapshot.templateKey);
  const snapshotRef = useRef(snapshot);
  useEffect(() => {
    snapshotRef.current = snapshot;
  });

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "200px" });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    thumbnailUrl(snapshotRef.current).then(
      (url) => {
        if (cancelled) return;
        setDrawn({ key, url });
        setFailed(false);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [visible, key]);

  // The previous picture stays until the new one is ready, so cards don't blink.
  return (
    <div
      ref={boxRef}
      className={`relative overflow-hidden bg-paper shadow-paper ${className}`}
      style={{ aspectRatio: PAPER_RATIO[snapshot.design.paper] }}
    >
      {drawn ? (
        // A blob URL drawn in the browser: next/image can't optimise it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={drawn.url} alt={label} className="block h-full w-full object-cover object-top" />
      ) : (
        <span className="sr-only">{failed ? `${label} couldn’t be drawn` : `Drawing ${label.toLowerCase()}`}</span>
      )}
    </div>
  );
}
