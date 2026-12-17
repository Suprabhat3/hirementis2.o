import { ACCENTS, type ResumeDesign, type TemplateKey } from "../content";

import { FONT_FAMILIES } from "./fonts";

/*
 * Measurements shared by the three templates, worked out from the resume's
 * design settings. Everything is in PDF points (1/72 inch).
 */

export const COLOURS = {
  ink: "#17201b",
  ink2: "#4a524d",
  muted: "#6b726e",
  rule: "#c8ccc9",
  /** Placeholders like "[how many users?]" in the preview: the app's copper, so they stand out. */
  placeholder: "#b4541f",
} as const;

/** Base body size for each template at "medium". Compact sets smaller on purpose. */
const BODY_SIZE: Record<TemplateKey, number> = { classic: 10.5, modern: 9.75, compact: 9 };
const SIZE_STEP: Record<ResumeDesign["fontSize"], number> = { small: -0.75, medium: 0, large: 0.75 };
const SPACE_SCALE: Record<ResumeDesign["spacing"], number> = { tight: 0.72, normal: 1, relaxed: 1.3 };

export type Theme = {
  template: TemplateKey;
  fontFamily: string[];
  accent: string;
  /** Body text size. */
  body: number;
  /** Size for dates, contact details and tech stacks. */
  small: number;
  name: number;
  headline: number;
  sectionTitle: number;
  /**
   * Line height, set on every block of text, in points ("14.5pt"): react-pdf
   * reads a bare number as a multiple of the font size. It's never inherited
   * from a Page or View, because react-pdf mismeasures inherited line heights
   * (unbreakable blocks get clipped at the foot of a page).
   */
  leading: string;
  /** Space above a section heading. */
  sectionGap: number;
  /** Space between the heading and the first entry. */
  headingGap: number;
  /** Space between entries in a section. */
  itemGap: number;
  /** Space between bullets. */
  bulletGap: number;
  page: { paddingTop: number; paddingBottom: number; paddingHorizontal: number };
};

export function makeTheme(template: TemplateKey, design: ResumeDesign): Theme {
  const body = BODY_SIZE[template] + SIZE_STEP[design.fontSize];
  const space = SPACE_SCALE[design.spacing];
  const compact = template === "compact";
  return {
    template,
    fontFamily: FONT_FAMILIES[template],
    accent: ACCENTS[design.accent].hex,
    body,
    small: round(body - (compact ? 0.75 : 1)),
    name: round(template === "classic" ? body * 2.15 : compact ? body * 2 : body * 2.45),
    headline: round(body + (compact ? 0.5 : 1.25)),
    sectionTitle: round(template === "modern" ? body - 0.25 : compact ? body - 0.5 : body - 0.5),
    leading: `${round(body * (compact ? 1.3 : 1.38))}pt`,
    sectionGap: round((compact ? 9 : 14) * space),
    headingGap: round((compact ? 4 : 6) * space),
    itemGap: round((compact ? 5 : 8) * space),
    bulletGap: round((compact ? 0.75 : 1.5) * space),
    page: {
      paddingTop: round((compact ? 30 : 40) * Math.min(space, 1.15)),
      paddingBottom: round((compact ? 30 : 40) * Math.min(space, 1.15)),
      paddingHorizontal: round((compact ? 36 : template === "classic" ? 50 : 46) * Math.min(space, 1.1)),
    },
  };
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}
