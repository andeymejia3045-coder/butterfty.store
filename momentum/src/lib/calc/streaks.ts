/**
 * Streaks — one implementation, used everywhere.
 *
 * HABIT STREAK
 *   Consecutive *scheduled* days for that habit that were completed, walking
 *   backwards from today. Today is a grace day: if today is scheduled but not
 *   done yet, the walk starts yesterday, so an unfinished morning never
 *   displays a broken streak.
 *
 * DAILY STREAK
 *   Consecutive "Successful Days" walking backwards from today. A Successful
 *   Day is a day with at least one scheduled habit whose completion rate is
 *   >= the configurable threshold (80% by default). Days with nothing
 *   scheduled are neutral: they neither extend nor break the streak.
 *
 * Both are recomputed from history rather than stored, which makes them
 * impossible to desynchronise after edits, imports or undo.
 */

import type { DayProgress, Habit, HabitStreak, LocalDate } from '../../types/index.js';
import { addDays, diffDays } from '../../utils/date.js';
import type { CalcContext } from './context.js';
import { isCompleted } from './context.js';
import { isScheduledOn } from './schedule.js';

/** Hard stop so a corrupted date can never spin the loop forever. */
const MAX_LOOKBACK_DAYS = 3650;

export function calculateHabitStreak(
  ctx: CalcContext,
  habit: Habit,
  today: LocalDate = ctx.today,
): HabitStreak {
  return {
    current: currentHabitStreak(ctx, habit, today),
    best: bestHabitStreak(ctx, habit, today),
  };
}

function currentHabitStreak(ctx: CalcContext, habit: Habit, today: LocalDate): number {
  let cursor = today;

  if (isScheduledOn(ctx, habit, today) && !isCompleted(ctx, habit.id, today)) {
    cursor = addDays(today, -1);
  }

  let streak = 0;
  for (let guard = 0; guard < MAX_LOOKBACK_DAYS; guard += 1) {
    if (cursor < habit.startDate) break;
    if (isScheduledOn(ctx, habit, cursor)) {
      if (!isCompleted(ctx, habit.id, cursor)) break;
      streak += 1;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function bestHabitStreak(ctx: CalcContext, habit: Habit, today: LocalDate): number {
  const span = diffDays(habit.startDate, today);
  if (span < 0) return 0;

  let best = 0;
  let run = 0;
  let cursor = habit.startDate;
  const total = Math.min(span, MAX_LOOKBACK_DAYS);

  for (let i = 0; i <= total; i += 1) {
    if (isScheduledOn(ctx, habit, cursor)) {
      if (isCompleted(ctx, habit.id, cursor)) {
        run += 1;
        if (run > best) best = run;
      } else if (cursor !== today) {
        // Today is never treated as a failure while it is still in progress.
        run = 0;
      }
    }
    cursor = addDays(cursor, 1);
  }
  return best;
}

export interface DailyStreakResult {
  current: number;
  best: number;
  /** True when the streak was broken yesterday — used by "RESET. NOT QUIT." */
  brokenRecently: boolean;
}

export function calculateDailyStreak(
  ctx: CalcContext,
  dayProgress: (date: LocalDate) => DayProgress,
  today: LocalDate = ctx.today,
): DailyStreakResult {
  let cursor = today;
  const todayProgress = dayProgress(today);
  if (todayProgress.scheduled > 0 && !todayProgress.successful) {
    cursor = addDays(today, -1);
  }

  let current = 0;
  for (let guard = 0; guard < MAX_LOOKBACK_DAYS; guard += 1) {
    if (cursor < ctx.earliest) break;
    const progress = dayProgress(cursor);
    if (progress.scheduled > 0) {
      if (!progress.successful) break;
      current += 1;
    }
    cursor = addDays(cursor, -1);
  }

  let best = 0;
  let run = 0;
  let brokenRecently = false;
  const span = Math.min(diffDays(ctx.earliest, today), MAX_LOOKBACK_DAYS);
  let forward = ctx.earliest;

  for (let i = 0; i <= span; i += 1) {
    const progress = dayProgress(forward);
    if (progress.scheduled > 0) {
      if (progress.successful) {
        run += 1;
        if (run > best) best = run;
      } else if (forward !== today) {
        if (run >= 3 && diffDays(forward, today) <= 2) brokenRecently = true;
        run = 0;
      }
    }
    forward = addDays(forward, 1);
  }

  if (current > best) best = current;

  return { current, best, brokenRecently };
}
