"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft02Icon } from "@hugeicons/core-free-icons";

import { FormNotice, SubmitButton } from "@/components/auth/fields";
import { Icon } from "@/components/ui/icon";
import { UnsavedChangesGuard } from "@/components/ui/unsaved-changes";
import { saveReview } from "@/modules/onboarding/actions";
import { formatMonthYear, type MonthYear } from "@/modules/onboarding/month-year";
import { reviewSchema, toFieldErrors, type FieldErrors, type ReviewInput } from "@/modules/onboarding/schemas";
import { ONBOARDING_STEPS } from "@/modules/onboarding/steps";

import { EntryRow, Input, MonthYearField, SectionHeading, SkillsEditor, TextArea } from "./review-fields";
import {
  blankCertification,
  blankEducation,
  blankExperience,
  blankProject,
  formFromInput,
  inputFromForm,
  type ReviewForm as FormState,
} from "./review-state";

type ListKey = "experiences" | "educations" | "projects" | "certifications";

function dateRange(start: MonthYear, end: MonthYear, current = false) {
  const from = formatMonthYear(start);
  const to = current ? "Present" : formatMonthYear(end);
  return from && to ? `${from} – ${to}` : from || to;
}

/**
 * Step 3: the profile as one paper sheet, either filled from the resume or
 * empty for typing by hand. Nothing is saved until "Save my profile".
 */
/**
 * `editing`: onboarding is already done (opened from the dashboard), so saving returns there.
 * `unsavedFromStart`: the sheet holds something not yet saved before any edit
 * (a newly uploaded resume while editing), so leaving asks even untouched.
 */
export function ReviewForm({
  initial,
  editing = false,
  unsavedFromStart = false,
}: {
  initial: ReviewInput;
  editing?: boolean;
  unsavedFromStart?: boolean;
}) {
  const [form, setForm] = useState<FormState>(() => formFromInput(initial));
  // What was loaded, in the shape that gets saved, to tell whether anything changed.
  const [loaded] = useState(() => JSON.stringify(inputFromForm(formFromInput(initial))));
  const dirty = useMemo(() => unsavedFromStart || JSON.stringify(inputFromForm(form)) !== loaded, [unsavedFromStart, form, loaded]);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<{ errors: FieldErrors; message?: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const noticeRef = useRef<HTMLDivElement>(null);
  const saveBarRef = useRef<HTMLDivElement>(null);

  // The sticky save bar covers the bottom of the screen, so keep focused
  // fields scrolled clear of it (scroll-padding applies to focus scrolling).
  useEffect(() => {
    const bar = saveBarRef.current;
    if (!bar) return;
    const root = document.documentElement;
    const apply = () => {
      root.style.scrollPaddingBottom = `${bar.offsetHeight + 16}px`;
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.scrollPaddingBottom = "";
    };
  }, []);

  // After the first save attempt, errors follow the form live, so fixing a
  // field clears its message straight away.
  const errors = useMemo<FieldErrors>(() => {
    if (!submitted) return {};
    const result = reviewSchema.safeParse(inputFromForm(form));
    return result.success ? (serverErrors?.errors ?? {}) : toFieldErrors(result.error);
  }, [form, submitted, serverErrors]);
  const errorCount = Object.keys(errors).length;

  const err = (list: ListKey, index: number, field: string) => errors[`${list}.${index}.${field}`];
  const entryHasError = (list: ListKey, index: number) => Object.keys(errors).some((key) => key.startsWith(`${list}.${index}.`));

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateItem<L extends ListKey>(list: L, index: number, patch: Partial<FormState[L][number]>) {
    setForm((current) => ({
      ...current,
      [list]: current[list].map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function addItem<L extends ListKey>(list: L, item: FormState[L][number]) {
    setForm((current) => ({ ...current, [list]: [...current[list], item] }));
    setOpen((current) => new Set(current).add(item.key));
  }

  function removeItem(list: ListKey, index: number) {
    setForm((current) => ({ ...current, [list]: current[list].filter((_, i) => i !== index) }));
  }

  function toggle(key: string) {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const isOpen = (list: ListKey, index: number, key: string) => open.has(key) || entryHasError(list, index);

  function onSave() {
    const input = inputFromForm(form);
    setSubmitted(true);
    setServerErrors(null);
    const result = reviewSchema.safeParse(input);
    if (!result.success) {
      requestAnimationFrame(() => noticeRef.current?.focus());
      return;
    }
    startSaving(async () => {
      // On success the action redirects to the finish page.
      const response = await saveReview(input);
      if (response) {
        setServerErrors({ errors: response.errors, message: response.message });
        requestAnimationFrame(() => noticeRef.current?.focus());
      }
    });
  }

  return (
    <>
      {/* Beside the form, not in it: the dialog has its own form. */}
      <UnsavedChangesGuard dirty={dirty} />
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
      className="flex flex-col gap-8"
    >
      {errorCount || serverErrors?.message ? (
        <div ref={noticeRef} tabIndex={-1} className="outline-none">
          <FormNotice tone="error">
            {serverErrors?.message ??
              (errorCount === 1 ? "One detail needs fixing. It’s marked below." : `${errorCount} details need fixing. They’re marked below.`)}
          </FormNotice>
        </div>
      ) : null}

      {/* The profile is long text, so it lives on paper (DESIGN.md › Materials). */}
      <div className="flex flex-col gap-10 rounded-paper bg-paper px-5 py-7 shadow-paper sm:px-10 sm:py-10 forced-colors:border forced-colors:border-[CanvasText]">
        <section aria-labelledby="basics-title" className="flex flex-col gap-5">
          <SectionHeading id="basics-title" title="The basics" />
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
            <Input
              id="headline"
              label="Headline"
              optional
              placeholder="Final-year CS student who builds web apps"
              value={form.headline}
              onValue={(value) => update("headline", value)}
              error={errors.headline}
            />
            <Input
              id="years"
              label="Years of work"
              optional
              inputMode="decimal"
              placeholder="0"
              value={form.yearsExperience}
              onValue={(value) => update("yearsExperience", value)}
              error={errors.yearsExperience}
            />
          </div>
          <TextArea
            id="summary"
            label="Summary"
            optional
            hint="Two or three sentences about what you do and what you’re good at."
            value={form.summary}
            onValue={(value) => update("summary", value)}
            error={errors.summary}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["github", "GitHub", "github.com/you"],
                ["linkedin", "LinkedIn", "linkedin.com/in/you"],
                ["portfolio", "Portfolio", "you.dev"],
                ["other", "Other link", "A blog, Behance, Kaggle…"],
              ] as const
            ).map(([key, label, placeholder]) => (
              <Input
                key={key}
                id={`link-${key}`}
                label={label}
                optional
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder={placeholder}
                value={form.links[key]}
                onValue={(value) => update("links", { ...form.links, [key]: value })}
                error={errors[`links.${key}`]}
              />
            ))}
          </div>
        </section>

        <section aria-labelledby="experience-title" className="flex flex-col gap-3 border-t border-line pt-8">
          <SectionHeading
            id="experience-title"
            title="Experience"
            count={form.experiences.length}
            onAdd={() => addItem("experiences", blankExperience())}
            addLabel="Add experience"
          />
          {form.experiences.length ? (
            <ul>
              {form.experiences.map((item, index) => (
                <EntryRow
                  key={item.key}
                  name="experience"
                  summary={[item.title, item.company].filter(Boolean).join(" at ")}
                  meta={dateRange(item.start, item.end, item.current)}
                  open={isOpen("experiences", index, item.key)}
                  onToggle={() => toggle(item.key)}
                  onRemove={() => removeItem("experiences", index)}
                  hasError={entryHasError("experiences", index)}
                >
                  <Input id={`${item.key}-title`} label="Job title" value={item.title} onValue={(title) => updateItem("experiences", index, { title })} error={err("experiences", index, "title")} />
                  <Input id={`${item.key}-company`} label="Company" value={item.company} onValue={(company) => updateItem("experiences", index, { company })} error={err("experiences", index, "company")} />
                  <MonthYearField id={`${item.key}-start`} label="Started" value={item.start} onValue={(start) => updateItem("experiences", index, { start })} error={err("experiences", index, "startDate")} />
                  <div className="flex flex-col gap-2">
                    <MonthYearField id={`${item.key}-end`} label="Ended" value={item.end} onValue={(end) => updateItem("experiences", index, { end })} error={err("experiences", index, "endDate")} disabled={item.current} />
                    <label className="flex min-h-11 items-center gap-2.5 text-ui font-medium text-ink">
                      <input type="checkbox" className="size-5" checked={item.current} onChange={(event) => updateItem("experiences", index, { current: event.target.checked })} />
                      I work here now
                    </label>
                  </div>
                  <TextArea
                    id={`${item.key}-highlights`}
                    label="What you did"
                    optional
                    hint="One achievement per line."
                    className="sm:col-span-2"
                    value={item.highlights}
                    onValue={(highlights) => updateItem("experiences", index, { highlights })}
                    error={Object.entries(errors).find(([key]) => key.startsWith(`experiences.${index}.highlights`))?.[1]}
                  />
                </EntryRow>
              ))}
            </ul>
          ) : (
            <p className="text-ui text-ink-2">No jobs or internships yet. Add any you’ve had, including part-time work.</p>
          )}
        </section>

        <section aria-labelledby="education-title" className="flex flex-col gap-3 border-t border-line pt-8">
          <SectionHeading
            id="education-title"
            title="Education"
            count={form.educations.length}
            onAdd={() => addItem("educations", blankEducation())}
            addLabel="Add education"
          />
          {form.educations.length ? (
            <ul>
              {form.educations.map((item, index) => (
                <EntryRow
                  key={item.key}
                  name="education"
                  summary={[item.degree, item.institution].filter(Boolean).join(", ")}
                  meta={dateRange(item.start, item.end)}
                  open={isOpen("educations", index, item.key)}
                  onToggle={() => toggle(item.key)}
                  onRemove={() => removeItem("educations", index)}
                  hasError={entryHasError("educations", index)}
                >
                  <Input id={`${item.key}-institution`} label="School or university" className="sm:col-span-2" value={item.institution} onValue={(institution) => updateItem("educations", index, { institution })} error={err("educations", index, "institution")} />
                  <Input id={`${item.key}-degree`} label="Degree" optional placeholder="B.Tech" value={item.degree} onValue={(degree) => updateItem("educations", index, { degree })} error={err("educations", index, "degree")} />
                  <Input id={`${item.key}-field`} label="Field of study" optional placeholder="Computer science" value={item.field} onValue={(field) => updateItem("educations", index, { field })} error={err("educations", index, "field")} />
                  <MonthYearField id={`${item.key}-start`} label="Started" value={item.start} onValue={(start) => updateItem("educations", index, { start })} error={err("educations", index, "startDate")} />
                  <MonthYearField id={`${item.key}-end`} label="Finished (or expected)" value={item.end} onValue={(end) => updateItem("educations", index, { end })} error={err("educations", index, "endDate")} />
                  <Input id={`${item.key}-grade`} label="Grade" optional placeholder="8.4 CGPA" value={item.grade} onValue={(grade) => updateItem("educations", index, { grade })} error={err("educations", index, "grade")} />
                </EntryRow>
              ))}
            </ul>
          ) : (
            <p className="text-ui text-ink-2">No education added yet.</p>
          )}
        </section>

        <section aria-labelledby="projects-title" className="flex flex-col gap-3 border-t border-line pt-8">
          <SectionHeading
            id="projects-title"
            title="Projects"
            count={form.projects.length}
            onAdd={() => addItem("projects", blankProject())}
            addLabel="Add project"
          />
          {form.projects.length ? (
            <ul>
              {form.projects.map((item, index) => (
                <EntryRow
                  key={item.key}
                  name="project"
                  summary={item.name}
                  meta={item.techStack}
                  open={isOpen("projects", index, item.key)}
                  onToggle={() => toggle(item.key)}
                  onRemove={() => removeItem("projects", index)}
                  hasError={entryHasError("projects", index)}
                >
                  <Input id={`${item.key}-name`} label="Project name" value={item.name} onValue={(name) => updateItem("projects", index, { name })} error={err("projects", index, "name")} />
                  <Input id={`${item.key}-url`} label="Link" optional type="url" inputMode="url" spellCheck={false} placeholder="github.com/you/project" value={item.url} onValue={(url) => updateItem("projects", index, { url })} error={err("projects", index, "url")} />
                  <Input id={`${item.key}-stack`} label="Built with" optional hint="Separate with commas." placeholder="Next.js, Postgres" className="sm:col-span-2" value={item.techStack} onValue={(techStack) => updateItem("projects", index, { techStack })} error={Object.entries(errors).find(([key]) => key.startsWith(`projects.${index}.techStack`))?.[1]} />
                  <TextArea id={`${item.key}-description`} label="What it does" optional className="sm:col-span-2" value={item.description} onValue={(description) => updateItem("projects", index, { description })} error={err("projects", index, "description")} />
                </EntryRow>
              ))}
            </ul>
          ) : (
            <p className="text-ui text-ink-2">No projects yet. College, personal and open-source projects all count.</p>
          )}
        </section>

        <section aria-labelledby="certifications-title" className="flex flex-col gap-3 border-t border-line pt-8">
          <SectionHeading
            id="certifications-title"
            title="Certificates"
            count={form.certifications.length}
            onAdd={() => addItem("certifications", blankCertification())}
            addLabel="Add certificate"
          />
          {form.certifications.length ? (
            <ul>
              {form.certifications.map((item, index) => (
                <EntryRow
                  key={item.key}
                  name="certificate"
                  summary={item.name}
                  meta={[item.issuer, formatMonthYear(item.issued)].filter(Boolean).join(" · ")}
                  open={isOpen("certifications", index, item.key)}
                  onToggle={() => toggle(item.key)}
                  onRemove={() => removeItem("certifications", index)}
                  hasError={entryHasError("certifications", index)}
                >
                  <Input id={`${item.key}-name`} label="Certificate" value={item.name} onValue={(name) => updateItem("certifications", index, { name })} error={err("certifications", index, "name")} />
                  <Input id={`${item.key}-issuer`} label="Issued by" optional placeholder="AWS" value={item.issuer} onValue={(issuer) => updateItem("certifications", index, { issuer })} error={err("certifications", index, "issuer")} />
                  <MonthYearField id={`${item.key}-issued`} label="Issued" value={item.issued} onValue={(issued) => updateItem("certifications", index, { issued })} error={err("certifications", index, "issuedAt")} />
                  <Input id={`${item.key}-url`} label="Link" optional type="url" inputMode="url" spellCheck={false} value={item.url} onValue={(url) => updateItem("certifications", index, { url })} error={err("certifications", index, "url")} />
                </EntryRow>
              ))}
            </ul>
          ) : (
            <p className="text-ui text-ink-2">No certificates yet.</p>
          )}
        </section>

        <section aria-labelledby="skills-title" className="flex flex-col gap-4 border-t border-line pt-8">
          <SectionHeading id="skills-title" title="Skills" count={form.skills.length} />
          <SkillsEditor
            skills={form.skills}
            onChange={(skills) => update("skills", skills)}
            error={Object.entries(errors).find(([key]) => key.startsWith("skills"))?.[1]}
          />
        </section>
      </div>

      {/* Save stays in reach on long profiles. It sits on the ground, not on the paper. */}
      {/* One compact row on phones too, so it hides as little of the form as possible. */}
      <div
        ref={saveBarRef}
        className="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 border-t border-line bg-ground px-4 py-3 sm:-mx-6 sm:px-6 sm:py-4"
      >
        <Link href={ONBOARDING_STEPS[1].path} className="quiet-link inline-flex min-h-11 shrink-0 items-center gap-2 no-underline hover:underline">
          <Icon icon={ArrowLeft02Icon} size={18} aria-hidden="true" />
          Back<span className="sr-only sm:not-sr-only">&nbsp;to resume</span>
        </Link>
        <div className="min-w-0 flex-1 sm:w-[280px] sm:flex-none">
          <SubmitButton pending={saving} pendingLabel="Saving your profile…">
            {editing ? "Save changes" : "Save my profile"}
          </SubmitButton>
        </div>
      </div>
    </form>
    </>
  );
}
