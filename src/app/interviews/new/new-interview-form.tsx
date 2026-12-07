"use client";

import { useActionState, useState } from "react";

import { createInterview } from "@/modules/interviews/actions";
import { INTERVIEW_TYPES, interviewTypeLabel, type InterviewLength, type PracticeType } from "@/modules/interviews/config";

const field = "w-full rounded-well border border-line-strong bg-paper px-3 py-2.5 text-ink";
const legend = "mb-2 font-bold text-ink";

export function NewInterviewForm({ topics, selectedItem, lengths, presetType, presetTopic = "", presetMinutes }: {
  topics: { id: string; title: string }[];
  selectedItem: string;
  lengths: InterviewLength[];
  presetType?: PracticeType;
  presetTopic?: string;
  presetMinutes?: number;
}) {
  const [type, setType] = useState<PracticeType>(presetType ?? "TECHNICAL");
  const [mode, setMode] = useState(selectedItem ? "roadmap" : "topic");
  const [item, setItem] = useState(selectedItem);
  const [topic, setTopic] = useState(presetTopic);
  const [duration, setDuration] = useState(lengths.find((length) => length === presetMinutes) ?? lengths[0]);
  const [state, action, pending] = useActionState(createInterview, null);
  return (
    <form action={action} className="mt-6 flex flex-col items-start gap-5 rounded-paper bg-paper p-5 sm:p-7">
      <fieldset disabled={pending} className="w-full space-y-2">
        <legend className={legend}>Interview type</legend>
        {INTERVIEW_TYPES.map((option) => (
          <label className="flex min-h-11 items-center gap-3 rounded-well bg-sunken px-3 text-ink" key={option}>
            <input className="accent-pine" type="radio" name="type" value={option} checked={type === option} onChange={() => setType(option)} />
            {interviewTypeLabel(option)}
          </label>
        ))}
      </fieldset>
      {type === "TECHNICAL" ? (
        <fieldset disabled={pending} className="w-full space-y-2">
          <legend className={legend}>Focus</legend>
          {topics.length ? (
            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              Topic source
              <select className={field} value={mode} onChange={(event) => setMode(event.target.value)}>
                <option value="topic">Enter a topic</option>
                <option value="roadmap">Pick a roadmap item</option>
              </select>
            </label>
          ) : null}
          {mode === "roadmap" ? (
            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              Roadmap item
              <select name="itemId" className={field} value={item} onChange={(event) => setItem(event.target.value)} required>
                <option value="">Choose an item</option>
                {topics.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
              </select>
            </label>
          ) : (
            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              Topic
              <input type="text" name="topic" className={field} value={topic} maxLength={80} required
                onChange={(event) => setTopic(event.target.value)} placeholder="e.g. React state management" />
            </label>
          )}
        </fieldset>
      ) : null}
      <fieldset disabled={pending} className="flex w-full flex-wrap gap-2">
        <legend className={legend}>Length</legend>
        {lengths.map((length) => (
          <label key={length} className="flex min-h-11 items-center gap-2 rounded-well bg-sunken px-4 text-ink">
            <input className="accent-pine" type="radio" name="duration" value={length} checked={duration === length} onChange={() => setDuration(length)} />
            {length} minutes
          </label>
        ))}
      </fieldset>
      {state?.error ? <p role="alert" className="text-coral">{state.error}</p> : null}
      <button type="submit" className="btn btn-pine" disabled={pending}>{pending ? "Reserving…" : "Prepare interview"}</button>
    </form>
  );
}
