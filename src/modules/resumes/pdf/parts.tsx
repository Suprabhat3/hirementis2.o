import { Link, Text, View, type Styles } from "@react-pdf/renderer";
import { Fragment, type ReactNode } from "react";

import {
  PLACEHOLDER_PATTERN,
  formatDateRange,
  formatResumeDate,
  type Bullet,
  type ResumeBasics,
  type ResumeContent,
  type ResumeItem,
  type Section,
  type SkillGroup,
} from "../content";

import { COLOURS, type Theme } from "./theme";

/*
 * Pieces shared by the three templates: placeholder highlighting, links,
 * the contact line, and each entry reduced to one shape (EntryModel) so the
 * templates only decide how it looks. Every piece writes real text in reading
 * order, so ATS software extracts it the way a person reads it.
 */

/** One react-pdf style object. */
export type PdfStyle = Styles[string];

export type RenderOptions = { highlightPlaceholders: boolean };

const PLACEHOLDER_SPLIT = new RegExp(`(${PLACEHOLDER_PATTERN.source})`, "g");

/** Text with "[…?]" placeholders in copper when highlighting is on (the preview), plain otherwise (the download). */
export function rich(text: string, options: RenderOptions): ReactNode {
  if (!options.highlightPlaceholders || !text.includes("[")) return text;
  const parts = text.split(PLACEHOLDER_SPLIT);
  if (parts.length === 1) return text;
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <Text key={index} style={{ color: COLOURS.placeholder }}>
        {part}
      </Text>
    ) : (
      part
    ),
  );
}

/** A link target for text the user typed: an email, a full URL, or a bare "github.com/jane". */
export function hrefFor(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  if (/^mailto:|^tel:/i.test(text)) return text;
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(text)) return `mailto:${text}`;
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text)) return `https://${text}`;
  return null;
}

/** What a URL shows on the page: no protocol, no "www.", no trailing slash. */
export function linkText(value: string) {
  return value.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "");
}

/** Visible link text that is also clickable in PDF readers. Styled like the text around it. */
export function PdfLink({ value, label, style }: { value: string; label?: string; style?: PdfStyle }) {
  const href = hrefFor(value);
  const shown = label ?? linkText(value);
  if (!href) return <Text style={style}>{shown}</Text>;
  return (
    <Link src={href} style={{ textDecoration: "none", color: "inherit", ...style }}>
      {shown}
    </Link>
  );
}

const nonEmpty = (value: string | null | undefined): value is string => Boolean(value && value.trim());

/** Email, phone, location and links, in that order, with only what's filled in. */
export function contactParts(basics: ResumeBasics): { key: string; value: string; link: boolean }[] {
  const parts: { key: string; value: string; link: boolean }[] = [];
  if (nonEmpty(basics.email)) parts.push({ key: "email", value: basics.email.trim(), link: true });
  if (nonEmpty(basics.phone)) parts.push({ key: "phone", value: basics.phone.trim(), link: false });
  if (nonEmpty(basics.location)) parts.push({ key: "location", value: basics.location.trim(), link: false });
  for (const link of basics.links) {
    if (nonEmpty(link.url)) parts.push({ key: link.id, value: link.url.trim(), link: true });
  }
  return parts;
}

/**
 * The contact line, parts joined by a middle dot. Each part is its own box in
 * a wrapping row, so a long line breaks only between parts: breaking inside
 * the text can leave a dot at the end of a line with a stray hyphen after it.
 */
export function ContactLine({ basics, style, separatorColour, centred = false }: {
  basics: ResumeBasics;
  style: PdfStyle;
  separatorColour?: string;
  centred?: boolean;
}) {
  const parts = contactParts(basics);
  if (!parts.length) return null;
  const { marginTop, ...textStyle } = style;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: centred ? "center" : "flex-start", marginTop }}>
      {parts.map((part, index) => (
        <View key={part.key} style={{ flexDirection: "row" }}>
          <Text style={textStyle}>{part.link ? <PdfLink value={part.value} /> : part.value}</Text>
          {/* The dot ends the part, so a wrapped line never starts with one. Margins, not spaces: spaces at a box's edge are dropped. */}
          {index < parts.length - 1 ? (
            <Text style={{ ...textStyle, marginHorizontal: 5, ...(separatorColour ? { color: separatorColour } : {}) }}>·</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

// ---------- Entries ----------

/** One entry of any kind, reduced to what a template lays out. */
export type EntryModel = {
  id: string;
  /** The bold part: role, degree, project, certification or heading. */
  primary: string;
  /** Company, institution, issuer or subheading. */
  secondary: string | null;
  /** Location or grade. */
  meta: string | null;
  /** Dates, shown at the right of the first line. */
  dates: string | null;
  link: string | null;
  tags: string[];
  bullets: Bullet[];
};

export function entryModel(item: ResumeItem): EntryModel {
  const bullets = "bullets" in item ? item.bullets.filter((bullet) => nonEmpty(bullet.text)) : [];
  const base = { id: item.id, bullets, tags: [] as string[], link: null as string | null };
  if ("company" in item) {
    return {
      ...base,
      primary: item.title.trim() || item.company.trim(),
      secondary: item.title.trim() ? item.company.trim() || null : null,
      meta: item.location?.trim() || null,
      dates: formatDateRange(item.start, item.end, item.current) || null,
    };
  }
  if ("institution" in item) {
    const degree = [item.degree?.trim(), item.field?.trim()].filter(Boolean).join(", ");
    return {
      ...base,
      primary: degree || item.institution.trim(),
      secondary: degree ? item.institution.trim() || null : null,
      meta: item.grade?.trim() || null,
      dates: formatDateRange(item.start, item.end) || null,
    };
  }
  if ("techStack" in item) {
    return {
      ...base,
      primary: item.name.trim(),
      secondary: null,
      meta: null,
      dates: null,
      link: item.url?.trim() || null,
      tags: item.techStack.map((tag) => tag.trim()).filter(Boolean),
    };
  }
  if ("issuer" in item) {
    return {
      ...base,
      primary: item.name.trim(),
      secondary: item.issuer?.trim() || null,
      meta: null,
      dates: formatResumeDate(item.date) || null,
      link: item.url?.trim() || null,
    };
  }
  return {
    ...base,
    primary: item.heading.trim(),
    secondary: item.subheading?.trim() || null,
    meta: null,
    dates: item.date?.trim() || null,
  };
}

/** An entry is drawn when it has something to read; a blank one being typed into is left out. */
export function entryHasText(entry: EntryModel) {
  return Boolean(entry.primary || entry.secondary || entry.bullets.length);
}

type BulletStyle = { marker?: string; markerColour?: string };

/** One bullet with a hanging indent: the marker sits in its own column, wrapped lines align with the text. */
function BulletRow({ bullet, theme, options, marker = "•", markerColour, unbreakable, first }: BulletStyle & {
  bullet: Bullet;
  theme: Theme;
  options: RenderOptions;
  /** False for the first bullet, which already sits inside its entry's unbreakable block. */
  unbreakable: boolean;
  first: boolean;
}) {
  return (
    <View wrap={unbreakable ? false : undefined} style={{ flexDirection: "row", marginTop: theme.bulletGap + (first ? 1 : 0) }}>
      <Text style={{ width: theme.body * 1.05, lineHeight: theme.leading, color: markerColour ?? COLOURS.ink2 }}>{marker}</Text>
      <Text style={{ flex: 1, lineHeight: theme.leading }}>{rich(bullet.text, options)}</Text>
    </View>
  );
}

/**
 * An entry: its heading lines, then its bullets. The heading (with the
 * section heading, for a section's first entry) and the first bullet are one
 * unbreakable block, so a page never ends on a heading and never starts with
 * a lone bullet cut from its role. Each later bullet is unbreakable on its own.
 *
 * It returns siblings, not one wrapping View: react-pdf keeps a container
 * whose children all move to the next page on the current page when nothing
 * comes before them in that container, which clips the block at the page foot.
 * Flat siblings in the section list always have something before them.
 */
export function EntryBlock({ lead, head, bullets, theme, options, spaced, ...bulletStyle }: BulletStyle & {
  /** The section heading, for a section's first entry. */
  lead?: ReactNode;
  head: ReactNode;
  bullets: Bullet[];
  theme: Theme;
  options: RenderOptions;
  /** Space above, between entries. */
  spaced: boolean;
}) {
  const [first, ...rest] = bullets;
  return (
    <>
      <View wrap={false} style={{ marginTop: spaced ? theme.itemGap : 0 }}>
        {lead}
        {head}
        {first ? <BulletRow bullet={first} theme={theme} options={options} unbreakable={false} first {...bulletStyle} /> : null}
      </View>
      {rest.map((bullet) => (
        <BulletRow key={bullet.id} bullet={bullet} theme={theme} options={options} unbreakable first={false} {...bulletStyle} />
      ))}
    </>
  );
}

/** A line with text on the left and dates on the right. The left side wraps; the dates never do. */
export function SplitLine({ left, right, rightStyle, style, theme }: {
  left: ReactNode;
  right: string | null;
  rightStyle: PdfStyle;
  style?: PdfStyle;
  theme: Theme;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", ...style }}>
      <Text style={{ flex: 1, lineHeight: theme.leading }}>{left}</Text>
      {right ? <Text style={{ marginLeft: 12, flexShrink: 0, lineHeight: theme.leading, ...rightStyle }}>{right}</Text> : null}
    </View>
  );
}

/** "Label: a, b, c" for each skill group. One unlabelled line when the section has a single group. */
export function SkillLines({ groups, theme, labelStyle }: { groups: SkillGroup[]; theme: Theme; labelStyle: PdfStyle }) {
  const filled = groups
    .map((group) => ({ ...group, skills: group.skills.map((skill) => skill.trim()).filter(Boolean) }))
    .filter((group) => group.skills.length);
  if (!filled.length) return null;
  const single = filled.length === 1;
  return (
    <View>
      {filled.map((group, index) => (
        <Text key={group.id} style={{ marginTop: index ? theme.bulletGap + 1.5 : 0, lineHeight: theme.leading }}>
          {!single && group.label.trim() ? <Text style={labelStyle}>{`${group.label.trim()}: `}</Text> : null}
          {group.skills.join(", ")}
        </Text>
      ))}
    </View>
  );
}

// ---------- Sections ----------

/** Sections to draw, in order: hidden ones and ones with nothing to show are skipped. */
export function visibleSections(content: ResumeContent) {
  return content.sections
    .filter((section) => !section.hidden && section.title.trim())
    .map((section) => ({ section, entries: sectionEntries(section) }))
    .filter(({ section, entries }) =>
      section.kind === "skills" ? section.groups.some((group) => group.skills.some((skill) => skill.trim())) : entries.length > 0,
    );
}

function sectionEntries(section: Section): EntryModel[] {
  if (section.kind === "skills") return [];
  return section.items.filter((item) => !item.hidden).map(entryModel).filter(entryHasText);
}

/** Page 2 onward: the name and page number at the foot, so loose pages stay together. Nothing on page 1. */
export function PageFoot({ name, theme }: { name: string; theme: Theme }) {
  return (
    <Text
      fixed
      style={{
        position: "absolute",
        bottom: Math.max(14, theme.page.paddingBottom / 2 - 4),
        left: theme.page.paddingHorizontal,
        right: theme.page.paddingHorizontal,
        textAlign: "right",
        fontSize: theme.small - 0.5,
        color: COLOURS.muted,
      }}
      render={({ pageNumber, totalPages }) => (pageNumber > 1 ? `${name ? `${name} · ` : ""}Page ${pageNumber} of ${totalPages}` : "")}
    />
  );
}

export type TemplateRenderers = {
  /** The section heading. */
  Heading: (props: { title: string; first: boolean }) => ReactNode;
  /**
   * One entry, drawn with EntryBlock. `lead` is the section heading, on the
   * section's first entry; `spaced` is true for every entry after the first.
   */
  Entry: (props: { entry: EntryModel; lead?: ReactNode; spaced: boolean }) => ReactNode;
  skillLabelStyle: PdfStyle;
};

/**
 * The summary, then every visible section in the user's order, as one flat
 * list of blocks (see EntryBlock for why it's flat). A section heading never
 * ends a page alone: it travels with the section's first entry, or with the
 * summary or skills, which are short enough to keep whole.
 */
export function SectionList({ content, theme, options, renderers }: {
  content: ResumeContent;
  theme: Theme;
  options: RenderOptions;
  renderers: TemplateRenderers;
}) {
  const { Heading, Entry, skillLabelStyle } = renderers;
  const sections = visibleSections(content);
  const summary = content.summary?.trim();
  return (
    <View>
      {summary ? (
        <View wrap={false}>
          {Heading({ title: "Summary", first: true })}
          <Text style={{ lineHeight: theme.leading }}>{rich(summary, options)}</Text>
        </View>
      ) : null}
      {sections.map(({ section, entries }, sectionIndex) => {
        const heading = Heading({ title: section.title.trim(), first: !summary && sectionIndex === 0 });
        if (section.kind === "skills") {
          return (
            <View key={section.id} wrap={false}>
              {heading}
              <SkillLines groups={section.groups} theme={theme} labelStyle={skillLabelStyle} />
            </View>
          );
        }
        return (
          <Fragment key={section.id}>
            {entries.map((entry, index) => (
              <Fragment key={entry.id}>{Entry({ entry, lead: index === 0 ? heading : undefined, spaced: index > 0 })}</Fragment>
            ))}
          </Fragment>
        );
      })}
    </View>
  );
}
