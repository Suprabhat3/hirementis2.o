import { Font } from "@react-pdf/renderer";

import type { TemplateKey } from "../content";

/*
 * Resume fonts (docs/RESUME_BUILDER_PLAN.md § 9): static WOFF files in
 * public/resume-fonts/, SIL OFL (licences alongside). Each font comes as a
 * Latin file and a Latin Extended file, registered as two families and used
 * as a fallback pair, because "₹" and letters like "Ł" are only in the
 * extended file. WOFF, not WOFF2: the PDF font subsetter crashes on WOFF2.
 */

type FontFiles = {
  /** Folder under public/resume-fonts/, also the file prefix. */
  folder: string;
  weights: readonly (400 | 600 | 700)[];
  italic400?: boolean;
};

const FONTS = {
  serif: { folder: "source-serif-4", weights: [400, 600, 700], italic400: true },
  sans: { folder: "inter", weights: [400, 600, 700] },
  plex: { folder: "ibm-plex-sans", weights: [400, 600, 700] },
} as const satisfies Record<string, FontFiles>;

type FontKey = keyof typeof FONTS;

/** The family names a template's styles use: the Latin family first, the extended one as fallback. */
export const FONT_FAMILIES: Record<TemplateKey, string[]> = {
  classic: ["ResumeSerif", "ResumeSerifExt"],
  modern: ["ResumeSans", "ResumeSansExt"],
  compact: ["ResumePlex", "ResumePlexExt"],
};

const FAMILY_NAMES: Record<FontKey, [latin: string, extended: string]> = {
  serif: ["ResumeSerif", "ResumeSerifExt"],
  sans: ["ResumeSans", "ResumeSansExt"],
  plex: ["ResumePlex", "ResumePlexExt"],
};

let registeredBase: string | null = null;

/**
 * Register every resume font with react-pdf, once per process or page.
 * `base` is where public/resume-fonts/ is: a URL ("https://site/resume-fonts")
 * in the browser, an absolute folder path on the server.
 */
export function registerResumeFonts(base: string) {
  if (registeredBase === base) return;
  const root = base.replace(/[\\/]+$/, "");
  for (const key of Object.keys(FONTS) as FontKey[]) {
    const files: FontFiles = FONTS[key];
    const [latinFamily, extendedFamily] = FAMILY_NAMES[key];
    for (const [family, subset] of [[latinFamily, "latin"], [extendedFamily, "latin-ext"]] as const) {
      const src = (weight: number, style: "normal" | "italic") =>
        `${root}/${files.folder}/${files.folder}-${subset}-${weight}-${style}.woff`;
      Font.register({
        family,
        fonts: [
          ...files.weights.map((weight) => ({ src: src(weight, "normal"), fontWeight: weight })),
          ...(files.italic400 ? [{ src: src(400, "italic"), fontWeight: 400, fontStyle: "italic" as const }] : []),
        ],
      });
    }
  }
  // Words never split, so the text an ATS extracts has no broken words.
  Font.registerHyphenationCallback((word) => [word]);
  registeredBase = base;
}
