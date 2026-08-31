/**
 * ProgressEngine — the single place the UI asks questions about progress.
 *
 * It is a thin, memoising facade over the pure functions in `lib/calc`. One
 * engine instance is created per data snapshot; nothing in it mutates state.
 * Because every screen goes through the same instance, the Life Score shown on
 * Today, the ring in Progress and the cell in Calendar can never disagree.
 */
import { addDays, diffDays, endOfMonth, lastNDays, monthKey, rangeKeys, startOfMonth, startOfWeek, todayKey, weekDays, } from '../utils/date.js';
import { clamp01 } from '../utils/format.js';
import { buildCalcContext, getCompletion } from './calc/context.js';
import { calculateCompletionRate, calculateDayProgress } from './calc/progress.js';
import { countCompletionsBetween, habitsScheduledOn, isScheduledOn, } from './calc/schedule.js';
import { calculateDisciplineScore, calculateMomentum } from './calc/scores.js';
import { calculateDailyStreak, calculateHabitStreak } from './calc/streaks.js';
import { calculateLevel, calculateRank } from './calc/xp.js';
export class ProgressEngine {
    ctx;
    today;
    dayCache = new Map();
    habitStreakCache = new Map();
    dailyStreakCache = null;
    disciplineCache = null;
    momentumCache = null;
    constructor(data, today = todayKey()) {
        this.ctx = buildCalcContext(data, today);
        this.today = today;
    }
    /** Bound reference used by the pure calculators. */
    dayProgress = (date) => {
        const cached = this.dayCache.get(date);
        if (cached)
            return cached;
        const computed = calculateDayProgress(this.ctx, date);
        this.dayCache.set(date, computed);
        return computed;
    };
    /* -------------------------------------------------------------- */
    /* Habits                                                          */
    /* -------------------------------------------------------------- */
    habitsFor(date) {
        return habitsScheduledOn(this.ctx, date);
    }
    isScheduled(habit, date) {
        return isScheduledOn(this.ctx, habit, date);
    }
    valueFor(habitId, date) {
        return getCompletion(this.ctx, habitId, date)?.value ?? 0;
    }
    noteFor(habitId, date) {
        return getCompletion(this.ctx, habitId, date)?.note ?? '';
    }
    isDone(habitId, date) {
        return getCompletion(this.ctx, habitId, date)?.completed === true;
    }
    habitStreak(habit) {
        const cached = this.habitStreakCache.get(habit.id);
        if (cached)
            return cached;
        const computed = calculateHabitStreak(this.ctx, habit, this.today);
        this.habitStreakCache.set(habit.id, computed);
        return computed;
    }
    /** Completions this week for "X times per week" habits. */
    weeklyProgress(habit, date = this.today) {
        const start = startOfWeek(date, this.ctx.weekStart);
        return countCompletionsBetween(this.ctx, habit.id, start, addDays(start, 6));
    }
    /* -------------------------------------------------------------- */
    /* Aggregate scores                                                */
    /* -------------------------------------------------------------- */
    lifeScore(date = this.today) {
        return this.dayProgress(date).lifeScore;
    }
    dailyStreak() {
        if (!this.dailyStreakCache) {
            this.dailyStreakCache = calculateDailyStreak(this.ctx, this.dayProgress, this.today);
        }
        return this.dailyStreakCache;
    }
    disciplineScore() {
        if (this.disciplineCache === null) {
            this.disciplineCache = calculateDisciplineScore(this.ctx, this.dayProgress, this.today);
        }
        return this.disciplineCache;
    }
    momentum() {
        if (!this.momentumCache) {
            this.momentumCache = calculateMomentum(this.ctx, this.dayProgress, this.today);
        }
        return this.momentumCache;
    }
    completionRate(days) {
        return calculateCompletionRate(this.ctx, days, this.dayProgress);
    }
    rateLastDays(count) {
        return this.completionRate(lastNDays(this.today, count));
    }
    totalXp() {
        let total = 0;
        for (const amount of this.ctx.xpByDate.values())
            total += amount;
        return total;
    }
    xpOn(date) {
        return this.ctx.xpByDate.get(date) ?? 0;
    }
    level() {
        return calculateLevel(this.totalXp());
    }
    rank() {
        return calculateRank(this.level().level);
    }
    entry(date) {
        return this.ctx.entries.get(date);
    }
    /* -------------------------------------------------------------- */
    /* History windows                                                 */
    /* -------------------------------------------------------------- */
    /** All days that carry any signal, oldest first. */
    historyDays() {
        const span = diffDays(this.ctx.earliest, this.today);
        if (span < 0)
            return [this.today];
        return rangeKeys(this.ctx.earliest, this.today);
    }
    trackedDays() {
        let count = 0;
        for (const day of this.historyDays()) {
            const progress = this.dayProgress(day);
            if (progress.scheduled > 0 && progress.completed > 0)
                count += 1;
        }
        return count;
    }
    weekSummary(anyDayOfWeek) {
        const days = weekDays(anyDayOfWeek, this.ctx.weekStart);
        const start = days[0] ?? anyDayOfWeek;
        let scoreSum = 0;
        let scoredDays = 0;
        let perfectDays = 0;
        let successfulDays = 0;
        let xp = 0;
        for (const day of days) {
            if (day > this.today)
                continue;
            const progress = this.dayProgress(day);
            xp += progress.xp;
            if (progress.scheduled > 0) {
                scoreSum += progress.lifeScore;
                scoredDays += 1;
                if (progress.perfect)
                    perfectDays += 1;
                if (progress.successful)
                    successfulDays += 1;
            }
        }
        const categories = this.categoryPerformance(start, days[6] ?? anyDayOfWeek).filter((c) => c.scheduled > 0);
        return {
            start,
            days,
            score: scoredDays > 0 ? Math.round(scoreSum / scoredDays) : 0,
            perfectDays,
            successfulDays,
            xp,
            bestCategory: categories.length > 0 ? (categories[0] ?? null) : null,
        };
    }
    /* -------------------------------------------------------------- */
    /* Analytics                                                       */
    /* -------------------------------------------------------------- */
    habitPerformance(from, to) {
        const days = rangeKeys(from, to).filter((d) => d <= this.today);
        const out = [];
        for (const habit of this.ctx.habits) {
            let scheduled = 0;
            let completed = 0;
            for (const day of days) {
                if (!isScheduledOn(this.ctx, habit, day))
                    continue;
                scheduled += 1;
                if (this.isDone(habit.id, day))
                    completed += 1;
            }
            if (scheduled === 0)
                continue;
            out.push({
                habit,
                scheduled,
                completed,
                rate: completed / scheduled,
                streak: this.habitStreak(habit).current,
            });
        }
        out.sort((a, b) => b.rate - a.rate || b.scheduled - a.scheduled);
        return out;
    }
    categoryPerformance(from, to) {
        const days = rangeKeys(from, to).filter((d) => d <= this.today);
        const totals = new Map();
        for (const habit of this.ctx.habits) {
            for (const day of days) {
                if (!isScheduledOn(this.ctx, habit, day))
                    continue;
                const acc = totals.get(habit.categoryId) ?? { scheduled: 0, completed: 0 };
                acc.scheduled += 1;
                if (this.isDone(habit.id, day))
                    acc.completed += 1;
                totals.set(habit.categoryId, acc);
            }
        }
        const out = [];
        for (const category of this.ctx.categories) {
            const acc = totals.get(category.id) ?? { scheduled: 0, completed: 0 };
            out.push({
                category,
                scheduled: acc.scheduled,
                completed: acc.completed,
                rate: acc.scheduled > 0 ? acc.completed / acc.scheduled : 0,
            });
        }
        out.sort((a, b) => b.rate - a.rate || b.scheduled - a.scheduled);
        return out;
    }
    /** Completion fraction per day for a range — feeds charts and the heatmap. */
    series(from, to) {
        return rangeKeys(from, to).map((date) => ({
            date,
            value: date > this.today ? 0 : clamp01(this.dayProgress(date).rate),
        }));
    }
    xpSeries(from, to) {
        return rangeKeys(from, to).map((date) => ({
            date,
            value: this.xpOn(date),
        }));
    }
    lifeScoreSeries(from, to) {
        return rangeKeys(from, to).map((date) => ({
            date,
            value: date > this.today ? 0 : this.dayProgress(date).lifeScore,
        }));
    }
    records() {
        const days = this.historyDays();
        let mostXp = 0;
        let mostXpDate = null;
        let perfectDays = 0;
        let totalCompletions = 0;
        for (const day of days) {
            const progress = this.dayProgress(day);
            if (progress.xp > mostXp) {
                mostXp = progress.xp;
                mostXpDate = day;
            }
            if (progress.perfect)
                perfectDays += 1;
            totalCompletions += progress.completed;
        }
        // Most perfect days inside a single calendar week.
        let bestWeek = 0;
        let bestWeekStart = null;
        const seenWeeks = new Set();
        for (const day of days) {
            const start = startOfWeek(day, this.ctx.weekStart);
            if (seenWeeks.has(start))
                continue;
            seenWeeks.add(start);
            let count = 0;
            for (const weekDay of rangeKeys(start, addDays(start, 6))) {
                if (weekDay > this.today)
                    break;
                if (this.dayProgress(weekDay).perfect)
                    count += 1;
            }
            if (count > bestWeek) {
                bestWeek = count;
                bestWeekStart = start;
            }
        }
        // Best calendar month by completion rate (months with real activity only).
        let bestMonthRate = 0;
        let bestMonth = null;
        const seenMonths = new Set();
        for (const day of days) {
            const mk = monthKey(day);
            if (seenMonths.has(mk))
                continue;
            seenMonths.add(mk);
            const monthDays = rangeKeys(startOfMonth(day), endOfMonth(day)).filter((d) => d <= this.today);
            let scheduled = 0;
            let completed = 0;
            for (const monthDay of monthDays) {
                const progress = this.dayProgress(monthDay);
                scheduled += progress.scheduled;
                completed += progress.completed;
            }
            if (scheduled < 5)
                continue;
            const rate = completed / scheduled;
            if (rate > bestMonthRate) {
                bestMonthRate = rate;
                bestMonth = mk;
            }
        }
        const streak = this.dailyStreak();
        return {
            longestStreak: streak.best,
            mostXpInOneDay: { value: mostXp, date: mostXpDate },
            mostPerfectDaysInWeek: { value: bestWeek, weekStart: bestWeekStart },
            bestMonth: { rate: bestMonthRate, month: bestMonth },
            highestDisciplineScore: this.disciplineScore(),
            totalPerfectDays: perfectDays,
            totalCompletions,
            daysTracked: this.trackedDays(),
        };
    }
    /** Derived progress for a goal, 0–100. */
    goalProgress(goal) {
        if (goal.status === 'completed')
            return 100;
        if (goal.progressMode === 'manual') {
            return Math.round(clamp01(goal.manualProgress / 100) * 100);
        }
        const linked = goal.habitIds
            .map((id) => this.ctx.habitById.get(id))
            .filter((habit) => habit !== undefined);
        if (linked.length === 0)
            return 0;
        const from = addDays(this.today, -29);
        let sum = 0;
        for (const habit of linked) {
            let scheduled = 0;
            let completed = 0;
            for (const day of rangeKeys(from, this.today)) {
                if (!isScheduledOn(this.ctx, habit, day))
                    continue;
                scheduled += 1;
                if (this.isDone(habit.id, day))
                    completed += 1;
            }
            sum += scheduled > 0 ? completed / scheduled : 0;
        }
        return Math.round((sum / linked.length) * 100);
    }
}
//# sourceMappingURL=engine.js.map