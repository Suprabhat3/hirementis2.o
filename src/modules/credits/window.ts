const DAY_MS = 24 * 60 * 60 * 1000;

export type CreditWindow = { start: Date; end: Date };

/**
 * The rolling window `now` falls in: windows start at sign-up (`anchor`) and
 * repeat every `periodDays`, so window n is [anchor + n·period, anchor + (n+1)·period).
 * Counted in exact milliseconds, so it doesn't drift with time zones or DST.
 *
 * Pure, so the page that shows "resets 14 Jan" and the transaction that
 * reserves a credit always agree on which window they're in.
 */
export function creditWindow(anchor: Date, now: Date, periodDays: number): CreditWindow {
  const length = periodDays * DAY_MS;
  // A clock a little behind the sign-up time still lands in the first window.
  const elapsed = Math.max(0, now.getTime() - anchor.getTime());
  const start = anchor.getTime() + Math.floor(elapsed / length) * length;
  return { start: new Date(start), end: new Date(start + length) };
}
