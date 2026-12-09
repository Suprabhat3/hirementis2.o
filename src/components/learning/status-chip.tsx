import {
  ArrowRight02Icon,
  CheckmarkCircle02Icon,
  CircleIcon,
  LockIcon,
  NextIcon,
  PlayCircleIcon,
} from "@hugeicons/core-free-icons";

import type { ItemStatus, TaskStatus } from "@/generated/prisma/enums";
import { ITEM_STATUS_LABELS } from "@/components/roadmap/labels";
import { Icon } from "@/components/ui/icon";

/*
 * One status chip for roadmap items and tasks, so a state looks and reads the
 * same everywhere (DESIGN.md › Stones: material follows state). Every state
 * pairs its colour with an icon and a word, and reads "Status: …".
 *   done        mint wash, check           (met)
 *   current     paper with a pine ring     (the One Pine variant: never solid pine)
 *   ready       paper tint with a line     (you can start)
 *   waiting     pressed, empty circle
 *   locked      pressed, lock
 *   skipped     pressed, skip icon, Ink 3
 */

type Tone = "done" | "current" | "ready" | "waiting" | "locked" | "skipped";

const TONES: Record<Tone, { icon: typeof LockIcon; className: string }> = {
  done: { icon: CheckmarkCircle02Icon, className: "bg-mint-wash text-pine-ink" },
  current: { icon: PlayCircleIcon, className: "bg-paper text-pine-ink ring-2 ring-pine ring-inset" },
  ready: { icon: ArrowRight02Icon, className: "bg-paper-tint text-ink ring-1 ring-line-strong ring-inset" },
  waiting: { icon: CircleIcon, className: "bg-sunken text-ink-2" },
  locked: { icon: LockIcon, className: "bg-sunken text-ink-2" },
  skipped: { icon: NextIcon, className: "bg-sunken text-ink-3" },
};

const ITEM_TONES: Record<ItemStatus, Tone> = {
  AVAILABLE: "ready",
  IN_PROGRESS: "current",
  COMPLETED: "done",
  LOCKED: "locked",
  SKIPPED: "skipped",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  COMPLETED: "Done",
  SKIPPED: "Skipped",
};

const TASK_TONES: Record<TaskStatus, Tone> = {
  TODO: "waiting",
  IN_PROGRESS: "current",
  COMPLETED: "done",
  SKIPPED: "skipped",
};

function Chip({ tone, label, extra }: { tone: Tone; label: string; extra?: string }) {
  const style = TONES[tone];
  return (
    <span
      className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-chip px-3 text-meta font-semibold forced-colors:border forced-colors:border-[CanvasText] ${style.className}`}
    >
      <Icon icon={style.icon} size={16} aria-hidden="true" />
      <span className="sr-only">Status: </span>
      {label}
      {extra ? <span className="font-medium"> · {extra}</span> : null}
    </span>
  );
}

export function ItemStatusChip({ status }: { status: ItemStatus }) {
  return <Chip tone={ITEM_TONES[status]} label={ITEM_STATUS_LABELS[status]} />;
}

export function TaskStatusChip({ status, optional = false }: { status: TaskStatus; optional?: boolean }) {
  return <Chip tone={TASK_TONES[status]} label={TASK_STATUS_LABELS[status]} extra={optional ? "Optional" : undefined} />;
}
