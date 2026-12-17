"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { saveResume } from "@/modules/resumes/actions";
import { EDITOR_TIMING, RESUME_LIMITS, RESUME_MESSAGES } from "@/modules/resumes/config";
import type { VersionSnapshot } from "@/modules/resumes/versions";

/*
 * The editor's state (docs/RESUME_BUILDER_PLAN.md § 4.2): what the resume
 * looks like now, an undo/redo stack, and autosave.
 *
 * - Undo keeps the last RESUME_LIMITS.undoSteps states and is cleared on reload;
 *   History (versions) covers anything older. Typing in one field coalesces
 *   into one step until the user pauses or moves to another field.
 * - Autosave runs EDITOR_TIMING.autosaveMs after the last change. Saves run
 *   one at a time, carrying Resume.updatedAt as a token: if another tab saved
 *   first, the server refuses and the editor stops saving until reload.
 * - A failed save is retried with backoff (2 s, 4 s, 8 s … up to 30 s).
 */

export type Snapshot = VersionSnapshot;

export type SaveStatus = "saved" | "pending" | "saving" | "error" | "conflict";

type History = {
  past: Snapshot[];
  present: Snapshot;
  future: Snapshot[];
  /** The field the last edit came from, and when, for coalescing typing. */
  lastKey: string | null;
  lastAt: number;
};

type Action =
  | { type: "edit"; next: Snapshot; key: string | null; at: number }
  | { type: "replace"; next: Snapshot }
  | { type: "undo" }
  | { type: "redo" };

/** Typing pauses longer than this start a new undo step, even in the same field. */
const COALESCE_MS = 1500;

function reducer(state: History, action: Action): History {
  switch (action.type) {
    case "edit": {
      if (action.next === state.present) return state;
      const coalesce = action.key !== null && action.key === state.lastKey && action.at - state.lastAt < COALESCE_MS;
      return {
        past: coalesce ? state.past : [...state.past, state.present].slice(-RESUME_LIMITS.undoSteps),
        present: action.next,
        future: [],
        lastKey: action.key,
        lastAt: action.at,
      };
    }
    case "replace":
      return {
        past: [...state.past, state.present].slice(-RESUME_LIMITS.undoSteps),
        present: action.next,
        future: [],
        lastKey: null,
        lastAt: 0,
      };
    case "undo": {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future], lastKey: null, lastAt: 0 };
    }
    case "redo": {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return { past: [...state.past, state.present], present: next, future: rest, lastKey: null, lastAt: 0 };
    }
  }
}

export type ResumeEditor = ReturnType<typeof useResumeEditor>;

export function useResumeEditor({ resumeId, initial, updatedAt }: { resumeId: string; initial: Snapshot; updatedAt: string }) {
  const [history, dispatch] = useReducer(reducer, { past: [], present: initial, future: [], lastKey: null, lastAt: 0 });
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [error, setError] = useState<string | null>(null);

  // Refs, so saves started from timers and callbacks always see the latest values.
  const presentRef = useRef(initial);
  const savedRef = useRef(initial);
  const tokenRef = useRef(updatedAt);
  const conflictRef = useRef(false);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const timerRef = useRef<number | null>(null);
  const failuresRef = useRef(0);
  /** The latest runSave, for the retry timer it schedules for itself. */
  const retryRef = useRef<(versionBefore?: "BEFORE_AI" | "BEFORE_PROFILE_UPDATE") => Promise<boolean>>(async () => false);

  // Keep the ref in step with renders. Edits made through this hook set it
  // synchronously too, so a save started in the same tick sees them.
  useEffect(() => {
    presentRef.current = history.present;
  }, [history.present]);

  const clearTimer = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  /**
   * Queue one save of the current state. Resolves true when the state that was
   * current when it ran is stored. `versionBefore` asks the server to keep a
   * version of what was stored before (kept AI changes, profile updates).
   */
  const runSave = useCallback(
    (versionBefore?: "BEFORE_AI" | "BEFORE_PROFILE_UPDATE"): Promise<boolean> => {
      const job = queueRef.current.then(async () => {
        if (conflictRef.current) return false;
        const snapshot = presentRef.current;
        if (!versionBefore && snapshot === savedRef.current) return true;
        setStatus("saving");
        let result: Awaited<ReturnType<typeof saveResume>>;
        try {
          result = await saveResume(resumeId, snapshot, tokenRef.current, versionBefore);
        } catch {
          result = { ok: false, error: RESUME_MESSAGES.saveFailed };
        }
        if (result.ok) {
          tokenRef.current = result.updatedAt;
          savedRef.current = snapshot;
          failuresRef.current = 0;
          setError(null);
          setStatus(presentRef.current === snapshot ? "saved" : "pending");
          return true;
        }
        if (result.conflict) {
          conflictRef.current = true;
          clearTimer();
          setError(result.error);
          setStatus("conflict");
          return false;
        }
        // Retry with backoff. A save the user starts (flush) still runs at once.
        failuresRef.current += 1;
        setError(result.error);
        setStatus("error");
        clearTimer();
        const delay = Math.min(30_000, 1000 * 2 ** failuresRef.current);
        timerRef.current = window.setTimeout(() => void retryRef.current(versionBefore), delay);
        return false;
      });
      queueRef.current = job.catch(() => false);
      return job;
    },
    [resumeId],
  );

  useEffect(() => {
    retryRef.current = runSave;
  }, [runSave]);

  // Autosave: a while after the last change, unless saving is stopped.
  useEffect(() => {
    if (history.present === savedRef.current || conflictRef.current) return;
    setStatus((current) => (current === "error" ? current : "pending"));
    clearTimer();
    timerRef.current = window.setTimeout(() => void runSave(), EDITOR_TIMING.autosaveMs);
  }, [history.present, runSave]);

  useEffect(() => clearTimer, []);

  /** Save now and resolve once everything typed so far is stored (false on a conflict or failure). */
  const flush = useCallback(async () => {
    clearTimer();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const saved = await runSave();
      if (!saved) return false;
      if (presentRef.current === savedRef.current) return true;
    }
    return presentRef.current === savedRef.current;
  }, [runSave]);

  /** One edit. `key` names the field, so keystrokes in it become one undo step. */
  const edit = useCallback((update: (current: Snapshot) => Snapshot, key: string | null = null) => {
    if (conflictRef.current) return;
    const next = update(presentRef.current);
    if (next === presentRef.current) return;
    presentRef.current = next;
    dispatch({ type: "edit", next, key, at: Date.now() });
  }, []);

  /**
   * Replace the whole state as one undoable step (kept AI changes, a restore,
   * profile updates). With `saved`, the server already stored it: the token
   * moves on and no autosave runs.
   */
  const replace = useCallback((next: Snapshot, saved?: { updatedAt: string }) => {
    presentRef.current = next;
    if (saved) {
      savedRef.current = next;
      tokenRef.current = saved.updatedAt;
      setStatus("saved");
    }
    dispatch({ type: "replace", next });
  }, []);

  /** Replace the state and save it right away, keeping a version of what was stored before. */
  const commit = useCallback(
    async (update: (current: Snapshot) => Snapshot, versionBefore: "BEFORE_AI" | "BEFORE_PROFILE_UPDATE") => {
      if (!(await flush())) return false;
      const next = update(presentRef.current);
      presentRef.current = next;
      dispatch({ type: "replace", next });
      clearTimer();
      return runSave(versionBefore);
    },
    [flush, runSave],
  );

  const undo = useCallback(() => dispatch({ type: "undo" }), []);
  const redo = useCallback(() => dispatch({ type: "redo" }), []);

  /** An action outside saveResume wrote the resume row (ATS check, dismissing a notice): take its new token. */
  const setToken = useCallback((next: string) => {
    tokenRef.current = next;
  }, []);

  const getToken = useCallback(() => tokenRef.current, []);
  const getSnapshot = useCallback(() => presentRef.current, []);
  /** Read after an await: the rendered `status` may be from before it. */
  const isConflict = useCallback(() => conflictRef.current, []);

  /** Called when an action reports that another tab changed the resume. */
  const markConflict = useCallback((message: string = RESUME_MESSAGES.conflict) => {
    conflictRef.current = true;
    clearTimer();
    setError(message);
    setStatus("conflict");
  }, []);

  return useMemo(
    () => ({
      snapshot: history.present,
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      status,
      error,
      // A conflict can still hold edits that weren't saved: leaving warns about them.
      dirty: status !== "saved",
      edit,
      replace,
      commit,
      undo,
      redo,
      flush,
      setToken,
      getToken,
      getSnapshot,
      isConflict,
      markConflict,
    }),
    [history, status, error, edit, replace, commit, undo, redo, flush, setToken, getToken, getSnapshot, isConflict, markConflict],
  );
}
