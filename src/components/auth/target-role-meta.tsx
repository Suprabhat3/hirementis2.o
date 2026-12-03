"use client";

import { useSearchParams } from "next/navigation";

/** Meta line for the "Build your path" stone: the role from the hero form, if any. */
export function TargetRoleMeta() {
  const params = useSearchParams();
  const role = params.get("role")?.trim().slice(0, 80);
  const fromJobPost = params.get("source") === "job-post";
  const text = role
    ? `Target role: ${role}`
    : fromJobPost
      ? "From the job post you paste next"
      : "From your resume and target role";
  return <span className="text-[13px] font-medium text-ink-3">{text}</span>;
}
