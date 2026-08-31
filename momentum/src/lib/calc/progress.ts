/**
 * Daily progress and the Life Score.
 *
 * LIFE SCORE (0–100) for a day
 * ---------------------------
 *   For every habit scheduled that day we take its progress ratio
 *   r = clamp(value / target, 0, 1) and its difficulty weight w.
 *
 *   Category score   Sc = Σ(r · w) / Σ(w)                (habits of that category)
 *   Life Score       LS = Σ(Wc · Sc) / Σ(Wc) · 100       (Wc = category weight)
 *
 *   Only categories that actually have habits scheduled that day take part, so
 *   a rest day never dilutes the score. The result depends exclusively on
 *   logged activity — there is no randomness and no time decay.
 */

import type { CategoryScore, DayProgress, LocalDate } from '../../types/index.js';
import { clamp01 } from '../../utils/format.js';
import type { CalcContext } from './context.js';
import { completionRatio } from './context.js';
import { difficultyWeight, habitsScheduledOn } from './schedule.js';

interface CategoryAccumulator {
  weightedRatio: number;
  weight: number;
  scheduled: number;
  completed: number;
}

export function calculateLifeScore(ctx: CalcContext, date: LocalDate): number {
  return calculateDayProgress(ctx, date).lifeScore;
}

export function calculateDayProgress(ctx: CalcContext, date: LocalDate): DayProgress {
  const scheduled = habitsScheduledOn(ctx, date);
  const perCategoryAcc = new Map<string, CategoryAccumulator>();

  let completedCount = 0;

  for (const habit of scheduled) {
    const ratio = completionRatio(ctx, habit, date);
    const weight = difficultyWeight(habit.difficulty);
    const done = ratio >= 1;
    if (done) completedCount += 1;

    const acc = perCategoryAcc.get(habit.categoryId) ?? {
      weightedRatio: 0,
      weight: 0,
      scheduled: 0,
      completed: 0,
    };
    acc.weightedRatio += ratio * weight;
    acc.weight += weight;
    acc.scheduled += 1;
    if (done) acc.completed += 1;
    perCategoryAcc.set(habit.categoryId, acc);
  }

  const perCategory: CategoryScore[] = [];
  let weightedSum = 0;
  let weightTotal = 0;

  for (const [categoryId, acc] of perCategoryAcc) {
    const categoryScore = acc.weight > 0 ? acc.weightedRatio / acc.weight : 0;
    const categoryWeight = ctx.categoryById.get(categoryId)?.weight ?? 1;
    weightedSum += categoryScore * categoryWeight;
    weightTotal += categoryWeight;
    perCategory.push({
      categoryId,
      score: Math.round(clamp01(categoryScore) * 100),
      scheduled: acc.scheduled,
      completed: acc.completed,
    });
  }

  perCategory.sort((a, b) => b.score - a.score);

  const lifeScore =
    weightTotal > 0 ? Math.round(clamp01(weightedSum / weightTotal) * 100) : 0;
  const rate = scheduled.length > 0 ? completedCount / scheduled.length : 0;

  return {
    date,
    lifeScore,
    scheduled: scheduled.length,
    completed: completedCount,
    rate,
    successful: scheduled.length > 0 && rate >= ctx.successThreshold,
    perfect: scheduled.length > 0 && completedCount === scheduled.length,
    xp: ctx.xpByDate.get(date) ?? 0,
    perCategory,
  };
}

/**
 * Completion rate across a range of days (inclusive).
 * Days with nothing scheduled are ignored instead of counted as failures.
 */
export function calculateCompletionRate(
  ctx: CalcContext,
  days: LocalDate[],
  dayProgress: (date: LocalDate) => DayProgress = (d) => calculateDayProgress(ctx, d),
): number {
  let scheduled = 0;
  let completed = 0;
  for (const day of days) {
    const progress = dayProgress(day);
    scheduled += progress.scheduled;
    completed += progress.completed;
  }
  return scheduled > 0 ? completed / scheduled : 0;
}
