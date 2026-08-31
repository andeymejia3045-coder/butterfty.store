/**
 * Habit scheduling and difficulty weighting.
 *
 * A habit is "scheduled" on a day when the system expects it to be done that
 * day. Only scheduled habits count toward the Life Score, the daily rate and
 * the daily streak, so this function is the denominator of the whole app.
 */

import type { Difficulty, Habit, LocalDate } from '../../types/index.js';
import { startOfWeek, weekdayOf } from '../../utils/date.js';
import type { CalcContext } from './context.js';
import { isCompleted } from './context.js';

/** Relative importance of a habit inside its category's score. */
const DIFFICULTY_WEIGHT: Record<Difficulty, number> = {
  easy: 1,
  normal: 1.5,
  hard: 2,
  extreme: 2.5,
};

/** XP suggested by difficulty (the user can override it per habit). */
const DIFFICULTY_XP: Record<Difficulty, number> = {
  easy: 10,
  normal: 20,
  hard: 35,
  extreme: 50,
};

export function difficultyWeight(difficulty: Difficulty): number {
  return DIFFICULTY_WEIGHT[difficulty];
}

export function suggestedXp(difficulty: Difficulty): number {
  return DIFFICULTY_XP[difficulty];
}

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'Easy',
  normal: 'Normal',
  hard: 'Hard',
  extreme: 'Extreme',
};

/**
 * True when `habit` is expected on `date`.
 *
 * Rules:
 *  - never before its start date;
 *  - never after the day it was archived;
 *  - "daily"  → every day;
 *  - "days"   → only the selected weekdays;
 *  - "weekly" → expected on every day of the week until the weekly quota is
 *               met, and always on days where it was actually completed. This
 *               keeps "3× per week" honest without forcing fixed weekdays.
 */
export function isScheduledOn(ctx: CalcContext, habit: Habit, date: LocalDate): boolean {
  if (date < habit.startDate) return false;
  if (habit.archivedAt !== null && date > habit.archivedAt) return false;

  switch (habit.frequency.kind) {
    case 'daily':
      return true;
    case 'days':
      return habit.frequency.days.includes(weekdayOf(date));
    case 'weekly': {
      if (isCompleted(ctx, habit.id, date)) return true;
      const quota = habit.frequency.timesPerWeek > 0 ? habit.frequency.timesPerWeek : 1;
      const weekStartDate = startOfWeek(date, ctx.weekStart);
      const done = countCompletionsBetween(ctx, habit.id, weekStartDate, date, true);
      return done < quota;
    }
    default:
      return false;
  }
}

/**
 * Number of completed days for a habit within [from, to].
 * `exclusiveEnd` drops the `to` day itself (used by the weekly quota rule).
 */
export function countCompletionsBetween(
  ctx: CalcContext,
  habitId: string,
  from: LocalDate,
  to: LocalDate,
  exclusiveEnd = false,
): number {
  const list = ctx.completionsByHabit.get(habitId);
  if (!list) return 0;
  let count = 0;
  for (const record of list) {
    if (!record.completed) continue;
    if (record.date < from) continue;
    if (exclusiveEnd ? record.date >= to : record.date > to) continue;
    count += 1;
  }
  return count;
}

/** Habits expected on `date`, in the user's chosen order. */
export function habitsScheduledOn(ctx: CalcContext, date: LocalDate): Habit[] {
  const out: Habit[] = [];
  for (const habit of ctx.habits) {
    if (isScheduledOn(ctx, habit, date)) out.push(habit);
  }
  out.sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
  return out;
}

/** Human label for a frequency, e.g. "Mon–Fri" or "3× per week". */
export function frequencyLabel(habit: Habit): string {
  const { kind, days, timesPerWeek } = habit.frequency;
  if (kind === 'daily') return 'Every day';
  if (kind === 'weekly') return `${timesPerWeek}× per week`;
  if (days.length === 0) return 'No days selected';
  if (days.length === 7) return 'Every day';

  const letters = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const sorted = [...days].sort((a, b) => a - b);

  const isWeekdays = sorted.length === 5 && sorted.every((d, i) => d === i + 1);
  if (isWeekdays) return 'Mon–Fri';

  const isWeekend = sorted.length === 2 && sorted[0] === 0 && sorted[1] === 6;
  if (isWeekend) return 'Weekends';

  return sorted
    .map((d) => letters[d] ?? '')
    .filter(Boolean)
    .join(' · ');
}
