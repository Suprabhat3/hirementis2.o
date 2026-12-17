export function TaskProgress({ done, total }: { done: number; total: number }) {
  if (!total) return null;
  return (
    <div
      role="progressbar"
      aria-label="Required tasks complete"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className="mt-2 h-2 overflow-hidden rounded-full bg-sunken shadow-clay-press forced-colors:border"
    >
      <div className="h-full rounded-full bg-pine motion-safe:transition-[width] forced-colors:bg-[Highlight]"
        style={{ width: `${100 * done / total}%` }} />
    </div>
  );
}
