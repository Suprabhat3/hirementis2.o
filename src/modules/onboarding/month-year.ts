/**
 * Resume dates are "YYYY-MM" or "YYYY" text in forms and AI output, and
 * DateTime (first of the month, UTC) in the database. A year alone is stored
 * as January; that loses nothing a resume would show.
 */

export type MonthYear = { month: string; year: string };

export const EMPTY_MONTH_YEAR: MonthYear = { month: "", year: "" };

export const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

const PATTERN = /^(\d{4})(?:-(\d{2}))?$/;

/** "2023-06" or "2023" → form value. Anything else → empty. */
export function monthYearFromText(text: string | null | undefined): MonthYear {
  const match = text ? PATTERN.exec(text.trim()) : null;
  if (!match) return EMPTY_MONTH_YEAR;
  const month = match[2] && Number(match[2]) >= 1 && Number(match[2]) <= 12 ? match[2] : "";
  return { month, year: match[1] };
}

/** Form value → "YYYY-MM", "YYYY", or null when no year is given. */
export function monthYearToText({ month, year }: MonthYear): string | null {
  if (!/^\d{4}$/.test(year)) return null;
  return month ? `${year}-${month}` : year;
}

/** Stored text → Date for Prisma. */
export function textToDate(text: string | null): Date | null {
  const match = text ? PATTERN.exec(text) : null;
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), match[2] ? Number(match[2]) - 1 : 0, 1));
}

/** Date from Prisma → "YYYY-MM". */
export function dateToText(date: Date | null): string | null {
  if (!date) return null;
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** "Jun 2023", "2023", or "" for display. */
export function formatMonthYear(value: MonthYear) {
  if (!value.year) return "";
  return value.month ? `${MONTHS[Number(value.month) - 1]} ${value.year}` : value.year;
}
