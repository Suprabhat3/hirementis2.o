import type { Metadata } from "next";
import type { ReactNode } from "react";

import { LearningShell } from "@/components/learning/learning-shell";

export const metadata: Metadata = { title: "Mock interviews", robots: { index: false } };

export default function InterviewLayout({ children }: { children: ReactNode }) {
  return <LearningShell>{children}</LearningShell>;
}
