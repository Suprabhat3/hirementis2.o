import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AppShell } from "@/components/app/app-shell";

export const metadata: Metadata = { title: "Resume", robots: { index: false } };

export default function ResumesLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
