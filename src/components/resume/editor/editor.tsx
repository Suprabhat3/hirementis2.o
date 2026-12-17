"use client";

import "./editor.css";

import { AlertCircleIcon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { AtsPanel } from "@/components/resume/ats-panel";
import { EnhancePrompt } from "@/components/resume/enhance-prompt";
import { HistoryPanel } from "@/components/resume/history-panel";
import { ProfileUpdatesNotice, ProfileUpdatesPanel } from "@/components/resume/profile-updates";
import { ReviewPanel } from "@/components/resume/review-panel";
import { SuggestionsPanel } from "@/components/resume/suggestions-panel";
import { TailorDialog } from "@/components/resume/tailor-dialog";
import { UnsavedChangesGuard } from "@/components/ui/unsaved-changes";
import { Icon } from "@/components/ui/icon";
import { dismissProfileUpdate, loadVersion, restoreVersion, saveNamedVersion } from "@/modules/resumes/actions";
import { addProjectFromTask, checkAts, enhanceResume } from "@/modules/resumes/ai-actions";
import { addSkills, applyOps, applyReviewChanges } from "@/modules/resumes/changes";
import { RESUME_MESSAGES } from "@/modules/resumes/config";
import {
  FONT_SIZES,
  SPACINGS,
  contentHash,
  countPlaceholders,
  recommendedPages,
  type ResumeContent,
  type ResumeDesign,
} from "@/modules/resumes/content";
import { filterSuggestions } from "@/modules/resumes/suggestion-filter";
import {
  atsScoreWord,
  pendingReviewKey,
  type AiReview,
  type AtsLocation,
  type AtsReport,
  type EnhanceRequest,
  type EnhanceScope,
  type JobOption,
  type ProfileUpdate,
  type ProfileUpdateList,
  type ProjectSuggestion,
  type ResumeUsageCounts,
  type ReviewChange,
  type SkillSuggestion,
  type UsageCount,
} from "@/modules/resumes/types";
import type { VersionSnapshot } from "@/modules/resumes/versions";

import { ResumeForm } from "../form/resume-form";
import { Segmented } from "./design-menu";
import { EditorHeader } from "./editor-header";
import { FormContext, scopeKey, type FormContextValue } from "./form-context";
import { PreviewPane, type FitState } from "./preview-pane";
import { fieldId } from "./updates";
import { useResumeEditor } from "./use-resume-editor";

export type EditorResume = {
  id: string;
  title: string;
  snapshot: VersionSnapshot;
  updatedAt: string;
  ats: AtsReport | null;
  /** The job a tailored resume was made for: the ATS check's default. */
  jobDescriptionId: string | null;
  /** "Backend Engineer at Razorpay", for a tailored resume. */
  tailoredFor: string | null;
};

type Panel =
  | { kind: "review"; review: AiReview }
  | { kind: "history" }
  | { kind: "ats" }
  | { kind: "profile" };

type Viewing = { versionId: string; label: string; snapshot: VersionSnapshot };

const SHORTEN_PROMPT =
  "Shorten this resume so it fits on one page. Keep the strongest, most recent and most relevant points; cut repetition, filler and older detail. Don't remove contact details or invent anything.";

/**
 * The resume editor (docs/RESUME_BUILDER_PLAN.md § 4.2): the form on the
 * left, the live preview on the right, and a side panel for AI review,
 * history, the ATS check and profile updates in place of the preview while
 * open. Below 980px an Edit / Preview switch shows one at a time, and panels
 * become a sheet.
 */
export function Editor({
  resume,
  usage: initialUsage,
  suggestions,
  profileUpdates: initialProfileUpdates,
  jobOptions,
  timeZone,
  initialPanel = null,
}: {
  resume: EditorResume;
  usage: ResumeUsageCounts;
  suggestions: { projects: ProjectSuggestion[]; skills: SkillSuggestion[] };
  profileUpdates: ProfileUpdateList | null;
  jobOptions: JobOption[];
  timeZone: string;
  /** A panel to open on arrival, e.g. the ATS check from the header's Resume menu (`?panel=ats`). */
  initialPanel?: "ats" | null;
}) {
  const editor = useResumeEditor({ resumeId: resume.id, initial: resume.snapshot, updatedAt: resume.updatedAt });
  const { snapshot } = editor;
  const { content, design, templateKey } = snapshot;

  const [title, setTitle] = useState(resume.title);
  const [usage, setUsage] = useState(initialUsage);
  const [panel, setPanel] = useState<Panel | null>(initialPanel === "ats" ? { kind: "ats" } : null);
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [busyScope, setBusyScope] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<FormContextValue["prefill"]>(null);
  const [openState, setOpenState] = useState<Record<string, boolean>>({});
  const [focusRequest, setFocusRequest] = useState<{ id: string; nonce: number } | null>(null);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [pages, setPages] = useState<number | null>(null);
  const [fit, setFit] = useState<FitState>({ kind: "idle" });
  const [ats, setAts] = useState(resume.ats);
  const [atsRunning, setAtsRunning] = useState(false);
  const [viewing, setViewing] = useState<Viewing | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const [profileList, setProfileList] = useState(initialProfileUpdates);
  const [tailorOpen, setTailorOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const downloadDialog = useRef<HTMLDialogElement>(null);
  const locked = editor.status === "conflict";

  // ---------- Small helpers ----------

  /** Polite announcement. Cleared first so the same words are read again. */
  const announce = useCallback((text: string) => {
    setMessage("");
    window.setTimeout(() => setMessage(text), 50);
  }, []);

  const showError = useCallback(
    (text: string) => {
      setNotice(text);
      announce(text);
    },
    [announce],
  );

  const setUsageFor = useCallback((kind: keyof ResumeUsageCounts, next: UsageCount) => {
    setUsage((current) => ({ ...current, [kind]: next }));
  }, []);

  const editContent = useCallback(
    (update: (content: ResumeContent) => ResumeContent, key: string | null = null) =>
      editor.edit((current) => {
        const next = update(current.content);
        return next === current.content ? current : { ...current, content: next };
      }, key),
    [editor],
  );

  const getContent = useCallback(() => editor.getSnapshot().content, [editor]);

  const isOpen = useCallback(
    (id: string, kind: "section" | "item" | "basics") => {
      const stored = openState[id];
      if (stored !== undefined) return stored;
      if (kind === "basics") return !resume.snapshot.content.basics.name || !resume.snapshot.content.basics.email;
      return kind === "section";
    },
    [openState, resume.snapshot.content.basics],
  );

  const setOpen = useCallback((id: string, open: boolean) => setOpenState((current) => ({ ...current, [id]: open })), []);
  const focusLater = useCallback((id: string) => setFocusRequest({ id, nonce: Date.now() }), []);

  useEffect(() => {
    if (!focusRequest) return;
    const element = document.getElementById(focusRequest.id);
    if (!element) return;
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [focusRequest]);

  const isPhone = () => window.matchMedia("(max-width: 979.98px)").matches;

  // ---------- Panels ----------

  const openPanel = useCallback((next: Panel, trigger?: HTMLElement | null) => {
    returnFocus.current = trigger ?? (document.activeElement as HTMLElement | null);
    setPanel(next);
    setNotice(null);
  }, []);

  const closePanel = useCallback(() => {
    setPanel(null);
    // Focus goes back to whatever opened the panel, once it's in the page again.
    const target = returnFocus.current;
    window.setTimeout(() => target?.isConnected && target.focus(), 0);
  }, []);

  // Move focus into a panel when it opens, so keyboard and screen reader users land in it.
  const panelKey = panel ? (panel.kind === "review" ? `review:${panel.review.title}:${panel.review.changes.length}` : panel.kind) : null;
  useEffect(() => {
    if (panelKey) panelRef.current?.focus({ preventScroll: !isPhone() });
  }, [panelKey]);

  // A tailored resume opens with its review waiting in sessionStorage (TailorDialog puts it there).
  useEffect(() => {
    const key = pendingReviewKey(resume.id);
    let stored: string | null = null;
    try {
      stored = window.sessionStorage.getItem(key);
      window.sessionStorage.removeItem(key);
    } catch {
      return;
    }
    if (!stored) return;
    try {
      const review = JSON.parse(stored) as AiReview;
      if (Array.isArray(review.changes)) {
        // Deferred a tick: this runs once after hydration, not as part of rendering.
        window.setTimeout(() => {
          setPanel({ kind: "review", review });
          announce("Suggestions to tailor this resume are ready to review.");
        }, 0);
      }
    } catch {
      // A broken entry is dropped; the resume itself is already saved.
    }
  }, [resume.id, announce]);

  // ---------- AI ----------

  const runEnhance = useCallback(
    async (request: EnhanceRequest, key: string | null) => {
      if (locked) return;
      setNotice(null);
      if (key) setBusyScope(key);
      else setReviewBusy(true);
      try {
        const result = await enhanceResume(request, editor.getSnapshot().content);
        if (!result.ok) {
          showError(result.error);
          return;
        }
        setUsageFor("resumeWrites", result.usage);
        setPrefill(null);
        openPanel({ kind: "review", review: result.review });
        announce(result.review.changes.length ? "AI suggestions are ready to review." : "The AI has no changes to suggest.");
      } catch {
        showError(RESUME_MESSAGES.aiUnavailable);
      } finally {
        setBusyScope(null);
        setReviewBusy(false);
      }
    },
    [announce, editor, locked, openPanel, setUsageFor, showError],
  );

  const enhance = useCallback(
    (scope: EnhanceScope, prompt: string) => void runEnhance({ resumeId: resume.id, scope, prompt, answers: [] }, scopeKey(scope)),
    [resume.id, runEnhance],
  );

  async function keepChanges(kept: ReviewChange[]) {
    if (!kept.length) {
      closePanel();
      announce("No changes kept.");
      return;
    }
    const saved = await editor.commit(
      (current) => ({ ...current, content: applyReviewChanges(current.content, kept) }),
      "BEFORE_AI",
    );
    closePanel();
    setHistoryKey((key) => key + 1);
    announce(saved
      ? `${kept.length === 1 ? "1 change" : `${kept.length} changes`} kept. The version before them is in History.`
      : "Changes kept. Saving will retry.");
  }

  function rerun(answers: { question: string; answer: string }[]) {
    if (panel?.kind !== "review" || !panel.review.rerun) return;
    void runEnhance({ ...panel.review.rerun, answers }, null);
  }

  async function addProject(taskId: string) {
    setBusyTaskId(taskId);
    setNotice(null);
    try {
      const result = await addProjectFromTask({ resumeId: resume.id, taskId }, editor.getSnapshot().content);
      if (!result.ok) {
        showError(result.error);
        return;
      }
      setUsageFor("resumeWrites", result.usage);
      openPanel({ kind: "review", review: result.review });
      announce("The project is written. Review it before it goes in.");
    } catch {
      showError(RESUME_MESSAGES.aiUnavailable);
    } finally {
      setBusyTaskId(null);
    }
  }

  // ---------- ATS check ----------

  async function runAts(jobDescriptionId: string | null) {
    setAtsRunning(true);
    setNotice(null);
    try {
      if (!(await editor.flush())) {
        if (!editor.isConflict()) showError("Your latest edits aren’t saved yet, so the check can’t run. Try again in a moment.");
        return;
      }
      const result = await checkAts({ resumeId: resume.id, jobDescriptionId }, editor.getToken());
      if (!result.ok) {
        if ("conflict" in result && result.conflict) editor.markConflict(result.error);
        else showError(result.error);
        return;
      }
      editor.setToken(result.updatedAt);
      setAts(result.report);
      setUsageFor("atsChecks", result.usage);
      announce(`ATS check done: ${result.report.score} out of 100, ${atsScoreWord(result.report.score)}.`);
    } catch {
      showError(RESUME_MESSAGES.aiUnavailable);
    } finally {
      setAtsRunning(false);
    }
  }

  function locate(at: AtsLocation | null) {
    if (!at) return;
    if (at.sectionId) setOpen(at.sectionId, true);
    if (at.itemId) setOpen(at.itemId, true);
    if (!at.sectionId) setOpen("basics", true);
    if (isPhone()) {
      setPanel(null);
      setView("edit");
    }
    focusLater(at.sectionId || at.itemId || at.bulletId ? fieldId(at.sectionId, at.itemId, at.bulletId) : `${fieldId(null)}-name`);
  }

  function fixWithAi(at: AtsLocation | null, prompt: string) {
    const scope: EnhanceScope = at?.itemId && at.sectionId
      ? { kind: "item", sectionId: at.sectionId, itemId: at.itemId }
      : at?.sectionId
        ? { kind: "section", sectionId: at.sectionId }
        : { kind: "resume" };
    const key = scopeKey(scope);
    setPrefill({ key, prompt, nonce: Date.now() });
    if (at?.sectionId) setOpen(at.sectionId, true);
    if (at?.itemId) setOpen(at.itemId, true);
    if (isPhone()) {
      setPanel(null);
      setView("edit");
    }
    focusLater(`enhance-${key}`);
  }

  // ---------- History ----------

  async function previewVersion(versionId: string, label: string) {
    const result = await loadVersion(resume.id, versionId);
    if (!result.ok) {
      showError(result.error);
      return;
    }
    setViewing({ versionId, label, snapshot: result.snapshot });
    setPanel(null);
    setView("preview");
    announce(`Showing ${label} in the preview.`);
  }

  async function restore(versionId: string) {
    setRestoring(true);
    try {
      if (!(await editor.flush())) {
        if (!editor.isConflict()) showError("Your latest edits aren’t saved yet. Try again in a moment.");
        return;
      }
      const result = await restoreVersion(resume.id, versionId, editor.getToken());
      if (!result.ok) {
        if (result.conflict) editor.markConflict(result.error);
        else showError(result.error);
        return;
      }
      if (result.snapshot) editor.replace(result.snapshot, { updatedAt: result.updatedAt });
      setViewing(null);
      setPanel(null);
      setHistoryKey((key) => key + 1);
      announce("Version restored. The state before it is saved in History.");
    } finally {
      setRestoring(false);
    }
  }

  async function saveVersion(label: string) {
    if (!(await editor.flush())) return false;
    const result = await saveNamedVersion(resume.id, label);
    if (!result.ok) {
      showError(result.error);
      return false;
    }
    setHistoryKey((key) => key + 1);
    announce("Version saved.");
    return true;
  }

  // ---------- Profile updates ----------

  async function applyProfileUpdates(updates: ProfileUpdate[]) {
    if (!updates.length) return;
    const saved = await editor.commit(
      (current) => ({ ...current, content: applyOps(current.content, updates.map((update) => update.op)) }),
      "BEFORE_PROFILE_UPDATE",
    );
    if (saved) setProfileList(null);
    closePanel();
    setHistoryKey((key) => key + 1);
    announce(saved ? `${updates.length === 1 ? "1 update" : `${updates.length} updates`} brought in from your profile.` : "Updates brought in. Saving will retry.");
  }

  async function dismissProfile() {
    if (!(await editor.flush())) return;
    const result = await dismissProfileUpdate(resume.id, editor.getToken());
    if (result.ok) {
      editor.setToken(result.updatedAt);
      setProfileList(null);
      announce("Profile updates hidden until your profile changes again.");
    } else if (result.conflict) {
      editor.markConflict(result.error);
    } else {
      showError(result.error);
    }
  }

  // ---------- Layout tools ----------

  async function fitToOnePage() {
    setFit({ kind: "fitting" });
    try {
      const { countPdfPages } = await import("@/modules/resumes/pdf/browser");
      const start = editor.getSnapshot();
      let tryDesign: ResumeDesign = start.design;
      let count = pages ?? (await countPdfPages(start));
      // Spacing first (it keeps text readable), then text size, one step at a time.
      while (count > 1) {
        const spacingIndex = SPACINGS.indexOf(tryDesign.spacing);
        const sizeIndex = FONT_SIZES.indexOf(tryDesign.fontSize);
        if (spacingIndex > 0) tryDesign = { ...tryDesign, spacing: SPACINGS[spacingIndex - 1] };
        else if (sizeIndex > 0) tryDesign = { ...tryDesign, fontSize: FONT_SIZES[sizeIndex - 1] };
        else break;
        count = await countPdfPages({ ...start, design: tryDesign });
      }
      if (count === 1) {
        const fitted = tryDesign;
        editor.edit((current) => ({ ...current, design: fitted }));
        setFit({ kind: "fitted" });
        announce(`Fits on one page with ${fitted.spacing} spacing and ${fitted.fontSize} text. Undo puts it back.`);
      } else {
        setFit({ kind: "too-long", pages: count });
        announce(`Even the tightest layout takes ${count} pages.`);
      }
    } catch {
      setFit({ kind: "idle" });
      showError("Couldn’t measure the pages. Try again.");
    }
  }

  // ---------- Download ----------

  async function download(skipCheck = false) {
    setDownloading(true);
    try {
      if (!(await editor.flush())) {
        if (!editor.isConflict()) showError("Your latest edits aren’t saved yet, so the PDF would be out of date. Try again in a moment.");
        return;
      }
      if (!skipCheck && countPlaceholders(editor.getSnapshot().content) > 0) {
        downloadDialog.current?.showModal();
        return;
      }
      // The route sends the file as an attachment, so following a link to it
      // downloads without leaving the editor. It's a route handler, not a page,
      // so the router isn't involved.
      const link = document.createElement("a");
      link.href = `/resumes/${resume.id}/pdf`;
      link.rel = "noopener";
      link.click();
      announce("Your PDF is downloading.");
    } finally {
      setDownloading(false);
    }
  }

  // ---------- Keyboard: undo and redo ----------

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      // Inside the resume form, undo is the editor's. Elsewhere (AI prompts, panels), fields keep their own.
      const target = event.target as HTMLElement | null;
      const inField = target?.closest("input, textarea, select, [contenteditable='true']");
      if (inField && !target?.closest("[data-resume-form]")) return;
      if (target?.closest("dialog, [popover], .hm-resume-panel")) return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) editor.redo();
      else editor.undo();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editor]);

  // ---------- Derived ----------

  const filtered = useMemo(() => filterSuggestions(suggestions, content), [suggestions, content]);
  const hash = useMemo(() => contentHash(content, design, templateKey), [content, design, templateKey]);
  const atsStale = ats ? ats.hash !== hash : false;
  const recommended = useMemo(() => recommendedPages(content), [content]);
  const placeholderCount = useMemo(() => countPlaceholders(content), [content]);

  const formContext: FormContextValue = {
    resumeId: resume.id,
    content,
    edit: editContent,
    getContent,
    usage: usage.resumeWrites,
    onUsage: (next) => setUsageFor("resumeWrites", next),
    enhance,
    busyScope,
    prefill,
    isOpen,
    setOpen,
    focusLater,
    announce,
  };

  const panelOpen = panel !== null;
  const previewSnapshot = viewing?.snapshot ?? snapshot;
  const resumeKey = scopeKey({ kind: "resume" });

  return (
    <div className="flex flex-col gap-6">
      <UnsavedChangesGuard dirty={editor.dirty} />
      <p role="status" aria-live="polite" className="sr-only">
        {message}
      </p>

      <EditorHeader
        resumeId={resume.id}
        title={title}
        onTitle={setTitle}
        status={editor.status}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        onUndo={editor.undo}
        onRedo={editor.redo}
        templateKey={templateKey}
        design={design}
        onTemplate={(key) => editor.edit((current) => (current.templateKey === key ? current : { ...current, templateKey: key }))}
        onDesign={(patch) => editor.edit((current) => ({ ...current, design: { ...current.design, ...patch } }))}
        openPanel={panel?.kind ?? null}
        onPanel={(kind, trigger) => (panel?.kind === kind ? closePanel() : openPanel({ kind }, trigger))}
        atsLabel={ats ? (atsStale ? `${ats.score}, out of date` : `${ats.score}`) : null}
        onTailor={(trigger) => {
          returnFocus.current = trigger;
          setTailorOpen(true);
        }}
        onDownload={() => void download()}
        downloading={downloading}
        locked={locked}
      />

      {resume.tailoredFor ? (
        <p className="-mt-3 text-meta text-ink-2">
          Tailored for <span className="font-semibold text-ink">{resume.tailoredFor}</span>
        </p>
      ) : null}

      {locked ? (
        <Banner tone="error">
          <span>{editor.error ?? RESUME_MESSAGES.conflict}</span>
          <button type="button" onClick={() => window.location.reload()} className="btn btn-clay min-h-11 px-4 text-ui">
            Reload
          </button>
        </Banner>
      ) : null}
      {notice ? (
        <Banner tone="error" onDismiss={() => setNotice(null)}>
          <span>{notice}</span>
        </Banner>
      ) : null}

      {/* Below 980px: one of form or preview at a time. */}
      <div className="min-[980px]:hidden">
        <Segmented
          legend="Show"
          hideLegend
          name="resume-view"
          options={["edit", "preview"] as const}
          labels={{ edit: "Edit", preview: "Preview" }}
          value={view}
          onChange={setView}
        />
      </div>

      <FormContext value={formContext}>
        <div className="grid items-start gap-6 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] min-[980px]:gap-8">
          <div data-resume-form className={`flex min-w-0 flex-col gap-5 ${view === "edit" ? "" : "max-[979.98px]:hidden"}`} inert={locked}>
            <div id={`enhance-${resumeKey}`} tabIndex={-1} className="outline-none">
              <EnhancePrompt
                key={prefill?.key === resumeKey ? prefill.nonce : "base"}
                label="Enhance the whole resume with AI"
                placeholder="Tell it the basics in your own words, e.g. “final-year CSE student, interned at Razorpay on payments, built a college events app used by 3k students”"
                usage={usage.resumeWrites}
                busy={busyScope === resumeKey}
                defaultOpen={prefill?.key === resumeKey || isEmptyResume(content)}
                initialPrompt={prefill?.key === resumeKey ? prefill.prompt : undefined}
                onSubmit={(prompt) => enhance({ kind: "resume" }, prompt)}
              />
            </div>

            {profileList && profileList.updates.length ? (
              <ProfileUpdatesNotice
                onReview={() => openPanel({ kind: "profile" })}
                onDismiss={() => void dismissProfile()}
              />
            ) : null}

            <ResumeForm />

            {filtered.projects.length || filtered.skills.length ? (
              <SuggestionsPanel
                projects={filtered.projects}
                skills={filtered.skills}
                busyTaskId={busyTaskId}
                usage={usage.resumeWrites}
                onAddProject={(taskId) => void addProject(taskId)}
                onAddSkills={(names) => {
                  editContent((current) => addSkills(current, names));
                  announce(names.length === 1 ? `${names[0]} added to your skills.` : `${names.length} skills added.`);
                }}
              />
            ) : null}
          </div>

          <div className={`min-w-0 ${view === "preview" || panelOpen ? "" : "max-[979.98px]:hidden"}`}>
            {panel ? (
              <div
                ref={panelRef}
                tabIndex={-1}
                role="region"
                aria-label={panelLabel(panel)}
                className="hm-resume-panel outline-none"
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !event.defaultPrevented) {
                    event.stopPropagation();
                    closePanel();
                  }
                }}
              >
                {panel.kind === "review" ? (
                  <ReviewPanel review={panel.review} busy={reviewBusy} onKeep={(kept) => void keepChanges(kept)} onRerun={rerun} onClose={closePanel} />
                ) : panel.kind === "history" ? (
                  <HistoryPanel
                    resumeId={resume.id}
                    timeZone={timeZone}
                    refreshKey={historyKey}
                    viewingVersionId={viewing?.versionId ?? null}
                    onPreview={(versionId, label) => void previewVersion(versionId, label)}
                    onRestore={(versionId) => void restore(versionId)}
                    onSaveVersion={saveVersion}
                    onClose={closePanel}
                  />
                ) : panel.kind === "ats" ? (
                  <AtsPanel
                    report={ats}
                    stale={atsStale}
                    running={atsRunning}
                    usage={usage.atsChecks}
                    jobOptions={jobOptions}
                    defaultJobId={ats?.jobDescriptionId ?? resume.jobDescriptionId ?? jobOptions.find((job) => job.fromGoal && job.ready)?.id ?? null}
                    onRun={(jobId) => void runAts(jobId)}
                    onLocate={locate}
                    onFixWithAi={fixWithAi}
                    onClose={closePanel}
                  />
                ) : profileList ? (
                  <ProfileUpdatesPanel list={profileList} onApply={(updates) => void applyProfileUpdates(updates)} onClose={closePanel} />
                ) : null}
              </div>
            ) : (
              <PreviewPane
                snapshot={previewSnapshot}
                pages={viewing ? null : pages}
                onPages={(count) => {
                  if (viewing) return;
                  setPages(count);
                  if (count === 1 && fit.kind === "too-long") setFit({ kind: "idle" });
                }}
                recommended={recommended}
                fit={fit}
                onFit={() => void fitToOnePage()}
                onAskAi={() => {
                  setFit({ kind: "idle" });
                  enhance({ kind: "resume" }, SHORTEN_PROMPT);
                }}
                aiBusy={busyScope === resumeKey}
                viewing={viewing ? {
                  label: viewing.label,
                  restoring,
                  onRestore: () => void restore(viewing.versionId),
                  onBack: () => {
                    setViewing(null);
                    openPanel({ kind: "history" });
                  },
                } : null}
              />
            )}
          </div>
        </div>
      </FormContext>

      <TailorDialog
        resumeId={resume.id}
        resumeTitle={title}
        open={tailorOpen}
        jobOptions={jobOptions}
        usage={usage.resumeTailors}
        beforeStart={() => editor.flush()}
        onClose={() => {
          setTailorOpen(false);
          const target = returnFocus.current;
          window.setTimeout(() => target?.isConnected && target.focus(), 0);
        }}
      />

      <dialog
        ref={downloadDialog}
        aria-labelledby="download-blanks-title"
        aria-describedby="download-blanks-body"
        className="hm-leave-dialog"
        onClose={() => {
          const dialog = downloadDialog.current;
          if (dialog?.returnValue === "download") void download(true);
          if (dialog) dialog.returnValue = "";
        }}
      >
        <h2 id="download-blanks-title" className="text-title leading-tight font-bold tracking-[-0.015em] text-ink">
          {placeholderCount === 1 ? "1 blank is still empty" : `${placeholderCount} blanks are still empty`}
        </h2>
        <p id="download-blanks-body" className="mt-2 text-body leading-relaxed text-ink-2">
          Text like “[how many users?]” marks a fact only you know. It will show on the PDF exactly as written. Fill it in or remove it before you send this resume.
        </p>
        <form method="dialog" className="mt-7 flex flex-col gap-3 sm:flex-row-reverse">
          <button type="submit" value="edit" autoFocus className="btn btn-pine sm:flex-1">
            Keep editing
          </button>
          <button type="submit" value="download" className="btn btn-clay">
            Download anyway
          </button>
        </form>
      </dialog>
    </div>
  );
}

function panelLabel(panel: Panel) {
  switch (panel.kind) {
    case "review":
      return "AI suggestions";
    case "history":
      return "Version history";
    case "ats":
      return "ATS check";
    case "profile":
      return "Updates from your profile";
  }
}

/** A blank or nearly blank resume opens with the whole-resume prompt ready. */
function isEmptyResume(content: ResumeContent) {
  return !content.summary && content.sections.every((section) => (section.kind === "skills" ? section.groups.length === 0 : section.items.length === 0));
}

function Banner({ tone, children, onDismiss }: { tone: "error"; children: ReactNode; onDismiss?: () => void }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className="flex flex-wrap items-center justify-between gap-3 rounded-well border-2 border-copper bg-copper-wash px-4 py-3 text-ui text-copper-ink"
    >
      <p className="flex min-w-0 flex-1 items-start gap-2">
        <Icon icon={AlertCircleIcon} size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
        {children}
      </p>
      {onDismiss ? (
        <button type="button" onClick={onDismiss} className="inline-flex min-h-11 items-center gap-1.5 rounded-chip px-3 font-semibold hover:bg-paper/60">
          <Icon icon={Cancel01Icon} size={16} aria-hidden="true" />
          Dismiss
        </button>
      ) : null}
    </div>
  );
}
