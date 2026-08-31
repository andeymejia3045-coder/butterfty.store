/**
 * Long-horizon scores: Discipline Score and Momentum.
 *
 * DISCIPLINE SCORE (0–100) — deterministic, no randomness, no decay tricks.
 * ------------------------------------------------------------------------
 *   r7    = completion rate over the last 7 days   (0–1)
 *   r30   = completion rate over the last 30 days  (0–1)
 *   rAll  = completion rate over the whole history (0–1)
 *   sF    = min(currentDailyStreak / 30, 1)        (0–1)
 *
 *   DS = round( 100 · (0.35·r7 + 0.35·r30 + 0.20·sF + 0.10·rAll) )
 *
 *   Rationale: recent behaviour dominates (70%), consistency over a month is
 *   weighted the same as the last week so one strong week cannot fake it, the
 *   streak adds a real but capped bonus, and lifetime history contributes a
 *   small stabilising floor. A brand-new install with no logged days scores 0.
 *
 * MOMENTUM
 * --------
 *   delta = r(last 7 days) − r(the 7 days before that)
 *     delta ≤ −0.15                    → Falling
 *     −0.15 < delta ≤ −0.05            → Low
 *     −0.05 < delta <  0.05            → Stable
 *      0.05 ≤ delta <  0.15            → Strong
 *      delta ≥ 0.15                    → Unstoppable
 *   Special case: when both weeks are ≥ 0.90 the state is Unstoppable, because
 *   staying near-perfect cannot produce a positive delta.
 */

import type {
  DayProgress,
  LocalDate,
  MomentumResult,
  MomentumState,
} from '../../types/index.js';
import { addDays, diffDays, lastNDays, rangeKeys } from '../../utils/date.js';
import { clamp01 } from '../../utils/format.js';
import type { CalcContext } from './context.js';
import { calculateCompletionRate } from './progress.js';

type ProgressFn = (date: LocalDate) => DayProgress;

export function calculateDisciplineScore(
  ctx: CalcContext,
  dayProgress: ProgressFn,
  today: LocalDate = ctx.today,
): number {
  const r7 = calculateCompletionRate(ctx, lastNDays(today, 7), dayProgress);
  const r30 = calculateCompletionRate(ctx, lastNDays(today, 30), dayProgress);

  const historyLength = Math.min(diffDays(ctx.earliest, today) + 1, 3650);
  const allDays =
    historyLength > 0 ? rangeKeys(addDays(today, -(historyLength - 1)), today) : [today];
  const rAll = calculateCompletionRate(ctx, allDays, dayProgress);

  const streak = currentDailyStreakLength(ctx, dayProgress, today);
  const streakFactor = clamp01(streak / 30);

  const score = 0.35 * r7 + 0.35 * r30 + 0.2 * streakFactor + 0.1 * rAll;
  return Math.round(clamp01(score) * 100);
}

/**
 * Local, allocation-free streak walk. Mirrors `calculateDailyStreak` but only
 * needs the current length, which keeps the Discipline Score cheap.
 */
function currentDailyStreakLength(
  ctx: CalcContext,
  dayProgress: ProgressFn,
  today: LocalDate,
): number {
  let cursor = today;
  const todayProgress = dayProgress(today);
  if (todayProgress.scheduled > 0 && !todayProgress.successful) {
    cursor = addDays(today, -1);
  }
  let streak = 0;
  for (let guard = 0; guard < 3650; guard += 1) {
    if (cursor < ctx.earliest) break;
    const progress = dayProgress(cursor);
    if (progress.scheduled > 0) {
      if (!progress.successful) break;
      streak += 1;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function calculateMomentum(
  ctx: CalcContext,
  dayProgress: ProgressFn,
  today: LocalDate = ctx.today,
): MomentumResult {
  const current = calculateCompletionRate(ctx, lastNDays(today, 7), dayProgress);
  const previous = calculateCompletionRate(
    ctx,
    lastNDays(addDays(today, -7), 7),
    dayProgress,
  );
  const delta = current - previous;

  let state: MomentumState;
  if (current >= 0.9 && previous >= 0.9) state = 'unstoppable';
  else if (delta <= -0.15) state = 'falling';
  else if (delta <= -0.05) state = 'low';
  else if (delta < 0.05) state = 'stable';
  else if (delta < 0.15) state = 'strong';
  else state = 'unstoppable';

  return { state, delta, current, previous };
}

export const MOMENTUM_LABEL: Record<MomentumState, string> = {
  falling: 'Falling',
  low: 'Low',
  stable: 'Stable',
  strong: 'Strong',
  unstoppable: 'Unstoppable',
};

/** Ordered from worst to best — used for colour ramps. */
export const MOMENTUM_RANK: Record<MomentumState, number> = {
  falling: 0,
  low: 1,
  stable: 2,
  strong: 3,
  unstoppable: 4,
};
