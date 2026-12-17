import { Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

import type { ResumeContent } from "../content";

import { ContactLine, EntryBlock, PdfLink, SectionList, SplitLine, rich, type EntryModel, type RenderOptions } from "./parts";
import { COLOURS, type Theme } from "./theme";

/*
 * Classic: Source Serif 4, a centred name, small-capital headings over a
 * hairline rule. Calm and traditional; the accent only colours the rules
 * and headings, so it reads well printed in black and white.
 */

export function ClassicTemplate({ content, theme, options }: { content: ResumeContent; theme: Theme; options: RenderOptions }) {
  const { basics } = content;
  return (
    <View>
      <View style={{ alignItems: "center", marginBottom: theme.sectionGap * 0.35 }}>
        {basics.name.trim() ? (
          <Text style={{ fontSize: theme.name, fontWeight: 600, lineHeight: 1.1, textAlign: "center" }}>
            {basics.name.trim()}
          </Text>
        ) : null}
        {basics.headline.trim() ? (
          <Text style={{ lineHeight: theme.leading, marginTop: 4, fontSize: theme.headline, fontStyle: "italic", color: COLOURS.ink2, textAlign: "center" }}>
            {rich(basics.headline.trim(), options)}
          </Text>
        ) : null}
        <ContactLine basics={basics} centred style={{ lineHeight: theme.leading, marginTop: 6, fontSize: theme.small, color: COLOURS.ink2 }} />
      </View>
      <SectionList
        content={content}
        theme={theme}
        options={options}
        renderers={{
          Heading: ({ title }) => <ClassicHeading title={title} theme={theme} />,
          Entry: ({ entry, lead, spaced }) => <ClassicEntry entry={entry} lead={lead} spaced={spaced} theme={theme} options={options} />,
          skillLabelStyle: { fontWeight: 600 },
        }}
      />
    </View>
  );
}

function ClassicHeading({ title, theme }: { title: string; theme: Theme }) {
  return (
    <View style={{ marginTop: theme.sectionGap, marginBottom: theme.headingGap, borderBottomWidth: 0.6, borderBottomColor: theme.accent, paddingBottom: 2.5 }}>
      <Text style={{ lineHeight: theme.leading, fontSize: theme.sectionTitle, fontWeight: 600, textTransform: "uppercase", color: theme.accent }}>
        {title}
      </Text>
    </View>
  );
}

function ClassicEntry({ entry, lead, spaced, theme, options }: {
  entry: EntryModel;
  lead?: ReactNode;
  spaced: boolean;
  theme: Theme;
  options: RenderOptions;
}) {
  const second = entry.meta ?? "";
  return (
    <EntryBlock
      lead={lead}
      spaced={spaced}
      theme={theme}
      options={options}
      bullets={entry.bullets}
      markerColour={COLOURS.ink2}
      head={
        <>
          <SplitLine
            theme={theme}
            left={
              <>
                <Text style={{ fontWeight: 600 }}>{rich(entry.primary, options)}</Text>
                {entry.secondary ? <Text>{`, `}{rich(entry.secondary, options)}</Text> : null}
              </>
            }
            right={entry.dates}
            rightStyle={{ fontSize: theme.small, color: COLOURS.ink2, marginTop: (theme.body - theme.small) * 0.6 }}
          />
          {second || entry.link ? (
            <Text style={{ lineHeight: theme.leading, fontSize: theme.small, fontStyle: "italic", color: COLOURS.ink2, marginTop: 1 }}>
              {second}
              {second && entry.link ? "  ·  " : ""}
              {entry.link ? <PdfLink value={entry.link} /> : null}
            </Text>
          ) : null}
          {entry.tags.length ? (
            <Text style={{ lineHeight: theme.leading, fontSize: theme.small, fontStyle: "italic", color: COLOURS.ink2, marginTop: 1 }}>{entry.tags.join(", ")}</Text>
          ) : null}
        </>
      }
    />
  );
}
