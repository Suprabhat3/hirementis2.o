import { pdf } from "@react-pdf/renderer";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { createElement } from "react";

import type { VersionSnapshot } from "../versions";

import { ResumeDocument } from "./document";
import { registerResumeFonts } from "./fonts";

/*
 * Browser-side PDF rendering, for the live preview, thumbnails and "Fit to
 * one page" (docs/RESUME_BUILDER_PLAN.md § 4.2). The same document the server
 * renders, so the preview is the PDF.
 */

function ensureFonts() {
  registerResumeFonts(`${window.location.origin}/resume-fonts`);
}

/** The resume as a PDF Blob. `highlightPlaceholders` colours "[…?]" blanks copper, for the preview. */
export async function renderResumeBlob(snapshot: VersionSnapshot, opts: { highlightPlaceholders?: boolean } = {}): Promise<Blob> {
  ensureFonts();
  const element = createElement(ResumeDocument, { snapshot, highlightPlaceholders: opts.highlightPlaceholders ?? false });
  return pdf(element as Parameters<typeof pdf>[0]).toBlob();
}

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;

/**
 * pdf.js, loaded on first use, so it stays out of the editor's first load.
 * Its worker is started with `new Worker(new URL(…, import.meta.url))`, the
 * form Turbopack bundles as a separate entry, and shared by every document
 * (closing a document leaves a shared worker port running).
 */
export function loadPdfjs() {
  pdfjsPromise ??= import("pdfjs-dist").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerPort ??= new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), {
      type: "module",
    });
    return pdfjs;
  });
  return pdfjsPromise;
}

/** A PDF opened with pdf.js. Call `close()` when done, which frees its worker resources. */
export type OpenPdf = { document: PDFDocumentProxy; close: () => Promise<void> };

/** Open a rendered PDF with pdf.js, for painting pages. */
export async function openPdf(blob: Blob): Promise<OpenPdf> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
  const document = await task.promise;
  return { document, close: () => task.destroy() };
}

/** How many pages the resume runs to with this template and design. */
export async function countPdfPages(snapshot: VersionSnapshot): Promise<number> {
  const { document, close } = await openPdf(await renderResumeBlob(snapshot));
  try {
    return document.numPages;
  } finally {
    await close();
  }
}
