"use client";

import { Clock01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useId, useState, useTransition } from "react";

import { Icon } from "@/components/ui/icon";
import { listResumeVersions, type VersionListEntry } from "@/modules/resumes/actions";
import { RESUME_LIMITS, TEMPLATES } from "@/modules/resumes/config";
import { readTemplateKey } from "@/modules/resumes/content";

import { ErrorNotice, FLAT_BUTTON, PanelShell, QUIET_BUTTON, Spinner } from "./panel-parts";

/**
 * Why each version was saved, in the user's words. A client-safe copy of
 * VERSION_REASON_LABELS (src/modules/resumes/versions.ts is server-only);
 * keep the two in step.
 */
const REASON_LABELS: Record<VersionListEntry["reason"], string> = {
  CREATED: "Created",
  MANUAL: "Saved version",
  BEFORE_AI: "Before AI changes",
  BEFORE_RESTORE: "Before restoring an older version",
  BEFORE_PROFILE_UPDATE: "Before profile updates",
  EXPORTED: "Downloaded PDF",
};

/** The name a version goes by in the list and the preview banner. */
export function versionLabel(version: Pick<VersionListEntry, "reason" | "label">) {
  return version.reason === "MANUAL" && version.label ? version.label : REASON_LABELS[version.reason];
}

/**
 * Version history (docs/RESUME_BUILDER_PLAN.md § 4.4): the resume's saved
 * versions by day, each with Preview and Restore, plus "Save version".
 * Restoring is confirmed in place; the editor saves the current state first,
 * so a restore can itself be undone.
 */
export function HistoryPanel({
  resumeId,
  timeZone,
  refreshKey,
  viewingVersionId,
  onPreview,
  onRestore,
  onSaveVersion,
  onClose,
}: {
  resumeId: string;
  timeZone: string;
  refreshKey: number;
  viewingVersionId: string | null;
  onPreview: (versionId: string, label: string) => void;
  onRestore: (versionId: string) => void;
  onSaveVersion: (label: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [versions, setVersions] = useState<VersionListEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    startLoading(async () => {
      try {
        setVersions(await listResumeVersions(resumeId));
        setError(null);
      } catch {
        setError("Couldn’t load the history. Check your connection and try again.");
      }
    });
  }, [resumeId, refreshKey, reloadKey]);

  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone });
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
  const groups = groupByDay(versions ?? [], (iso) => day.format(new Date(iso)));

  return (
    <PanelShell
      title="History"
      intro="A version is saved before every AI change, restore and download. Older automatic ones are cleared after 30; versions you save yourself are kept."
      onClose={onClose}
      footer={<SaveVersionForm onSaveVersion={onSaveVersion} onSaved={() => setReloadKey((key) => key + 1)} />}
    >
      {error ? (
        <div className="flex flex-col gap-2">
          <ErrorNotice>{error}</ErrorNotice>
          <button type="button" className={`${FLAT_BUTTON} -ml-3 self-start`} onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </button>
        </div>
      ) : versions === null ? (
        <p className="flex items-center gap-2 text-ui text-ink-2" role="status">
          <Spinner />
          Loading versions…
        </p>
      ) : versions.length === 0 ? (
        <p className="text-body text-ink-2">No versions yet. Use “Save version” below to keep this one.</p>
      ) : (
        <div className="flex flex-col gap-6" aria-busy={loading || undefined}>
          {groups.map((group) => (
            <section key={group.label} aria-label={group.label}>
              <h3 className="text-meta font-bold text-ink-2">{group.label}</h3>
              <ol className="mt-2 divide-y divide-line">
                {group.items.map((version) => {
                  const label = versionLabel(version);
                  const viewing = viewingVersionId === version.id;
                  const created = new Date(version.createdAt);
                  return (
                    <li key={version.id} className={`py-3 ${viewing ? "-mx-3 rounded-well bg-mint-wash px-3" : ""}`}>
                      <div className="flex items-start gap-3">
                        <Icon icon={Clock01Icon} size={18} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className={`wrap-anywhere text-ui font-semibold ${version.reason === "MANUAL" ? "text-ink" : "text-ink-2"}`}>
                            {label}
                          </p>
                          <p className="text-meta text-ink-3 tabular-nums">
                            <time dateTime={version.createdAt}>{time.format(created)}</time> · {TEMPLATES[readTemplateKey(version.templateKey)].label}
                            {viewing ? <span className="font-semibold text-pine-ink"> · Showing in preview</span> : null}
                          </p>
                        </div>
                      </div>
                      {confirming === version.id ? (
                        <div className="mt-2 ml-7 rounded-well bg-paper-tint p-3 ring-1 ring-line-strong" role="group" aria-label={`Restore ${label}?`}>
                          <p className="text-meta leading-snug text-ink">
                            Replace what’s in the editor with this version? Your current resume is saved to History first, so you can come back to it.
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1">
                            <button
                              type="button"
                              autoFocus
                              className={`${FLAT_BUTTON} -ml-3`}
                              onClick={() => {
                                setConfirming(null);
                                onRestore(version.id);
                              }}
                            >
                              Restore this version
                            </button>
                            <button type="button" className={QUIET_BUTTON} onClick={() => setConfirming(null)}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-1 ml-7 flex flex-wrap gap-1">
                          <button
                            type="button"
                            className={`${FLAT_BUTTON} -ml-3`}
                            aria-pressed={viewing}
                            onClick={() => onPreview(version.id, `${label}, ${day.format(created)} ${time.format(created)}`)}
                          >
                            Preview<span className="sr-only"> {label} from {time.format(created)}</span>
                          </button>
                          <button type="button" className={QUIET_BUTTON} onClick={() => setConfirming(version.id)}>
                            Restore<span className="sr-only"> {label} from {time.format(created)}</span>
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </PanelShell>
  );
}

function groupByDay(versions: VersionListEntry[], dayOf: (iso: string) => string) {
  const groups: { label: string; items: VersionListEntry[] }[] = [];
  for (const version of versions) {
    const label = dayOf(version.createdAt);
    const last = groups.at(-1);
    if (last?.label === label) last.items.push(version);
    else groups.push({ label, items: [version] });
  }
  return groups;
}

function SaveVersionForm({ onSaveVersion, onSaved }: { onSaveVersion: (label: string) => Promise<boolean>; onSaved: () => void }) {
  const [label, setLabel] = useState("");
  const [pending, startSaving] = useTransition();
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const fieldId = useId();
  const hintId = useId();

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        startSaving(async () => {
          const ok = await onSaveVersion(label.trim());
          setStatus(ok ? { tone: "ok", text: "Version saved." } : { tone: "error", text: "Couldn’t save the version. Try again in a moment." });
          if (ok) {
            setLabel("");
            onSaved();
          }
        });
      }}
    >
      <label htmlFor={fieldId} className="field-label">
        Name this version <span className="font-medium text-ink-3">(optional)</span>
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={fieldId}
          value={label}
          maxLength={RESUME_LIMITS.versionLabelChars}
          placeholder="For example: Sent to Razorpay"
          aria-describedby={hintId}
          className="field-input min-h-12 text-body"
          onChange={(event) => setLabel(event.target.value)}
        />
        <button type="submit" className="btn btn-clay shrink-0" aria-busy={pending || undefined}>
          {pending ? <Spinner /> : null}
          Save version
        </button>
      </div>
      <p id={hintId} aria-live="polite" className={`text-meta ${status?.tone === "error" ? "font-semibold text-copper-ink" : "text-ink-3"}`}>
        {status?.text ?? "Saved versions are kept until you delete the resume."}
      </p>
    </form>
  );
}
