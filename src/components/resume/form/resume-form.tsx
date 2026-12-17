"use client";

import { Add01Icon, ArrowDown01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { EnhancePrompt } from "@/components/resume/enhance-prompt";
import { Icon } from "@/components/ui/icon";
import { SECTION_KINDS, SECTION_TITLES, TEXT_LIMITS, newId, type ResumeContent } from "@/modules/resumes/content";

import { scopeKey, useFormContext } from "../editor/form-context";
import { addSection, fieldId, setBasics, setSummary } from "../editor/updates";
import { FlatButton, TextAreaField, TextField } from "./fields";
import { SectionBlock } from "./section-block";

/**
 * The whole resume as a form, on one paper sheet split by Line rules
 * (DESIGN.md › Review): contact details, summary, then each section in page
 * order, then "Add section". The live preview beside it shows the result.
 */
export function ResumeForm({ before }: { before?: ReactNode }) {
  const { content } = useFormContext();
  return (
    <div className="flex flex-col divide-y divide-line rounded-paper bg-paper shadow-paper forced-colors:border forced-colors:border-[CanvasText]">
      {before}
      <BasicsBlock content={content} />
      <SummaryBlock content={content} />
      {content.sections.map((section, index) => (
        <SectionBlock key={section.id} section={section} index={index} total={content.sections.length} />
      ))}
      <AddSection />
    </div>
  );
}

/** The collapsible heading row shared by Basics and Summary. */
function BlockToggle({ id, title, meta, open, onToggle }: { id: string; title: string; meta?: string; open: boolean; onToggle: () => void }) {
  return (
    <h3>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="group flex min-h-11 items-center gap-2 rounded-chip pr-2 text-left">
        <Icon icon={ArrowDown01Icon} size={18} className={`shrink-0 text-ink-3 transition-transform duration-150 ${open ? "" : "-rotate-90"}`} aria-hidden="true" />
        <span className="font-display text-heading leading-tight font-bold text-ink group-hover:text-pine-ink">{title}</span>
        {meta ? <span className="truncate text-meta font-semibold text-ink-3">{meta}</span> : null}
      </button>
    </h3>
  );
}

function BasicsBlock({ content }: { content: ResumeContent }) {
  const { edit, isOpen, setOpen, focusLater } = useFormContext();
  const open = isOpen("basics", "basics");
  const { basics } = content;
  const set = (patch: Partial<ResumeContent["basics"]>, key: string) => edit((current) => setBasics(current, patch), `basics:${key}`);
  const id = (name: string) => `${fieldId(null)}-${name}`;

  return (
    <section aria-label="Contact details" className="px-5 py-4 sm:px-6">
      <BlockToggle id="basics-panel" title="Contact details" meta={open ? undefined : [basics.name, basics.email].filter(Boolean).join(" · ")} open={open} onToggle={() => setOpen("basics", !open)} />
      <div id="basics-panel" hidden={!open} className="mt-3 grid gap-3 sm:grid-cols-2">
        <TextField id={id("name")} label="Full name" value={basics.name} max={TEXT_LIMITS.name} autoComplete="name" onValue={(value) => set({ name: value }, "name")} />
        <TextField id={id("headline")} label="Headline" value={basics.headline} max={TEXT_LIMITS.headline} placeholder="Backend engineer · Go, PostgreSQL" onValue={(value) => set({ headline: value }, "headline")} />
        <TextField id={id("email")} label="Email" type="email" value={basics.email} max={TEXT_LIMITS.contact} autoComplete="email" onValue={(value) => set({ email: value }, "email")} />
        <TextField id={id("phone")} label="Phone" type="tel" value={basics.phone} max={40} autoComplete="tel" placeholder="+91 98765 43210" onValue={(value) => set({ phone: value }, "phone")} />
        <TextField id={id("location")} label="Location" value={basics.location} max={TEXT_LIMITS.contact} placeholder="Pune, India" className="sm:col-span-2" onValue={(value) => set({ location: value }, "location")} />
        <fieldset className="flex flex-col gap-2 sm:col-span-2">
          <legend className="field-label mb-1">Links</legend>
          {basics.links.map((link, index) => (
            <div key={link.id} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-end gap-2 max-sm:grid-cols-1">
              <TextField
                id={id(`link-${link.id}-label`)}
                label={`Link ${index + 1} name`}
                value={link.label}
                max={40}
                placeholder="GitHub"
                onValue={(value) => set({ links: basics.links.map((entry) => (entry.id === link.id ? { ...entry, label: value } : entry)) }, `${link.id}:label`)}
              />
              <div className="flex min-w-0 items-end gap-1">
                <TextField
                  id={id(`link-${link.id}-url`)}
                  label={`Link ${index + 1} address`}
                  value={link.url}
                  max={TEXT_LIMITS.url}
                  inputMode="url"
                  placeholder="github.com/you"
                  className="flex-1"
                  onValue={(value) => set({ links: basics.links.map((entry) => (entry.id === link.id ? { ...entry, url: value } : entry)) }, `${link.id}:url`)}
                />
                <FlatButton
                  tone="danger"
                  icon={Delete02Icon}
                  label={`Remove ${link.label || `link ${index + 1}`}`}
                  onClick={() => {
                    edit((current) => setBasics(current, { links: current.basics.links.filter((entry) => entry.id !== link.id) }));
                    focusLater(`${id("add-link")}`);
                  }}
                >
                  Remove
                </FlatButton>
              </div>
            </div>
          ))}
          <div>
            <FlatButton
              id={id("add-link")}
              tone="pine"
              icon={Add01Icon}
              disabled={basics.links.length >= TEXT_LIMITS.links}
              onClick={() => {
                const link = { id: newId(), label: "", url: "" };
                edit((current) => setBasics(current, { links: [...current.basics.links, link] }));
                focusLater(id(`link-${link.id}-label`));
              }}
            >
              {basics.links.length >= TEXT_LIMITS.links ? `${TEXT_LIMITS.links} links is the most` : "Add a link"}
            </FlatButton>
          </div>
        </fieldset>
      </div>
    </section>
  );
}

function SummaryBlock({ content }: { content: ResumeContent }) {
  const { edit, isOpen, setOpen, enhance, busyScope, usage, prefill } = useFormContext();
  const open = isOpen("summary", "section");
  const scope = { kind: "summary" as const };
  const key = scopeKey(scope);
  return (
    <section aria-label="Summary" className="px-5 py-4 sm:px-6">
      <BlockToggle id="summary-panel" title="Summary" meta={content.summary ? undefined : "Empty"} open={open} onToggle={() => setOpen("summary", !open)} />
      <div id="summary-panel" hidden={!open} className="mt-3 flex flex-col gap-4">
        <TextAreaField
          id={`${fieldId(null)}-summary`}
          label="Two or three lines on who you are and what you’re aiming for"
          value={content.summary ?? ""}
          max={TEXT_LIMITS.summary}
          onValue={(value) => edit((current) => setSummary(current, value), "summary")}
        />
        <EnhancePrompt
          key={prefill?.key === key ? prefill.nonce : "base"}
          label="Enhance the summary with AI"
          placeholder="e.g. aiming for backend roles, 1 year of Go, like building payment systems"
          usage={usage}
          busy={busyScope === key}
          defaultOpen={prefill?.key === key}
          initialPrompt={prefill?.key === key ? prefill.prompt : undefined}
          onSubmit={(prompt) => enhance(scope, prompt)}
        />
      </div>
    </section>
  );
}

/** "Add section": one flat button per kind, so every choice is visible and needs one press. */
function AddSection() {
  const { content, edit, setOpen, focusLater } = useFormContext();
  const full = content.sections.length >= TEXT_LIMITS.sections;
  return (
    <section aria-labelledby="add-section" className="px-5 py-4 sm:px-6">
      <h3 id="add-section" tabIndex={-1} className="field-label">
        {full ? `${TEXT_LIMITS.sections} sections is the most a resume can have` : "Add a section"}
      </h3>
      {full ? null : (
        <div className="-ml-3 mt-1 flex flex-wrap">
          {SECTION_KINDS.map((kind) => (
            <FlatButton
              key={kind}
              tone="pine"
              icon={Add01Icon}
              onClick={() => {
                let sectionId = "";
                edit((current) => {
                  const result = addSection(current, kind);
                  sectionId = result.sectionId;
                  return result.content;
                });
                setOpen(sectionId, true);
                focusLater(fieldId(sectionId));
              }}
            >
              {kind === "custom" ? "Other (awards, activities…)" : SECTION_TITLES[kind]}
            </FlatButton>
          ))}
        </div>
      )}
    </section>
  );
}
