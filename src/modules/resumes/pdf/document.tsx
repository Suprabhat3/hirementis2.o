import { Document, Page } from "@react-pdf/renderer";

import type { VersionSnapshot } from "../versions";

import { ClassicTemplate } from "./classic";
import { CompactTemplate } from "./compact";
import { ModernTemplate } from "./modern";
import { PageFoot, type RenderOptions } from "./parts";
import { COLOURS, makeTheme } from "./theme";

/*
 * The resume as a react-pdf document (docs/RESUME_BUILDER_PLAN.md § 9). The
 * same component renders the live preview in the browser and the download on
 * the server, so the preview is the PDF, page breaks included. Fonts must be
 * registered first (registerResumeFonts, done by browser.ts and server.ts).
 */

const TEMPLATES = { classic: ClassicTemplate, modern: ModernTemplate, compact: CompactTemplate } as const;

/** PDF metadata. Nothing about HireMentis goes into the file. */
export type ResumeMeta = { title: string; author: string };

export function ResumeDocument({ snapshot, meta, highlightPlaceholders = false }: {
  snapshot: VersionSnapshot;
  meta?: ResumeMeta;
  highlightPlaceholders?: boolean;
}) {
  const { templateKey, design, content } = snapshot;
  const theme = makeTheme(templateKey, design);
  const Template = TEMPLATES[templateKey];
  const options: RenderOptions = { highlightPlaceholders };
  const author = meta?.author ?? content.basics.name;
  return (
    <Document
      title={meta?.title ?? (author ? `${author} – Resume` : "Resume")}
      author={author || undefined}
      subject="Resume"
      creator={author || "Resume"}
      producer={author || "Resume"}
      language="en"
    >
      <Page
        size={design.paper}
        style={{
          fontFamily: theme.fontFamily,
          fontSize: theme.body,
          color: COLOURS.ink,
          ...theme.page,
        }}
      >
        <Template content={content} theme={theme} options={options} />
        <PageFoot name={content.basics.name.trim()} theme={theme} />
      </Page>
    </Document>
  );
}
