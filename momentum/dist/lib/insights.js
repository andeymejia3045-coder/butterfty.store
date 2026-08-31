/**
 * SMART INSIGHTS — pattern detection with plain rules over local data.
 * No external model, no network. Every sentence is backed by a real count.
 */
import { addDays, lastNDays, weekdayLong, weekdayOf } from '../utils/date.js';
import { MOMENTUM_LABEL } from './calc/scores.js';
const MAX_INSIGHTS = 4;
export function generateInsights(engine) {
    const out = [];
    const today = engine.today;
    const todayProgress = engine.dayProgress(today);
    /* 1 — one habit away from a perfect day */
    const remaining = todayProgress.scheduled - todayProgress.completed;
    if (remaining === 1) {
        out.push({
            id: 'one-away',
            tone: 'positive',
            text: 'You are 1 habit away from a Perfect Day.',
        });
    }
    /* 2 — this week vs last week */
    const thisWeekRate = engine.completionRate(lastNDays(today, 7));
    const lastWeekRate = engine.completionRate(lastNDays(addDays(today, -7), 7));
    if (thisWeekRate > 0 || lastWeekRate > 0) {
        const deltaPoints = Math.round((thisWeekRate - lastWeekRate) * 100);
        if (deltaPoints >= 5) {
            out.push({
                id: 'week-up',
                tone: 'positive',
                text: `Your current week is ${deltaPoints}% stronger than last week.`,
            });
        }
        else if (deltaPoints <= -5) {
            out.push({
                id: 'week-down',
                tone: 'warning',
                text: `Your current week is ${Math.abs(deltaPoints)}% weaker than last week.`,
            });
        }
    }
    /* 3 — longest active habit streak */
    let bestHabitName = '';
    let bestHabitStreak = 0;
    for (const habit of engine.ctx.habits) {
        if (habit.archived)
            continue;
        const streak = engine.habitStreak(habit).current;
        if (streak > bestHabitStreak) {
            bestHabitStreak = streak;
            bestHabitName = habit.name;
        }
    }
    if (bestHabitStreak >= 3) {
        out.push({
            id: 'habit-streak',
            tone: 'positive',
            text: `You've completed ${bestHabitName} ${bestHabitStreak} times in a row.`,
        });
    }
    /* 4 — category improvement over 14 days */
    const currentCats = engine.categoryPerformance(addDays(today, -6), today);
    const previousCats = engine.categoryPerformance(addDays(today, -13), addDays(today, -7));
    const previousByCategory = new Map(previousCats.map((c) => [c.category.id, c.rate]));
    for (const current of currentCats) {
        if (current.scheduled < 3)
            continue;
        const before = previousByCategory.get(current.category.id);
        if (before === undefined || before === 0)
            continue;
        const deltaPoints = Math.round((current.rate - before) * 100);
        if (deltaPoints >= 10) {
            out.push({
                id: `cat-up-${current.category.id}`,
                tone: 'positive',
                text: `Your ${current.category.name} score increased ${deltaPoints}% this week.`,
            });
            break;
        }
    }
    /* 5 — weekday the user misses most (needs at least 3 misses) */
    const weakest = weakestWeekday(engine);
    if (weakest) {
        out.push({
            id: 'weak-weekday',
            tone: 'warning',
            text: `You miss ${weakest.habitName} most often on ${weakest.weekday}s.`,
        });
    }
    /* 6 — momentum readout as a fallback so the section is never empty */
    if (out.length < MAX_INSIGHTS) {
        const momentum = engine.momentum();
        out.push({
            id: 'momentum',
            tone: momentum.state === 'falling' || momentum.state === 'low'
                ? 'warning'
                : momentum.state === 'stable'
                    ? 'neutral'
                    : 'positive',
            text: `Momentum is ${MOMENTUM_LABEL[momentum.state].toLowerCase()} — last 7 days at ${Math.round(momentum.current * 100)}%.`,
        });
    }
    return out.slice(0, MAX_INSIGHTS);
}
/** The (habit, weekday) pair with the most misses over the last 8 weeks. */
function weakestWeekday(engine) {
    const days = lastNDays(engine.today, 56);
    let worstCount = 0;
    let worst = null;
    for (const habit of engine.ctx.habits) {
        if (habit.archived)
            continue;
        const misses = [0, 0, 0, 0, 0, 0, 0];
        for (const day of days) {
            if (day === engine.today)
                continue;
            if (!engine.isScheduled(habit, day))
                continue;
            if (engine.isDone(habit.id, day))
                continue;
            const index = weekdayOf(day);
            misses[index] = (misses[index] ?? 0) + 1;
        }
        for (let i = 0; i < 7; i += 1) {
            const count = misses[i] ?? 0;
            if (count >= 3 && count > worstCount) {
                worstCount = count;
                worst = { habitName: habit.name, weekday: weekdayLong(i) };
            }
        }
    }
    return worst;
}
//# sourceMappingURL=insights.js.map