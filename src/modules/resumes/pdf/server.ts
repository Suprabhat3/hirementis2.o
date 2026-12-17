import "server-only";

import path from "node:path";

import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { extractText } from "unpdf";

import type { VersionSnapshot } from "../versions";

import { ResumeDocument, type ResumeMeta } from "./document";
import { registerResumeFonts } from "./fonts";

/*
 * Server-side PDF rendering, for the download route and the ATS check
 * (docs/RESUME_BUILDER_PLAN.md § 7, § 9). Fonts are read from
 * public/resume-fonts/, which next.config.ts traces into those functions.
 */

function ensureFonts() {
  registerResumeFonts(path.join(process.cwd(), "public", "resume-fonts"));
}

/** The resume as PDF bytes, exactly as the download gives it (placeholders in plain text). */
export async function renderResumePdf(snapshot: VersionSnapshot, meta: ResumeMeta): Promise<Uint8Array> {
  ensureFonts();
  const buffer = await renderToBuffer(createElement(ResumeDocument, { snapshot, meta }) as Parameters<typeof renderToBuffer>[0]);
  return new Uint8Array(buffer);
}

/**
 * The text of a PDF the way ATS software reads it: every page, in content
 * order, joined into one string.
 */
export async function extractPdfText(bytes: Uint8Array): Promise<{ text: string; pages: number }> {
  // unpdf may transfer the buffer it's given, so it gets a copy.
  const { totalPages, text } = await extractText(new Uint8Array(bytes), { mergePages: true });
  return { text, pages: totalPages };
}
