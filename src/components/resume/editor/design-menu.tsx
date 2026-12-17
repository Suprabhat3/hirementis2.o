"use client";

import { ArrowDown01Icon, PaintBoardIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useId } from "react";

import { Icon } from "@/components/ui/icon";
import { FONT_SIZE_LABELS, PAPER_LABELS, SPACING_LABELS, TEMPLATES } from "@/modules/resumes/config";
import {
  ACCENTS,
  FONT_SIZES,
  PAPERS,
  SPACINGS,
  TEMPLATE_KEYS,
  type AccentKey,
  type ResumeDesign,
  type TemplateKey,
} from "@/modules/resumes/content";

/*
 * Template and Design menus in the editor header. Each is a native popover
 * (Esc, light dismiss and focus return for free) holding real radio inputs,
 * so arrow keys move between options. Changes apply at once; Undo reverts them.
 */

const TRIGGER = "hm-resume-menu-trigger btn btn-clay min-h-11 px-4 text-ui";

export function TemplateMenu({ value, onChange }: { value: TemplateKey; onChange: (value: TemplateKey) => void }) {
  const menuId = useId();
  const name = useId();
  return (
    <>
      <button type="button" popoverTarget={menuId} className={TRIGGER}>
        Template: {TEMPLATES[value].label}
        <Icon icon={ArrowDown01Icon} size={16} aria-hidden="true" />
      </button>
      <div id={menuId} popover="auto" className="hm-resume-menu">
        <fieldset>
          <legend className="mb-2 font-display text-heading font-bold text-ink">Template</legend>
          <p className="mb-3 text-meta text-ink-2">All three are one column with plain text, so ATS software reads them well.</p>
          <div className="flex flex-col gap-1">
            {TEMPLATE_KEYS.map((key) => (
              <label
                key={key}
                className="flex cursor-pointer items-start gap-3 rounded-well px-3 py-2.5 hover:bg-paper-tint has-[input:checked]:bg-mint-wash has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-pine"
              >
                <input type="radio" name={name} value={key} checked={value === key} onChange={() => onChange(key)} className="sr-only" />
                <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border ${value === key ? "border-pine bg-pine text-paper" : "border-line-strong"}`}>
                  {value === key ? <Icon icon={Tick02Icon} size={14} aria-hidden="true" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block text-ui font-semibold text-ink">{TEMPLATES[key].label}</span>
                  <span className="block text-meta text-ink-2">{TEMPLATES[key].description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </>
  );
}

export function DesignMenu({ value, onChange }: { value: ResumeDesign; onChange: (patch: Partial<ResumeDesign>) => void }) {
  const menuId = useId();
  const base = useId();
  return (
    <>
      <button type="button" popoverTarget={menuId} className={TRIGGER}>
        <Icon icon={PaintBoardIcon} size={18} aria-hidden="true" />
        Design
        <Icon icon={ArrowDown01Icon} size={16} aria-hidden="true" />
      </button>
      <div id={menuId} popover="auto" className="hm-resume-menu">
        <h2 className="mb-3 font-display text-heading font-bold text-ink">Design</h2>
        <div className="flex flex-col gap-5">
          <fieldset>
            <legend className="field-label mb-2">Accent colour</legend>
            <div className="grid grid-cols-2 gap-1">
              {(Object.keys(ACCENTS) as AccentKey[]).map((key) => (
                <label
                  key={key}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-well px-2.5 text-meta font-semibold text-ink-2 hover:bg-paper-tint has-[input:checked]:bg-mint-wash has-[input:checked]:text-pine-ink has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-pine"
                >
                  <input type="radio" name={`${base}-accent`} checked={value.accent === key} onChange={() => onChange({ accent: key })} className="sr-only" />
                  {/* The swatch is a sample of the colour on the page; the name says which. */}
                  <span aria-hidden="true" className="size-6 shrink-0 rounded-full ring-2 ring-paper outline outline-1 outline-line-strong" style={{ background: ACCENTS[key].hex }} />
                  {ACCENTS[key].label}
                  {value.accent === key ? <Icon icon={Tick02Icon} size={16} className="ml-auto" aria-hidden="true" /> : null}
                </label>
              ))}
            </div>
          </fieldset>
          <Segmented legend="Text size" name={`${base}-size`} options={FONT_SIZES} labels={FONT_SIZE_LABELS} value={value.fontSize} onChange={(fontSize) => onChange({ fontSize })} />
          <Segmented legend="Spacing" name={`${base}-spacing`} options={SPACINGS} labels={SPACING_LABELS} value={value.spacing} onChange={(spacing) => onChange({ spacing })} />
          <Segmented legend="Paper" name={`${base}-paper`} options={PAPERS} labels={PAPER_LABELS} value={value.paper} onChange={(paper) => onChange({ paper })} />
        </div>
      </div>
    </>
  );
}

/** A pressed pill track of radio options (DESIGN.md › Segmented control). */
export function Segmented<T extends string>({
  legend,
  name,
  options,
  labels,
  value,
  onChange,
  hideLegend,
}: {
  legend: string;
  name: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
  hideLegend?: boolean;
}) {
  return (
    <fieldset>
      <legend className={hideLegend ? "sr-only" : "field-label mb-2"}>{legend}</legend>
      <div className="hm-segmented">
        {options.map((option) => (
          <label key={option}>
            <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
            {labels[option]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
