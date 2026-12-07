import { z } from "zod";

import { CRUTCHES, DELIVERY } from "./config";

/**
 * Speech-only delivery metrics, worked out from the transcript's timing
 * with no AI (docs/PHASE_8_PLAN.md § 3). Pure, so it's easy to check by hand.
 */

export type DeliveryTurn = { speaker: "INTERVIEWER" | "CANDIDATE"; text: string; startMs: number; endMs: number };

export const deliveryMetricsSchema = z.object({
  version: z.number(),
  answers: z.number(),
  words: z.number(),
  /** Words per minute of candidate speech. Null when turn end times are unknown. */
  pace: z.number().nullable(),
  answerSeconds: z.object({ mean: z.number(), longest: z.number() }).nullable(),
  /** Gap from the interviewer finishing to the candidate starting. Null when end times are unknown. */
  pauses: z.object({ medianSeconds: z.number(), longCount: z.number() }).nullable(),
  crutches: z.object({ per100: z.number(), total: z.number(), top: z.array(z.object({ label: z.string(), count: z.number() })) }),
});
export type DeliveryMetrics = z.infer<typeof deliveryMetricsSchema>;

type Answer = { words: number; startMs: number; endMs: number; speakingMs: number; text: string };

export function countWords(text: string) {
  return text.trim().split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

/**
 * The normaliser falls back to "ends when the next turn starts" when the
 * provider gives no end times. Then no turn ever ends before the next begins,
 * and pace and pauses can't be measured honestly.
 */
export function hasRealTimings(turns: DeliveryTurn[]) {
  return turns.some((turn, index) => index < turns.length - 1 && turn.endMs < turns[index + 1].startMs);
}

function groupAnswers(turns: DeliveryTurn[]) {
  const answers: (Answer & { previousInterviewerEndMs: number | null })[] = [];
  let lastInterviewerEnd: number | null = null;
  let previousSpeaker: DeliveryTurn["speaker"] | null = null;
  for (const turn of turns) {
    if (turn.speaker === "INTERVIEWER") {
      lastInterviewerEnd = turn.endMs;
    } else {
      const speakingMs = Math.max(0, turn.endMs - turn.startMs);
      const words = countWords(turn.text);
      const current = answers.at(-1);
      if (previousSpeaker === "CANDIDATE" && current) {
        current.words += words;
        current.endMs = turn.endMs;
        current.speakingMs += speakingMs;
        current.text += ` ${turn.text}`;
      } else {
        answers.push({ words, startMs: turn.startMs, endMs: turn.endMs, speakingMs, text: turn.text, previousInterviewerEndMs: lastInterviewerEnd });
      }
    }
    previousSpeaker = turn.speaker;
  }
  return answers;
}

function median(values: number[]) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

export function countCrutches(text: string) {
  return CRUTCHES.map(({ label, pattern }) => ({ label, count: text.match(new RegExp(pattern.source, pattern.flags))?.length ?? 0 }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function deliveryMetrics(turns: DeliveryTurn[]): DeliveryMetrics {
  const ordered = [...turns].sort((a, b) => a.startMs - b.startMs);
  const timed = hasRealTimings(ordered);
  const answers = groupAnswers(ordered);
  const words = answers.reduce((sum, answer) => sum + answer.words, 0);
  const speakingMs = answers.reduce((sum, answer) => sum + answer.speakingMs, 0);
  const crutches = countCrutches(answers.map((answer) => answer.text).join(" "));
  const crutchTotal = crutches.reduce((sum, entry) => sum + entry.count, 0);
  const lengths = answers.map((answer) => Math.max(0, answer.endMs - answer.startMs) / 1000);
  const gaps = timed
    ? answers.flatMap((answer) => answer.previousInterviewerEndMs === null ? [] : [Math.max(0, answer.startMs - answer.previousInterviewerEndMs) / 1000])
    : [];

  return {
    version: DELIVERY.version,
    answers: answers.length,
    words,
    pace: timed && speakingMs >= 10_000 && words ? Math.round(words / (speakingMs / 60_000)) : null,
    answerSeconds: lengths.length
      ? { mean: round1(lengths.reduce((sum, value) => sum + value, 0) / lengths.length), longest: round1(Math.max(...lengths)) }
      : null,
    pauses: gaps.length
      ? { medianSeconds: round1(median(gaps)), longCount: gaps.filter((gap) => gap > DELIVERY.pauseSeconds.long).length }
      : null,
    crutches: { per100: words ? round1((crutchTotal / words) * 100) : 0, total: crutchTotal, top: crutches.slice(0, 3) },
  };
}

export type DeliveryRow = {
  key: "pace" | "answers" | "pauses" | "crutches";
  label: string;
  value: string;
  /** Compact value for "last time …" comparisons. */
  short: string;
  word: string;
  good: boolean;
  /** 0–1 position of the value and the good range on the meter. */
  fill: number;
  target: { from: number; to: number };
  detail?: string;
};

/** The report's Delivery rows (DESIGN.md › Feedback: label, verdict word and gap meter). */
export function deliveryRows(metrics: DeliveryMetrics): DeliveryRow[] {
  const rows: DeliveryRow[] = [];
  const share = (value: number, max: number) => Math.min(1, Math.max(0, value / max));
  if (metrics.pace !== null) {
    const { slow, fast, max } = DELIVERY.pace;
    const word = metrics.pace < slow ? "slow" : metrics.pace > fast ? "fast" : "steady";
    rows.push({
      key: "pace", label: "Pace", value: `${metrics.pace} words a minute`, short: `${metrics.pace} wpm`, word, good: word === "steady",
      fill: share(metrics.pace, max), target: { from: slow / max, to: fast / max },
    });
  }
  if (metrics.answerSeconds) {
    const { brief, long, max } = DELIVERY.answerSeconds;
    const mean = metrics.answerSeconds.mean;
    const word = mean < brief ? "brief" : mean > long ? "long" : "balanced";
    rows.push({
      key: "answers", label: "Answer length", value: `${Math.round(mean)} s on average`, short: `${Math.round(mean)} s`, word, good: word === "balanced",
      fill: share(mean, max), target: { from: brief / max, to: long / max },
      detail: `Longest answer ${Math.round(metrics.answerSeconds.longest)} s`,
    });
  }
  if (metrics.pauses) {
    const { quick, considered, max } = DELIVERY.pauseSeconds;
    const value = metrics.pauses.medianSeconds;
    const word = value <= quick ? "quick" : value <= considered ? "considered" : "long";
    rows.push({
      key: "pauses", label: "Pause before answering", value: `${value} s typical`, short: `${value} s`, word, good: word !== "long",
      fill: share(value, max), target: { from: 0, to: considered / max },
      detail: metrics.pauses.longCount ? `${metrics.pauses.longCount} ${metrics.pauses.longCount === 1 ? "pause" : "pauses"} over ${DELIVERY.pauseSeconds.long} s` : undefined,
    });
  }
  const { rare, noticeable, max } = DELIVERY.crutchesPer100;
  const per100 = metrics.crutches.per100;
  const word = per100 < rare ? "rare" : per100 <= noticeable ? "noticeable" : "frequent";
  rows.push({
    key: "crutches", label: "Filler words", value: `${per100} per 100 words`, short: `${per100} per 100`, word, good: word === "rare",
    fill: share(per100, max), target: { from: 0, to: rare / max },
    detail: metrics.crutches.top.length
      ? `Most used: ${metrics.crutches.top.map((entry) => `“${entry.label}” ×${entry.count}`).join(", ")}`
      : undefined,
  });
  return rows;
}
