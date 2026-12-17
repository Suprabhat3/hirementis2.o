import { Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

import type { ResumeContent } from "../content";

import { ContactLine, EntryBlock, PdfLink, SectionList, SplitLine, rich, type EntryModel, type RenderOptions } from "./parts";
import { COLOURS, type Theme } from "./theme";

/*
 * Modern: Inter, a large left-aligned name, the headline and the company
 * names in the accent colour, and spaced capital headings over a hairline.
 */

export function ModernTemplate({ content, theme, options }: { content: ResumeContent; theme: Theme; options: RenderOptions }) {
  const { basics } = content;
  return (
    <View>
      <View style={{ marginBottom: theme.sectionGap * 0.3 }}>
        {basics.name.trim() ? (
          <Text style={{ fontSize: theme.name, fontWeight: 700, letterSpacing: -0.4, lineHeight: 1.08 }}>{basics.name.trim()}</Text>
        ) : null}
        {basics.headline.trim() ? (
          <Text style={{ lineHeight: theme.leading, marginTop: 3, fontSize: theme.headline, fontWeight: 600, color: theme.accent }}>
            {rich(basics.headline.trim(), options)}
          </Text>
        ) : null}
        <ContactLine basics={basics} style={{ lineHeight: theme.leading, marginTop: 6, fontSize: theme.small, color: COLOURS.ink2 }} separatorColour={COLOURS.rule} />
      </View>
      <SectionList
        content={content}
        theme={theme}
        options={options}
        renderers={{
          Heading: ({ title }) => <ModernHeading title={title} theme={theme} />,
          Entry: ({ entry, lead, spaced }) => <ModernEntry entry={entry} lead={lead} spaced={spaced} theme={theme} options={options} />,
          skillLabelStyle: { fontWeight: 600, color: COLOURS.ink },
        }}
      />
    </View>
  );
}

function ModernHeading({ title, theme }: { title: string; theme: Theme }) {
  return (
    <View style={{ marginTop: theme.sectionGap, marginBottom: theme.headingGap, borderBottomWidth: 0.5, borderBottomColor: COLOURS.rule, paddingBottom: 3 }}>
      <Text style={{ lineHeight: theme.leading, fontSize: theme.sectionTitle, fontWeight: 700, textTransform: "uppercase", color: theme.accent }}>
        {title}
      </Text>
    </View>
  );
}

function ModernEntry({ entry, lead, spaced, theme, options }: {
  entry: EntryModel;
  lead?: ReactNode;
  spaced: boolean;
  theme: Theme;
  options: RenderOptions;
}) {
  const hasSecondLine = Boolean(entry.secondary || entry.meta || entry.link);
  return (
    <EntryBlock
      lead={lead}
      spaced={spaced}
      theme={theme}
      options={options}
      bullets={entry.bullets}
      markerColour={theme.accent}
      head={
        <>
          <SplitLine
            theme={theme}
            left={<Text style={{ fontWeight: 600, color: COLOURS.ink }}>{rich(entry.primary, options)}</Text>}
            right={entry.dates}
            rightStyle={{ fontSize: theme.small, color: COLOURS.muted, marginTop: (theme.body - theme.small) * 0.6 }}
          />
          {hasSecondLine ? (
            <Text style={{ lineHeight: theme.leading, marginTop: 1, fontSize: theme.small + 0.25 }}>
              {entry.secondary ? <Text style={{ fontWeight: 600, color: theme.accent }}>{rich(entry.secondary, options)}</Text> : null}
              {entry.secondary && entry.meta ? <Text style={{ color: COLOURS.rule }}>{"  ·  "}</Text> : null}
              {entry.meta ? <Text style={{ color: COLOURS.ink2 }}>{entry.meta}</Text> : null}
              {(entry.secondary || entry.meta) && entry.link ? <Text style={{ color: COLOURS.rule }}>{"  ·  "}</Text> : null}
              {entry.link ? <PdfLink value={entry.link} style={{ color: theme.accent }} /> : null}
            </Text>
          ) : null}
          {entry.tags.length ? (
            <Text style={{ lineHeight: theme.leading, marginTop: 1, fontSize: theme.small, color: COLOURS.ink2 }}>{entry.tags.join("  ·  ")}</Text>
          ) : null}
        </>
      }
    />
  );
}
