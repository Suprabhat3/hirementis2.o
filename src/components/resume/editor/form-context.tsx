"use client";

import { createContext, use } from "react";

import type { ResumeContent } from "@/modules/resumes/content";
import type { EnhanceScope, UsageCount } from "@/modules/resumes/types";

/** A stable key for an enhance scope, for busy state and "Fix with AI" prefills. */
export function scopeKey(scope: EnhanceScope) {
  switch (scope.kind) {
    case "resume":
    case "summary":
      return scope.kind;
    case "section":
      return `section:${scope.sectionId}`;
    case "item":
      return `item:${scope.itemId}`;
  }
}

/** What the form pieces need from the editor. Provided once by <Editor>. */
export type FormContextValue = {
  resumeId: string;
  content: ResumeContent;
  /** One content edit; `key` names the field so typing coalesces into one undo step. */
  edit: (update: (content: ResumeContent) => ResumeContent, key?: string | null) => void;
  getContent: () => ResumeContent;
  usage: UsageCount;
  onUsage: (usage: UsageCount) => void;
  enhance: (scope: EnhanceScope, prompt: string) => void;
  /** scopeKey() of the enhance running now, or null. */
  busyScope: string | null;
  /** "Fix with AI" from the ATS panel: open that scope's prompt with this text. `nonce` remounts it. */
  prefill: { key: string; prompt: string; nonce: number } | null;
  /** Whether a section or entry is open. Sections start open, entries closed. */
  isOpen: (id: string, kind: "section" | "item" | "basics") => boolean;
  setOpen: (id: string, open: boolean) => void;
  /** Focus an element by id after the next render (a new entry, a new bullet). */
  focusLater: (id: string) => void;
  /** Polite announcement for screen readers ("Bullet removed"). */
  announce: (message: string) => void;
};

export const FormContext = createContext<FormContextValue | null>(null);

export function useFormContext() {
  const value = use(FormContext);
  if (!value) throw new Error("Resume form pieces must sit inside <Editor>.");
  return value;
}
