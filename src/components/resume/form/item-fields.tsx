"use client";

import { TEXT_LIMITS, type ResumeItem } from "@/modules/resumes/content";

import { useFormContext } from "../editor/form-context";
import { fieldId, setItemField } from "../editor/updates";
import { DateField, TextField } from "./fields";
import { SkillsField } from "./skills-field";

/**
 * The heading fields of one entry, by kind. Bullets are edited by BulletList.
 * The first field carries fieldId(section, item), so "show me" links from the
 * ATS panel land on it.
 */
export function ItemFields({ sectionId, item }: { sectionId: string; item: ResumeItem }) {
  const { edit } = useFormContext();
  const first = fieldId(sectionId, item.id);
  const id = (name: string) => `${first}-${name}`;
  const set = (name: string, value: unknown) =>
    edit((content) => setItemField(content, sectionId, item.id, { [name]: value }), `${item.id}:${name}`);
  const text = (name: string, value: string, optional = false) => set(name, optional && !value ? null : value);

  if ("company" in item) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField id={first} label="Job title" value={item.title} onValue={(value) => text("title", value)} max={TEXT_LIMITS.short} placeholder="Backend intern" />
        <TextField id={id("company")} label="Company" value={item.company} onValue={(value) => text("company", value)} max={TEXT_LIMITS.short} placeholder="Razorpay" />
        <TextField id={id("location")} label="Location" optional value={item.location ?? ""} onValue={(value) => text("location", value, true)} max={TEXT_LIMITS.short} placeholder="Bengaluru" className="sm:col-span-2" />
        <DateField id={id("start")} label="Started" value={item.start} onValue={(value) => set("start", value)} />
        <DateField id={id("end")} label="Ended" value={item.current ? null : item.end} onValue={(value) => set("end", value)} disabled={item.current} />
        <label className="flex min-h-11 items-center gap-2.5 text-ui font-semibold text-ink sm:col-span-2">
          <input
            type="checkbox"
            checked={item.current}
            onChange={(event) => edit((content) => setItemField(content, sectionId, item.id, { current: event.target.checked, ...(event.target.checked ? { end: null } : {}) }))}
            className="size-5 accent-pine"
          />
          I work here now
        </label>
      </div>
    );
  }

  if ("institution" in item) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField id={first} label="School or university" value={item.institution} onValue={(value) => text("institution", value)} max={TEXT_LIMITS.short} className="sm:col-span-2" />
        <TextField id={id("degree")} label="Degree" optional value={item.degree ?? ""} onValue={(value) => text("degree", value, true)} max={TEXT_LIMITS.short} placeholder="B.Tech" />
        <TextField id={id("field")} label="Subject" optional value={item.field ?? ""} onValue={(value) => text("field", value, true)} max={TEXT_LIMITS.short} placeholder="Computer Science" />
        <DateField id={id("start")} label="Started" value={item.start} onValue={(value) => set("start", value)} />
        <DateField id={id("end")} label="Finished (or expected)" value={item.end} onValue={(value) => set("end", value)} />
        <TextField id={id("grade")} label="Grade" optional value={item.grade ?? ""} onValue={(value) => text("grade", value, true)} max={TEXT_LIMITS.short} placeholder="8.6 CGPA" className="sm:col-span-2" />
      </div>
    );
  }

  if ("techStack" in item) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField id={first} label="Project name" value={item.name} onValue={(value) => text("name", value)} max={TEXT_LIMITS.short} />
        <TextField id={id("url")} label="Link" optional value={item.url ?? ""} onValue={(value) => text("url", value, true)} max={TEXT_LIMITS.url} placeholder="github.com/you/project" inputMode="url" />
        <div className="sm:col-span-2">
          <SkillsField id={id("stack")} label="Built with" skills={item.techStack} onSkills={(value) => set("techStack", value)} />
        </div>
      </div>
    );
  }

  if ("issuer" in item) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField id={first} label="Certificate" value={item.name} onValue={(value) => text("name", value)} max={TEXT_LIMITS.short} className="sm:col-span-2" />
        <TextField id={id("issuer")} label="Issued by" optional value={item.issuer ?? ""} onValue={(value) => text("issuer", value, true)} max={TEXT_LIMITS.short} />
        <DateField id={id("date")} label="Issued" value={item.date} onValue={(value) => set("date", value)} />
        <TextField id={id("url")} label="Link" optional value={item.url ?? ""} onValue={(value) => text("url", value, true)} max={TEXT_LIMITS.url} inputMode="url" className="sm:col-span-2" />
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField id={first} label="Heading" value={item.heading} onValue={(value) => text("heading", value)} max={TEXT_LIMITS.short} placeholder="Smart India Hackathon finalist" className="sm:col-span-2" />
      <TextField id={id("subheading")} label="Detail" optional value={item.subheading ?? ""} onValue={(value) => text("subheading", value, true)} max={TEXT_LIMITS.short} placeholder="Team of 4, 1 of 40 teams" />
      <TextField id={id("date")} label="When" optional value={item.date ?? ""} onValue={(value) => text("date", value, true)} max={40} placeholder="Mar 2025" />
    </div>
  );
}
