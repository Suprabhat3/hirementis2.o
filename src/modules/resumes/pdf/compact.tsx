import { Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

import type { ResumeContent } from "../content";

import { ContactLine, EntryBlock, PdfLink, SectionList, SplitLine, rich, type EntryModel, type RenderOptions } from "./parts";
import { COLOURS, type Theme } from "./theme";

/*
 * Compact: IBM Plex Sans at a smaller size with tight rhythm, for fitting
 * more on one page. Each entry's heading is a single line (role, company,
 * place, dates), and the headings are small capitals in the accent colour.
 */

export function CompactTemplate({ content, theme, options }: { content: ResumeContent; theme: Theme; options: RenderOptions }) {
  const { basics } = content;
  return (
    <View>
      <View style={{ borderBottomWidth: 1.2, borderBottomColor: theme.accent, paddingBottom: 6, marginBottom: 1 }}>
        {basics.name.trim() ? (
          <Text style={{ fontSize: theme.name, fontWeight: 700, letterSpacing: -0.2, lineHeight: 1.1 }}>{basics.name.trim()}</Text>
        ) : null}
        {basics.headline.trim() ? (
          <Text style={{ lineHeight: theme.leading, marginTop: 2, fontSize: theme.headline, fontWeight: 600, color: COLOURS.ink2 }}>
            {rich(basics.headline.trim(), options)}
          </Text>
        ) : null}
        <ContactLine basics={basics} style={{ lineHeight: theme.leading, marginTop: 3, fontSize: theme.small, color: COLOURS.ink2 }} separatorColour={COLOURS.muted} />
      </View>
      <SectionList
        content={content}
        theme={theme}
        options={options}
        renderers={{
          Heading: ({ title }) => <CompactHeading title={title} theme={theme} />,
          Entry: ({ entry, lead, spaced }) => <CompactEntry entry={entry} lead={lead} spaced={spaced} theme={theme} options={options} />,
          skillLabelStyle: { fontWeight: 600 },
        }}
      />
    </View>
  );
}

function CompactHeading({ title, theme }: { title: string; theme: Theme }) {
  return (
    <View style={{ marginTop: theme.sectionGap, marginBottom: theme.headingGap, borderBottomWidth: 0.5, borderBottomColor: COLOURS.rule, paddingBottom: 1.5 }}>
      <Text style={{ lineHeight: theme.leading, fontSize: theme.sectionTitle, fontWeight: 700, textTransform: "uppercase", color: theme.accent }}>
        {title}
      </Text>
    </View>
  );
}

function CompactEntry({ entry, lead, spaced, theme, options }: {
  entry: EntryModel;
  lead?: ReactNode;
  spaced: boolean;
  theme: Theme;
  options: RenderOptions;
}) {
  return (
    <EntryBlock
      lead={lead}
      spaced={spaced}
      theme={theme}
      options={options}
      bullets={entry.bullets}
      marker="–" markerColour={COLOURS.muted}
      head={
        <>
          <SplitLine
            theme={theme}
            left={
              <>
                <Text style={{ fontWeight: 600 }}>{rich(entry.primary, options)}</Text>
                {entry.secondary ? <Text style={{ color: COLOURS.ink2 }}>{"  —  "}{rich(entry.secondary, options)}</Text> : null}
                {entry.meta ? <Text style={{ color: COLOURS.muted }}>{`, ${entry.meta}`}</Text> : null}
                {entry.link ? <Text style={{ color: COLOURS.muted }}>{"  ·  "}<PdfLink value={entry.link} /></Text> : null}
              </>
            }
            right={entry.dates}
            rightStyle={{ fontSize: theme.small, color: COLOURS.ink2, marginTop: (theme.body - theme.small) * 0.6 }}
          />
          {entry.tags.length ? <Text style={{ lineHeight: theme.leading, fontSize: theme.small, color: COLOURS.muted, marginTop: 0.5 }}>{entry.tags.join(", ")}</Text> : null}
        </>
      }
    />
  );
}
