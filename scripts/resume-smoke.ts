/*
 * Smoke test for resume PDFs (docs/RESUME_BUILDER_PLAN.md § 13). There's no
 * test runner yet, so this renders the sample resume with every template,
 * font size, spacing and paper size (rotating the accent), extracts the text
 * the way ATS software would, and checks that nothing important is lost.
 *
 *   pnpm resume:smoke             run every check
 *   RESUME_SMOKE_OUT=dir pnpm resume:smoke   also save one PDF per template
 *
 * It renders with react-pdf directly instead of importing pdf/server.ts,
 * which is server-only.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { extractText } from "unpdf";

import {
  ACCENTS,
  FONT_SIZES,
  PAPERS,
  SPACINGS,
  TEMPLATE_KEYS,
  type AccentKey,
  type ResumeContent,
  type ResumeDesign,
  type TemplateKey,
} from "../src/modules/resumes/content";
import { ResumeDocument } from "../src/modules/resumes/pdf/document";
import { registerResumeFonts } from "../src/modules/resumes/pdf/fonts";
import { SAMPLE_CONTENT } from "../src/modules/resumes/sample";

const HIDDEN_MARKER = "HiddenEntryMarker";
const HIDDEN_SECTION_MARKER = "HiddenSectionMarker";

/** The sample plus a hidden entry and a hidden section, which must not appear in the PDF. */
function testContent(): ResumeContent {
  const content = structuredClone(SAMPLE_CONTENT);
  const experience = content.sections.find((section) => section.kind === "experience");
  if (experience?.kind === "experience") {
    experience.items.push({
      ...experience.items[0],
      id: "hidden-item",
      hidden: true,
      title: HIDDEN_MARKER,
      bullets: [{ id: "hidden-bullet", text: `${HIDDEN_MARKER} bullet` }],
    });
  }
  content.sections.push({ id: "hidden-section", kind: "custom", title: HIDDEN_SECTION_MARKER, hidden: true, items: [] });
  return content;
}

const squash = (text: string) => text.replace(/\s+/g, " ").trim();

type Snapshot = { templateKey: TemplateKey; design: ResumeDesign; content: ResumeContent };

async function render(snapshot: Snapshot, highlightPlaceholders = false) {
  const element = createElement(ResumeDocument, {
    snapshot,
    meta: { title: "Ananya Rao – Resume", author: "Ananya Rao" },
    highlightPlaceholders,
  });
  const buffer = await renderToBuffer(element as Parameters<typeof renderToBuffer>[0]);
  const bytes = new Uint8Array(buffer);
  // unpdf may take ownership of the buffer it's given, so it gets a copy.
  const { totalPages, text } = await extractText(new Uint8Array(bytes), { mergePages: true });
  return { bytes, text, pages: totalPages };
}

/** Everything the extracted text must contain, and must not. */
function check(content: ResumeContent, text: string): string[] {
  const problems: string[] = [];
  const flat = squash(text);
  const must = [
    content.basics.name,
    content.basics.email,
    content.basics.phone,
    content.basics.location,
    ...content.basics.links.map((link) => link.url),
    "SUMMARY",
    ...content.sections.filter((section) => !section.hidden).map((section) => section.title.toUpperCase()),
    "₹1.2 cr",
    "€",
    "Zoë Martín",
    "Łukasz Wójcik",
  ];
  for (const needle of must) if (!flat.includes(needle)) problems.push(`missing "${needle}"`);

  // Every visible bullet must come through whole: a hyphenated or reordered word would break the match.
  for (const section of content.sections) {
    if (section.hidden || section.kind === "skills") continue;
    for (const item of section.items) {
      if (item.hidden || !("bullets" in item)) continue;
      for (const bullet of item.bullets) {
        if (!flat.includes(squash(bullet.text))) problems.push(`bullet not intact: "${bullet.text.slice(0, 50)}…"`);
      }
    }
  }
  if (flat.includes(HIDDEN_MARKER)) problems.push("a hidden entry was rendered");
  if (flat.includes(HIDDEN_SECTION_MARKER.toUpperCase()) || flat.includes(HIDDEN_SECTION_MARKER)) problems.push("a hidden section was rendered");
  if (/[a-z]-\s*\n\s*[a-z]/.test(text)) problems.push("a word looks hyphenated across lines");
  return problems;
}

async function loadRuleChecks() {
  // ATS rule scoring is written separately (src/modules/resumes/ats.ts). When it
  // exists, each render is scored twice and the results must match exactly.
  try {
    const ats = (await import("../src/modules/resumes/ats")) as Record<string, unknown>;
    return typeof ats.ruleChecks === "function" ? (ats.ruleChecks as (input: unknown) => unknown) : null;
  } catch {
    return null;
  }
}

async function main() {
  registerResumeFonts(path.join(process.cwd(), "public", "resume-fonts"));
  const outDir = process.env.RESUME_SMOKE_OUT;
  if (outDir) mkdirSync(outDir, { recursive: true });
  const ruleChecks = await loadRuleChecks();
  const accents = Object.keys(ACCENTS) as AccentKey[];
  const content = testContent();

  let runs = 0;
  let failures = 0;
  const pageCounts: string[] = [];
  const started = performance.now();

  for (const templateKey of TEMPLATE_KEYS) {
    for (const fontSize of FONT_SIZES) {
      for (const spacing of SPACINGS) {
        for (const paper of PAPERS) {
          const accent = accents[runs % accents.length];
          const design: ResumeDesign = { accent, fontSize, spacing, paper };
          const label = `${templateKey}/${fontSize}/${spacing}/${paper}/${accent}`;
          runs += 1;
          const { bytes, text, pages } = await render({ templateKey, design, content });
          const problems = check(content, text);
          if (pages > 1 && !squash(text).includes(`Page 2 of ${pages}`)) problems.push("page 2 has no footer");

          if (ruleChecks) {
            const input = { snapshot: { templateKey, design, content }, extracted: { text, pages }, job: null };
            if (JSON.stringify(ruleChecks(input)) !== JSON.stringify(ruleChecks(input))) problems.push("ATS rule checks gave different results");
          }

          pageCounts.push(`${label}: ${pages}p`);
          if (problems.length) {
            failures += 1;
            console.error(`✗ ${label}\n  ${problems.join("\n  ")}`);
          }
          if (outDir && fontSize === "medium" && spacing === "normal" && paper === "A4") {
            writeFileSync(path.join(outDir, `${templateKey}.pdf`), bytes);
            writeFileSync(path.join(outDir, `${templateKey}.txt`), text);
          }
        }
      }
    }
  }

  // A long resume, to exercise page breaks: nothing may be clipped at a page foot.
  const long = structuredClone(content);
  for (const section of long.sections) {
    if (section.kind === "experience" || section.kind === "projects") {
      const copies = [1, 2, 3, 4].flatMap((round) =>
        section.items.map((item) => ({ ...item, id: `${item.id}-${round}`, bullets: item.bullets.map((bullet) => ({ ...bullet, id: `${bullet.id}-${round}` })) })),
      );
      (section.items as unknown[]).push(...copies);
    }
  }
  for (const templateKey of TEMPLATE_KEYS) {
    runs += 1;
    const { text, pages, bytes } = await render({ templateKey, design: { accent: "clay", fontSize: "large", spacing: "relaxed", paper: "LETTER" }, content: long });
    const problems = check(long, text);
    if (!squash(text).includes(`Page ${pages} of ${pages}`)) problems.push("the last page has no footer");
    pageCounts.push(`${templateKey}/long: ${pages}p`);
    if (problems.length) {
      failures += 1;
      console.error(`✗ ${templateKey} long resume\n  ${problems.join("\n  ")}`);
    }
    if (outDir) writeFileSync(path.join(outDir, `${templateKey}-long.pdf`), bytes);
  }

  // Placeholders are coloured in the preview, and must still read as one piece of text.
  const withBlank = structuredClone(content);
  const firstExperience = withBlank.sections.find((section) => section.kind === "experience");
  if (firstExperience?.kind === "experience") firstExperience.items[0].bullets[0].text = "Cut checkout time by [how much?] for [how many users?] shoppers.";
  for (const templateKey of TEMPLATE_KEYS) {
    runs += 1;
    const { text } = await render({ templateKey, design: { accent: "pine", fontSize: "medium", spacing: "normal", paper: "A4" }, content: withBlank }, true);
    if (!squash(text).includes("Cut checkout time by [how much?] for [how many users?] shoppers.")) {
      failures += 1;
      console.error(`✗ ${templateKey} with placeholders highlighted: the bullet didn't come through whole`);
    }
  }

  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  console.log(pageCounts.join("\n"));
  console.log(`\n${runs - failures} of ${runs} renders passed in ${seconds} s.`);
  if (!ruleChecks) console.log("ATS rule checks skipped: src/modules/resumes/ats.ts has no ruleChecks yet.");
  if (failures) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
