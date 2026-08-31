/**
 * Read-only, indexed snapshot of app data used by every calculation.
 *
 * Building this once per state change keeps all the maths O(habits · days)
 * instead of scanning arrays repeatedly, and — more importantly — guarantees
 * that every screen computes streaks and scores from the *same* inputs.
 */

import type {
  AppData,
  Category,
  DailyEntry,
  Habit,
  HabitCompletion,
  LocalDate,
  WeekStart,
} from '../../types/index.js';
import { compareKeys, minKey } from '../../utils/date.js';
import { completionId } from '../../utils/id.js';

export interface CalcContext {
  /** All habits, archived included. */
  habits: Habit[];
  habitById: Map<string, Habit>;
  categories: Category[];
  categoryById: Map<string, Category>;
  /** key = `${habitId}|${date}` */
  completions: Map<string, HabitCompletion>;
  /** Per habit, ascending by date. */
  completionsByHabit: Map<string, HabitCompletion[]>;
  completionsByDate: Map<LocalDate, HabitCompletion[]>;
  xpByDate: Map<LocalDate, number>;
  entries: Map<LocalDate, DailyEntry>;
  weekStart: WeekStart;
  /** 0–1 */
  successThreshold: number;
  today: LocalDate;
  /** Oldest day the app should ever look back to. */
  earliest: LocalDate;
}

export function buildCalcContext(data: AppData, today: LocalDate): CalcContext {
  const habitById = new Map<string, Habit>();
  for (const habit of data.habits) habitById.set(habit.id, habit);

  const categoryById = new Map<string, Category>();
  for (const category of data.categories) categoryById.set(category.id, category);

  const completions = new Map<string, HabitCompletion>();
  const completionsByHabit = new Map<string, HabitCompletion[]>();
  const completionsByDate = new Map<LocalDate, HabitCompletion[]>();

  for (const record of data.completions) {
    completions.set(completionId(record.habitId, record.date), record);

    const forHabit = completionsByHabit.get(record.habitId);
    if (forHabit) forHabit.push(record);
    else completionsByHabit.set(record.habitId, [record]);

    const forDate = completionsByDate.get(record.date);
    if (forDate) forDate.push(record);
    else completionsByDate.set(record.date, [record]);
  }

  for (const list of completionsByHabit.values()) {
    list.sort((a, b) => compareKeys(a.date, b.date));
  }

  const xpByDate = new Map<LocalDate, number>();
  for (const event of data.xpEvents) {
    xpByDate.set(event.date, (xpByDate.get(event.date) ?? 0) + event.amount);
  }

  const entries = new Map<LocalDate, DailyEntry>();
  for (const entry of data.dailyEntries) entries.set(entry.date, entry);

  let earliest = today;
  for (const habit of data.habits) earliest = minKey(earliest, habit.startDate);
  for (const record of data.completions) earliest = minKey(earliest, record.date);
  for (const entry of data.dailyEntries) earliest = minKey(earliest, entry.date);

  return {
    habits: data.habits,
    habitById,
    categories: data.categories,
    categoryById,
    completions,
    completionsByHabit,
    completionsByDate,
    xpByDate,
    entries,
    weekStart: data.settings.weekStart,
    successThreshold: data.settings.successThreshold,
    today,
    earliest,
  };
}

/** Completion record for one habit/day, or undefined when untouched. */
export function getCompletion(
  ctx: CalcContext,
  habitId: string,
  date: LocalDate,
): HabitCompletion | undefined {
  return ctx.completions.get(completionId(habitId, date));
}

/** Progress ratio of a habit on a day, clamped to 0–1. */
export function completionRatio(ctx: CalcContext, habit: Habit, date: LocalDate): number {
  const record = getCompletion(ctx, habit.id, date);
  if (!record) return 0;
  const target = record.target > 0 ? record.target : habit.target > 0 ? habit.target : 1;
  if (record.completed) return 1;
  const ratio = record.value / target;
  if (!Number.isFinite(ratio) || ratio <= 0) return 0;
  return ratio > 1 ? 1 : ratio;
}

export function isCompleted(ctx: CalcContext, habitId: string, date: LocalDate): boolean {
  return getCompletion(ctx, habitId, date)?.completed === true;
}
