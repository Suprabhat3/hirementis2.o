"use client";

import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  Delete02Icon,
  ViewIcon,
  ViewOffSlashIcon,
} from "@hugeicons/core-free-icons";

import { EnhancePrompt } from "@/components/resume/enhance-prompt";
import { Icon } from "@/components/ui/icon";
import {
  SECTION_TITLES,
  TEXT_LIMITS,
  formatDateRange,
  formatResumeDate,
  itemLabel,
  placeholdersIn,
  itemTexts,
  type ResumeItem,
  type Section,
} from "@/modules/resumes/content";

import { scopeKey, useFormContext } from "../editor/form-context";
import {
  addGroup,
  addItem,
  fieldId,
  mapSection,
  moveGroup,
  moveItem,
  moveSection,
  removeGroup,
  removeItem,
  removeSection,
  setGroup,
  setItemField,
} from "../editor/updates";
import { BulletList } from "./bullet-list";
import { FlatButton, TextField } from "./fields";
import { ItemFields } from "./item-fields";
import { SkillsField } from "./skills-field";

/** Example rough facts for each kind of section, shown in its Enhance prompt. */
const ENHANCE_EXAMPLES: Record<Section["kind"], string> = {
  experience: "e.g. made the bullets shorter and lead with results",
  education: "e.g. add my final-year project and that I was class rep",
  projects: "e.g. say it handles 2k users a day and I built the API alone",
  skills: "e.g. group these into languages, tools and databases",
  certifications: "e.g. order these by how relevant they are to backend roles",
  custom: "e.g. won 2nd place at a college hackathon with 3 friends",
};

const ITEM_EXAMPLE = "e.g. made the checkout page, 2 interns under me, cut load time a lot";

function itemMeta(item: ResumeItem) {
  if ("company" in item || "institution" in item) return formatDateRange(item.start, item.end, "current" in item ? item.current : false);
  if ("issuer" in item) return [item.issuer, formatResumeDate(item.date)].filter(Boolean).join(" · ");
  if ("techStack" in item) return item.techStack.slice(0, 4).join(", ");
  return item.date ?? "";
}

/**
 * One section of the resume in the form: a disclosure row with its title,
 * then (open) its title field, actions, Enhance prompt and entries. Hidden
 * sections stay in the form, dimmed, and are left off the page.
 */
export function SectionBlock({ section, index, total }: { section: Section; index: number; total: number }) {
  const { edit, isOpen, setOpen, enhance, busyScope, usage, prefill, focusLater, announce } = useFormContext();
  const open = isOpen(section.id, "section");
  const panelId = `section-panel-${section.id}`;
  const headingId = `section-heading-${section.id}`;
  const count = section.kind === "skills" ? section.groups.reduce((total, group) => total + group.skills.length, 0) : section.items.length;
  const countWord = section.kind === "skills" ? (count === 1 ? "skill" : "skills") : count === 1 ? "entry" : "entries";
  const scope = { kind: "section" as const, sectionId: section.id };
  const key = scopeKey(scope);
  const title = section.title || SECTION_TITLES[section.kind];

  function removeThis() {
    edit((content) => removeSection(content, section.id));
    announce(`${title} section removed. Undo brings it back.`);
    focusLater("add-section");
  }

  return (
    <section aria-labelledby={headingId} className={`px-5 py-4 sm:px-6 ${section.hidden ? "bg-paper-tint" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 id={headingId} className="min-w-0">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen(section.id, !open)}
            className="group flex min-h-11 items-center gap-2 rounded-chip pr-2 text-left"
          >
            <Icon icon={ArrowDown01Icon} size={18} className={`shrink-0 text-ink-3 transition-transform duration-150 ${open ? "" : "-rotate-90"}`} aria-hidden="true" />
            <span className="font-display text-heading leading-tight font-bold text-ink group-hover:text-pine-ink">{title}</span>
            <span className="text-meta font-semibold text-ink-3 tabular-nums">
              {count} {countWord}
            </span>
            {section.hidden ? <span className="rounded-[10px] bg-sunken px-2 py-0.5 text-label font-semibold text-ink-2">Hidden</span> : null}
          </button>
        </h3>
        <div className="-mr-2 flex flex-wrap items-center">
          <FlatButton size="sm" icon={ArrowUp01Icon} disabled={index === 0} onClick={() => edit((content) => moveSection(content, section.id, -1))} label={`Move ${title} up`}>
            Move up
          </FlatButton>
          <FlatButton size="sm" icon={ArrowDown01Icon} disabled={index === total - 1} onClick={() => edit((content) => moveSection(content, section.id, 1))} label={`Move ${title} down`}>
            Move down
          </FlatButton>
          <FlatButton
            size="sm"
            icon={section.hidden ? ViewIcon : ViewOffSlashIcon}
            onClick={() => edit((content) => mapSection(content, section.id, (current) => ({ ...current, hidden: !current.hidden })))}
            label={section.hidden ? `Show ${title} on the page` : `Hide ${title} from the page`}
          >
            {section.hidden ? "Show" : "Hide"}
          </FlatButton>
        </div>
      </div>

      <div id={panelId} hidden={!open} className="mt-3 flex flex-col gap-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <TextField
            id={fieldId(section.id)}
            label="Section heading"
            value={section.title}
            max={TEXT_LIMITS.sectionTitle}
            hint="Standard headings like “Experience” are easiest for ATS software to read."
            onValue={(value) => edit((content) => mapSection(content, section.id, (current) => ({ ...current, title: value })), `${section.id}:title`)}
          />
        </div>

        <EnhancePrompt
          key={prefill?.key === key ? prefill.nonce : "base"}
          label={`Enhance ${title} with AI`}
          placeholder={ENHANCE_EXAMPLES[section.kind]}
          usage={usage}
          busy={busyScope === key}
          defaultOpen={prefill?.key === key}
          initialPrompt={prefill?.key === key ? prefill.prompt : undefined}
          onSubmit={(prompt) => enhance(scope, prompt)}
        />

        {section.kind === "skills" ? <SkillGroups section={section} /> : <ItemList section={section} />}

        <div className="flex justify-end border-t border-line pt-2">
          <FlatButton tone="danger" icon={Delete02Icon} onClick={removeThis}>
            Remove {title} section
          </FlatButton>
        </div>
      </div>
    </section>
  );
}

function ItemList({ section }: { section: Exclude<Section, { kind: "skills" }> }) {
  const { edit, setOpen, focusLater, announce } = useFormContext();
  const items = section.items as ResumeItem[];
  const full = items.length >= TEXT_LIMITS.entriesPerSection;

  function add() {
    let newItemId: string | null = null;
    edit((content) => {
      const result = addItem(content, section.id);
      newItemId = result.itemId;
      return result.content;
    });
    if (newItemId) {
      setOpen(newItemId, true);
      focusLater(fieldId(section.id, newItemId));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {items.length ? (
        <ul className="flex flex-col divide-y divide-line rounded-well border border-line">
          {items.map((item, index) => (
            <ItemBlock
              key={item.id}
              sectionId={section.id}
              item={item}
              index={index}
              total={items.length}
              onRemove={() => {
                const next = items[index + 1] ?? items[index - 1];
                edit((content) => removeItem(content, section.id, item.id));
                announce(`${itemLabel(item)} removed. Undo brings it back.`);
                focusLater(next ? `item-toggle-${next.id}` : `${section.id}-add-entry`);
              }}
            />
          ))}
        </ul>
      ) : (
        <p className="text-meta text-ink-3">Nothing in this section yet.</p>
      )}
      <div>
        <FlatButton id={`${section.id}-add-entry`} tone="pine" icon={Add01Icon} onClick={add} disabled={full}>
          {full ? `${TEXT_LIMITS.entriesPerSection} entries is the most` : `Add to ${section.title || SECTION_TITLES[section.kind]}`}
        </FlatButton>
      </div>
    </div>
  );
}

function ItemBlock({
  sectionId,
  item,
  index,
  total,
  onRemove,
}: {
  sectionId: string;
  item: ResumeItem;
  index: number;
  total: number;
  onRemove: () => void;
}) {
  const { edit, isOpen, setOpen, enhance, busyScope, usage, prefill } = useFormContext();
  const open = isOpen(item.id, "item");
  const name = itemLabel(item);
  const meta = itemMeta(item);
  const panelId = `item-panel-${item.id}`;
  const scope = { kind: "item" as const, sectionId, itemId: item.id };
  const key = scopeKey(scope);
  const blanks = itemTexts(item).reduce((total, text) => total + placeholdersIn(text).length, 0);

  return (
    <li className={item.hidden ? "bg-paper-tint" : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 px-2 py-1">
        <button
          type="button"
          id={`item-toggle-${item.id}`}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(item.id, !open)}
          className="group flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-chip px-2 text-left hover:bg-paper-tint"
        >
          <Icon icon={ArrowDown01Icon} size={16} className={`shrink-0 text-ink-3 transition-transform duration-150 ${open ? "" : "-rotate-90"}`} aria-hidden="true" />
          <span className="min-w-0">
            <span className={`block truncate text-ui font-semibold ${item.hidden ? "text-ink-3" : "text-ink"}`}>{name}</span>
            {meta || item.hidden || blanks ? (
              <span className="block truncate text-label text-ink-3">
                {[item.hidden ? "Hidden" : null, blanks ? `${blanks} ${blanks === 1 ? "blank" : "blanks"} to fill` : null, meta].filter(Boolean).join(" · ")}
              </span>
            ) : null}
          </span>
        </button>
        <div className="flex flex-wrap items-center">
          <FlatButton size="sm" icon={ArrowUp01Icon} disabled={index === 0} onClick={() => edit((content) => moveItem(content, sectionId, item.id, -1))} label={`Move ${name} up`}>
            Up
          </FlatButton>
          <FlatButton size="sm" icon={ArrowDown01Icon} disabled={index === total - 1} onClick={() => edit((content) => moveItem(content, sectionId, item.id, 1))} label={`Move ${name} down`}>
            Down
          </FlatButton>
          <FlatButton
            size="sm"
            icon={item.hidden ? ViewIcon : ViewOffSlashIcon}
            onClick={() => edit((content) => setItemField(content, sectionId, item.id, { hidden: !item.hidden }))}
            label={item.hidden ? `Show ${name} on the page` : `Hide ${name} from the page`}
          >
            {item.hidden ? "Show" : "Hide"}
          </FlatButton>
          <FlatButton size="sm" tone="danger" icon={Delete02Icon} onClick={onRemove} label={`Remove ${name}`}>
            Remove
          </FlatButton>
        </div>
      </div>
      <div id={panelId} hidden={!open} className="flex flex-col gap-4 border-t border-line px-4 pt-4 pb-5">
        <ItemFields sectionId={sectionId} item={item} />
        {"bullets" in item ? <BulletList sectionId={sectionId} itemId={item.id} entryName={name} bullets={item.bullets} /> : null}
        <EnhancePrompt
          key={prefill?.key === key ? prefill.nonce : "base"}
          label={`Enhance ${name} with AI`}
          placeholder={ITEM_EXAMPLE}
          usage={usage}
          busy={busyScope === key}
          defaultOpen={prefill?.key === key}
          initialPrompt={prefill?.key === key ? prefill.prompt : undefined}
          onSubmit={(prompt) => enhance(scope, prompt)}
        />
      </div>
    </li>
  );
}

function SkillGroups({ section }: { section: Extract<Section, { kind: "skills" }> }) {
  const { edit, focusLater } = useFormContext();
  const full = section.groups.length >= TEXT_LIMITS.skillGroups;

  function add() {
    let groupId = "";
    edit((content) => {
      const result = addGroup(content, section.id);
      groupId = result.groupId;
      return result.content;
    });
    focusLater(`${fieldId(section.id, groupId)}-label`);
  }

  return (
    <div className="flex flex-col gap-4">
      {section.groups.map((group, index) => {
        const base = fieldId(section.id, group.id);
        const name = group.label || `Group ${index + 1}`;
        return (
          <div key={group.id} className="flex flex-col gap-3 rounded-well border border-line p-4">
            <TextField
              id={`${base}-label`}
              label="Group name"
              optional
              value={group.label}
              max={TEXT_LIMITS.sectionTitle}
              placeholder="Languages"
              hint={section.groups.length === 1 ? "Leave it blank to list the skills without a name." : undefined}
              onValue={(value) => edit((content) => setGroup(content, section.id, group.id, { label: value }), `${group.id}:label`)}
            />
            <SkillsField id={base} label={`Skills in ${name}`} skills={group.skills} onSkills={(skills) => edit((content) => setGroup(content, section.id, group.id, { skills }))} />
            <div className="-ml-2 flex flex-wrap">
              <FlatButton size="sm" icon={ArrowUp01Icon} disabled={index === 0} onClick={() => edit((content) => moveGroup(content, section.id, group.id, -1))} label={`Move ${name} up`}>
                Move up
              </FlatButton>
              <FlatButton size="sm" icon={ArrowDown01Icon} disabled={index === section.groups.length - 1} onClick={() => edit((content) => moveGroup(content, section.id, group.id, 1))} label={`Move ${name} down`}>
                Move down
              </FlatButton>
              <FlatButton size="sm" tone="danger" icon={Delete02Icon} onClick={() => edit((content) => removeGroup(content, section.id, group.id))} label={`Remove ${name}`}>
                Remove group
              </FlatButton>
            </div>
          </div>
        );
      })}
      <div>
        <FlatButton tone="pine" icon={Add01Icon} onClick={add} disabled={full}>
          {section.groups.length ? "Add a skill group" : "Add skills"}
        </FlatButton>
      </div>
    </div>
  );
}
