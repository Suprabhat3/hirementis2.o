import "server-only";

import mammoth from "mammoth";
import { extractText as extractPdfText, getDocumentProxy } from "unpdf";

import type { ResumeFileKind } from "./schemas";

/** Thrown when a file has no readable text, e.g. a scanned PDF with no text layer. */
export class EmptyResumeError extends Error {
  constructor() {
    super("The resume has no readable text.");
    this.name = "EmptyResumeError";
  }
}

/** The longest resume text sent to the AI. Real resumes are far shorter. */
const MAX_CHARS = 40_000;

/** Pull plain text out of a PDF or DOCX resume. */
export async function extractResumeText(bytes: Uint8Array, kind: ResumeFileKind): Promise<string> {
  let text: string;
  if (kind === "pdf") {
    const pdf = await getDocumentProxy(bytes);
    ({ text } = await extractPdfText(pdf, { mergePages: true }));
  } else {
    ({ value: text } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) }));
  }

  const cleaned = text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Under ~100 characters is almost always a scanned image, not a resume we can read.
  if (cleaned.length < 100) throw new EmptyResumeError();
  return cleaned.slice(0, MAX_CHARS);
}

/** Tell PDF from DOCX by the file's first bytes, not its name or claimed type. */
export function sniffResumeKind(bytes: Uint8Array): ResumeFileKind | null {
  const startsWith = (signature: number[]) => signature.every((byte, i) => bytes[i] === byte);
  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf"; // "%PDF-"
  if (startsWith([0x50, 0x4b, 0x03, 0x04])) return "docx"; // ZIP container used by .docx
  return null;
}
