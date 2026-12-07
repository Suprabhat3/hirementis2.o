import { SCORE_WORDS, SKILL_UPDATE, VERDICTS, type Verdict } from "./config";

/** Overall score: question scores weighted by each question's planned minutes, to one decimal. */
export function overallScore(questions: { score: number; minutes: number }[]): number {
  const weight = questions.reduce((sum, question) => sum + Math.max(1, question.minutes), 0);
  if (!weight) return 0;
  const total = questions.reduce((sum, question) => sum + clampScore(question.score) * Math.max(1, question.minutes), 0);
  return Math.round((total / weight) * 10) / 10;
}

export function verdictFor(score: number): Verdict {
  if (score >= VERDICTS.STRONG.min) return "STRONG";
  if (score >= VERDICTS.LEAN_HIRE.min) return "LEAN_HIRE";
  return "NOT_YET";
}

export function verdictLabel(verdict: string | null | undefined) {
  return verdict && verdict in VERDICTS ? VERDICTS[verdict as Verdict].label : null;
}

export function scoreWord(score: number) {
  return SCORE_WORDS.find((entry) => score >= entry.min) ?? SCORE_WORDS[SCORE_WORDS.length - 1];
}

/** "7.4" — always one decimal, so scores line up. */
export function formatScore(score: number) {
  return clampScore(score).toFixed(1);
}

export function clampScore(score: number) {
  return Math.min(10, Math.max(0, Number.isFinite(score) ? score : 0));
}

/**
 * Moves a 0–5 skill level towards what the interview showed (a 0–10 score is
 * level score/2), up or down. New skills start at the interview's level.
 */
export function nextSkillLevel(current: { level: number; confidence: number } | null, score: number) {
  const shown = clampScore(score) / 2;
  if (!current) return { level: round2(shown), confidence: SKILL_UPDATE.newSkillConfidence };
  const level = current.level + SKILL_UPDATE.pull * (shown - current.level);
  return {
    level: round2(Math.min(5, Math.max(0, level))),
    confidence: round2(Math.min(1, current.confidence + SKILL_UPDATE.confidenceGain)),
  };
}

export function skillKey(name: string) {
  // Same key as roadmap planning and task evidence, so upserts meet the same row.
  return name.trim().toLowerCase();
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}
