/**
 * Read-only, indexed snapshot of app data used by every calculation.
 *
 * Building this once per state change keeps all the maths O(habits · days)
 * instead of scanning arrays repeatedly, and — more importantly — guarantees
 * that every screen computes streaks and scores from the *same* inputs.
 */
import { compareKeys, minKey } from '../../utils/date.js';
import { completionId } from '../../utils/id.js';
export function buildCalcContext(data, today) {
    const habitById = new Map();
    for (const habit of data.habits)
        habitById.set(habit.id, habit);
    const categoryById = new Map();
    for (const category of data.categories)
        categoryById.set(category.id, category);
    const completions = new Map();
    const completionsByHabit = new Map();
    const completionsByDate = new Map();
    for (const record of data.completions) {
        completions.set(completionId(record.habitId, record.date), record);
        const forHabit = completionsByHabit.get(record.habitId);
        if (forHabit)
            forHabit.push(record);
        else
            completionsByHabit.set(record.habitId, [record]);
        const forDate = completionsByDate.get(record.date);
        if (forDate)
            forDate.push(record);
        else
            completionsByDate.set(record.date, [record]);
    }
    for (const list of completionsByHabit.values()) {
        list.sort((a, b) => compareKeys(a.date, b.date));
    }
    const xpByDate = new Map();
    for (const event of data.xpEvents) {
        xpByDate.set(event.date, (xpByDate.get(event.date) ?? 0) + event.amount);
    }
    const entries = new Map();
    for (const entry of data.dailyEntries)
        entries.set(entry.date, entry);
    let earliest = today;
    for (const habit of data.habits)
        earliest = minKey(earliest, habit.startDate);
    for (const record of data.completions)
        earliest = minKey(earliest, record.date);
    for (const entry of data.dailyEntries)
        earliest = minKey(earliest, entry.date);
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
export function getCompletion(ctx, habitId, date) {
    return ctx.completions.get(completionId(habitId, date));
}
/** Progress ratio of a habit on a day, clamped to 0–1. */
export function completionRatio(ctx, habit, date) {
    const record = getCompletion(ctx, habit.id, date);
    if (!record)
        return 0;
    const target = record.target > 0 ? record.target : habit.target > 0 ? habit.target : 1;
    if (record.completed)
        return 1;
    const ratio = record.value / target;
    if (!Number.isFinite(ratio) || ratio <= 0)
        return 0;
    return ratio > 1 ? 1 : ratio;
}
export function isCompleted(ctx, habitId, date) {
    return getCompletion(ctx, habitId, date)?.completed === true;
}
//# sourceMappingURL=context.js.map