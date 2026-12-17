"use client";

import { RefreshIcon } from "@hugeicons/core-free-icons";
import { useId, useState } from "react";

import { Icon } from "@/components/ui/icon";
import type { ProfileUpdate, ProfileUpdateKind, ProfileUpdateList } from "@/modules/resumes/types";

import { FLAT_BUTTON, PanelShell, QUIET_BUTTON } from "./panel-parts";

/**
 * The quiet notice shown when the profile changed after this resume was made
 * (docs/RESUME_BUILDER_PLAN.md § 4.6). A heads-up, not an alarm: Paper Margin
 * with a Line Strong ring (DESIGN.md › Notices).
 */
export function ProfileUpdatesNotice({ onReview, onDismiss }: { onReview: () => void; onDismiss: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-well bg-paper-tint px-4 py-2 ring-1 ring-line-strong">
      <p className="flex min-w-0 flex-1 basis-60 items-center gap-2 text-ui text-ink">
        <Icon icon={RefreshIcon} size={18} className="shrink-0 text-ink-2" aria-hidden="true" />
        Your profile changed since this resume was made.
      </p>
      <div className="flex gap-1">
        <button type="button" className={`${FLAT_BUTTON} -ml-3`} onClick={onReview}>
          Review updates
        </button>
        <button type="button" className={QUIET_BUTTON} onClick={onDismiss}>
          Not now
        </button>
      </div>
    </div>
  );
}

const GROUPS: { kind: ProfileUpdateKind; title: string }[] = [
  { kind: "new-entry", title: "New in your profile" },
  { kind: "changed-field", title: "Changed in your profile" },
  { kind: "new-skill", title: "New skills" },
];

/**
 * "Review updates": every profile change this resume doesn't have yet, each
 * with a checkbox (all ticked to start). Entries the user edited in the
 * resume are listed as kept and never overwritten.
 */
export function ProfileUpdatesPanel({
  list,
  onApply,
  onClose,
}: {
  list: ProfileUpdateList;
  onApply: (updates: ProfileUpdate[]) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(list.updates.map((update) => update.id)));
  const keptId = useId();
  const chosen = list.updates.filter((update) => selected.has(update.id));
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <PanelShell
      title="Updates from your profile"
      intro="Pick what to bring into this resume. Your resume’s current state is saved to History first."
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-meta font-semibold text-ink-2 tabular-nums" aria-live="polite">
            {chosen.length} of {list.updates.length} selected
          </p>
          <button type="button" className="btn btn-clay" disabled={!chosen.length} onClick={() => onApply(chosen)}>
            Bring in selected
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {list.updates.length === 0 ? (
          <p className="text-body text-ink-2">Nothing new to bring in. This resume already has everything from your profile.</p>
        ) : null}
        {GROUPS.map((group) => {
          const updates = list.updates.filter((update) => update.kind === group.kind);
          if (!updates.length) return null;
          const allOn = updates.every((update) => selected.has(update.id));
          return (
            <fieldset key={group.kind} className="min-w-0">
              {/* A legend must be the fieldset's first child, so the visible title sits beside the toggle instead. */}
              <legend className="sr-only">{group.title}</legend>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p aria-hidden="true" className="text-ui font-bold text-ink">
                  {group.title}
                </p>
                {updates.length > 1 ? (
                  <button
                    type="button"
                    className={`${QUIET_BUTTON} -mr-3`}
                    onClick={() =>
                      setSelected((current) => {
                        const next = new Set(current);
                        for (const update of updates) {
                          if (allOn) next.delete(update.id);
                          else next.add(update.id);
                        }
                        return next;
                      })
                    }
                  >
                    {allOn ? "Clear these" : "Select these"}
                  </button>
                ) : null}
              </div>
              <ul className="mt-2 divide-y divide-line">
                {updates.map((update) => (
                  <li key={update.id}>
                    <label className="flex cursor-pointer items-start gap-3 py-3">
                      <input
                        type="checkbox"
                        checked={selected.has(update.id)}
                        onChange={() => toggle(update.id)}
                        className="mt-1 size-[18px] shrink-0 cursor-pointer accent-pine"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold wrap-anywhere text-ink">{update.label}</span>
                        {update.kind === "changed-field" ? (
                          <span className="mt-1 flex flex-col gap-0.5 text-meta leading-snug">
                            {update.before ? (
                              <span className="text-ink-3 line-through decoration-ink-3/70 wrap-anywhere">
                                <span className="sr-only">On this resume: </span>
                                {update.before}
                              </span>
                            ) : null}
                            {update.after ? (
                              <span className="text-ink wrap-anywhere">
                                <span className="sr-only">In your profile: </span>
                                {update.after}
                              </span>
                            ) : null}
                          </span>
                        ) : update.after ? (
                          <span className="mt-0.5 block text-meta leading-snug whitespace-pre-line text-ink-2 wrap-anywhere">{update.after}</span>
                        ) : null}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          );
        })}

        {list.keptYours.length ? (
          <section aria-labelledby={keptId} className="rounded-well bg-mint-wash px-4 py-3 text-pine-ink">
            <h3 id={keptId} className="font-bold">
              Kept your version
            </h3>
            <p className="mt-1 text-meta leading-snug">These changed in your profile too, but you’d edited them in this resume, so they stay as you wrote them.</p>
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-meta">
              {list.keptYours.map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </PanelShell>
  );
}
