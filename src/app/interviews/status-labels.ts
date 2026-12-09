/** Short, user-facing words for an interview's status, shared by the history list and the detail page. */
const STATUS_LABELS: Record<string, string> = {
  PLANNING: "Preparing",
  READY: "Ready to start",
  IN_PROGRESS: "In progress",
  PROCESSING: "Saving",
  COMPLETED: "Complete",
  ABANDONED: "Cancelled",
  FAILED: "Couldn’t finish",
};

export function interviewStatusLabel(status: string) {
  return STATUS_LABELS[status] ?? "Unknown";
}
