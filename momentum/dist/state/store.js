/**
 * Central application state.
 *
 * One mutable snapshot of `AppData`, one derived `ProgressEngine`, and a plain
 * subscription list. Every action mutates the snapshot, rebuilds the engine,
 * notifies subscribers synchronously (so the UI feels instant) and persists in
 * the background (autosave). No component ever writes to IndexedDB itself.
 */
import { ProgressEngine } from '../lib/engine.js';
import { evaluateBonuses } from '../lib/calc/xp.js';
import { suggestedXp } from '../lib/calc/schedule.js';
import * as repo from '../db/repository.js';
import { parseBackup, serializeBackup } from '../db/backup.js';
import { nowTimestamp, todayKey } from '../utils/date.js';
import { clamp } from '../utils/format.js';
import { completionId, createId } from '../utils/id.js';
const EMPTY_DATA = {
    categories: [],
    habits: [],
    completions: [],
    dailyEntries: [],
    goals: [],
    xpEvents: [],
    profile: {
        id: 'profile',
        name: '',
        identity: '',
        focusAreas: [],
        onboarded: false,
        createdAt: nowTimestamp(),
        updatedAt: nowTimestamp(),
    },
    settings: {
        id: 'settings',
        theme: 'dark',
        weekStart: 1,
        successThreshold: 0.8,
        defaultReminder: null,
        motion: 'system',
        sound: false,
        haptics: true,
        updatedAt: nowTimestamp(),
    },
};
class Store {
    listeners = new Set();
    state;
    constructor() {
        const today = todayKey();
        this.state = {
            status: 'loading',
            data: EMPTY_DATA,
            engine: new ProgressEngine(EMPTY_DATA, today),
            today,
            storageWarning: null,
            error: null,
            seeded: false,
        };
    }
    /* -------------------------------------------------------------- */
    /* Subscription                                                    */
    /* -------------------------------------------------------------- */
    getState() {
        return this.state;
    }
    subscribe(listener) {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }
    emit() {
        for (const listener of [...this.listeners])
            listener(this.state);
    }
    /** Rebuilds derived data and notifies subscribers. */
    commit(patch = {}) {
        const data = patch.data ?? this.state.data;
        const today = patch.today ?? this.state.today;
        this.state = {
            ...this.state,
            ...patch,
            data,
            today,
            engine: new ProgressEngine(data, today),
        };
        this.emit();
    }
    /* -------------------------------------------------------------- */
    /* Lifecycle                                                       */
    /* -------------------------------------------------------------- */
    async init() {
        try {
            const result = await repo.loadAppData();
            const status = repo.storageStatus();
            this.state = {
                status: 'ready',
                data: result.data,
                engine: new ProgressEngine(result.data, this.state.today),
                today: this.state.today,
                storageWarning: status.mode === 'memory'
                    ? `Saving to this device is unavailable (${status.reason ?? 'unknown reason'}). Changes will be lost when you close the app — export a backup.`
                    : null,
                error: null,
                seeded: result.seeded,
            };
            this.emit();
        }
        catch (error) {
            this.state = {
                ...this.state,
                status: 'error',
                error: error instanceof Error
                    ? error.message
                    : 'Momentum could not open its local database.',
            };
            this.emit();
        }
    }
    /** Called by a timer / visibility change so the app rolls over at midnight. */
    refreshToday() {
        const current = todayKey();
        if (current === this.state.today)
            return false;
        this.commit({ today: current });
        return true;
    }
    /* -------------------------------------------------------------- */
    /* Internal helpers                                               */
    /* -------------------------------------------------------------- */
    get data() {
        return this.state.data;
    }
    entryFor(date) {
        const existing = this.data.dailyEntries.find((e) => e.date === date);
        if (existing)
            return existing;
        const created = {
            date,
            mood: null,
            journal: '',
            learned: '',
            topPriorityHabitId: null,
            bonuses: [],
            updatedAt: nowTimestamp(),
        };
        this.data.dailyEntries.push(created);
        return created;
    }
    snapshotDay(date, habitId) {
        const key = completionId(habitId, date);
        const completion = this.data.completions.find((c) => c.id === key) ?? null;
        const entry = this.data.dailyEntries.find((e) => e.date === date) ?? null;
        return {
            date,
            completionKey: key,
            completion: completion ? { ...completion } : null,
            xpEvents: this.data.xpEvents.filter((e) => e.date === date).map((e) => ({ ...e })),
            entry: entry ? { ...entry, bonuses: [...entry.bonuses] } : null,
        };
    }
    async restoreSnapshot(snapshot) {
        // Completion record
        this.data.completions = this.data.completions.filter((c) => c.id !== snapshot.completionKey);
        if (snapshot.completion)
            this.data.completions.push(snapshot.completion);
        // XP events for the day
        const removed = this.data.xpEvents.filter((e) => e.date === snapshot.date);
        this.data.xpEvents = this.data.xpEvents.filter((e) => e.date !== snapshot.date);
        for (const event of snapshot.xpEvents)
            this.data.xpEvents.push(event);
        // Daily entry
        this.data.dailyEntries = this.data.dailyEntries.filter((e) => e.date !== snapshot.date);
        if (snapshot.entry)
            this.data.dailyEntries.push(snapshot.entry);
        this.commit({ data: this.data });
        await Promise.all([
            snapshot.completion
                ? repo.saveCompletion(snapshot.completion)
                : repo.deleteCompletion(snapshot.completionKey),
            repo.deleteXpEvents(removed.map((e) => e.id)),
            repo.saveXpEvents(snapshot.xpEvents),
            snapshot.entry ? repo.saveDailyEntry(snapshot.entry) : Promise.resolve(),
        ]);
    }
    /**
     * Grants missing bonuses for a day and revokes bonuses the day no longer
     * deserves. Idempotent: calling it twice never double-pays.
     */
    async reconcileBonuses(date) {
        const engine = this.state.engine;
        const progress = engine.dayProgress(date);
        const entry = this.entryFor(date);
        if (!progress.perfect) {
            if (entry.bonuses.length === 0)
                return [];
            const stale = this.data.xpEvents.filter((e) => e.date === date &&
                (e.kind === 'perfect_day' ||
                    e.kind === 'perfect_week' ||
                    e.kind === 'perfect_month'));
            this.data.xpEvents = this.data.xpEvents.filter((e) => !stale.includes(e));
            entry.bonuses = [];
            entry.updatedAt = nowTimestamp();
            await Promise.all([
                repo.deleteXpEvents(stale.map((e) => e.id)),
                repo.saveDailyEntry(entry),
            ]);
            return [];
        }
        const pending = evaluateBonuses(engine.ctx, engine.dayProgress, date, entry.bonuses);
        if (pending.length === 0)
            return [];
        const events = pending.map((bonus) => ({
            id: createId('xp'),
            date,
            at: nowTimestamp(),
            amount: bonus.amount,
            kind: bonus.eventKind,
            refId: bonus.kind,
            label: bonus.label,
        }));
        for (const event of events)
            this.data.xpEvents.push(event);
        entry.bonuses = [...entry.bonuses, ...pending.map((b) => b.kind)];
        entry.updatedAt = nowTimestamp();
        await Promise.all([repo.saveXpEvents(events), repo.saveDailyEntry(entry)]);
        return pending.map((b) => b.kind);
    }
    /* -------------------------------------------------------------- */
    /* Habit logging                                                   */
    /* -------------------------------------------------------------- */
    /**
     * Sets the raw value of a habit for a day. This is the single entry point
     * used by the check button, the +/− stepper and the numeric input.
     */
    async setHabitValue(habitId, date, value) {
        const habit = this.data.habits.find((h) => h.id === habitId);
        if (!habit) {
            return {
                xpDelta: 0,
                bonuses: [],
                completed: false,
                perfectDay: false,
                undo: async () => { },
            };
        }
        const snapshot = this.snapshotDay(date, habitId);
        const xpBefore = this.state.engine.totalXp();
        const target = habit.type === 'boolean' ? 1 : Math.max(1, habit.target);
        const nextValue = clamp(Math.round(value * 100) / 100, 0, target * 10);
        const completed = nextValue >= target;
        const key = completionId(habitId, date);
        const existing = this.data.completions.find((c) => c.id === key);
        const wasCompleted = existing?.completed === true;
        if (nextValue <= 0) {
            this.data.completions = this.data.completions.filter((c) => c.id !== key);
        }
        else {
            const record = {
                id: key,
                habitId,
                date,
                value: nextValue,
                target,
                completed,
                note: existing?.note ?? '',
                updatedAt: nowTimestamp(),
            };
            if (existing)
                Object.assign(existing, record);
            else
                this.data.completions.push(record);
        }
        // XP for the habit itself: paid exactly once per completed day.
        let xpEventsToSave = [];
        let xpEventsToDelete = [];
        if (completed && !wasCompleted) {
            const event = {
                id: createId('xp'),
                date,
                at: nowTimestamp(),
                amount: habit.xp,
                kind: 'habit',
                refId: habitId,
                label: habit.name,
            };
            this.data.xpEvents.push(event);
            xpEventsToSave = [event];
        }
        else if (!completed && wasCompleted) {
            xpEventsToDelete = this.data.xpEvents.filter((e) => e.date === date && e.kind === 'habit' && e.refId === habitId);
            this.data.xpEvents = this.data.xpEvents.filter((e) => !xpEventsToDelete.includes(e));
        }
        this.commit({ data: this.data });
        const persist = [
            nextValue <= 0
                ? repo.deleteCompletion(key)
                : repo.saveCompletion(this.data.completions.find((c) => c.id === key)),
        ];
        if (xpEventsToSave.length > 0)
            persist.push(repo.saveXpEvents(xpEventsToSave));
        if (xpEventsToDelete.length > 0) {
            persist.push(repo.deleteXpEvents(xpEventsToDelete.map((e) => e.id)));
        }
        await Promise.all(persist);
        const bonuses = await this.reconcileBonuses(date);
        this.commit({ data: this.data });
        const progress = this.state.engine.dayProgress(date);
        return {
            xpDelta: this.state.engine.totalXp() - xpBefore,
            bonuses,
            completed,
            perfectDay: progress.perfect,
            undo: () => this.restoreSnapshot(snapshot),
        };
    }
    /** Boolean habits and "mark as done" on measurable habits. */
    async toggleHabit(habitId, date) {
        const habit = this.data.habits.find((h) => h.id === habitId);
        if (!habit)
            return this.setHabitValue(habitId, date, 0);
        const done = this.state.engine.isDone(habitId, date);
        const target = habit.type === 'boolean' ? 1 : Math.max(1, habit.target);
        return this.setHabitValue(habitId, date, done ? 0 : target);
    }
    /** Stepper for count / duration / number habits. */
    async stepHabit(habitId, date, delta) {
        const current = this.state.engine.valueFor(habitId, date);
        return this.setHabitValue(habitId, date, current + delta);
    }
    async setHabitDayNote(habitId, date, note) {
        const key = completionId(habitId, date);
        const existing = this.data.completions.find((c) => c.id === key);
        const habit = this.data.habits.find((h) => h.id === habitId);
        if (!habit)
            return;
        if (!existing) {
            if (note.trim() === '')
                return;
            const record = {
                id: key,
                habitId,
                date,
                value: 0,
                target: habit.type === 'boolean' ? 1 : Math.max(1, habit.target),
                completed: false,
                note,
                updatedAt: nowTimestamp(),
            };
            this.data.completions.push(record);
            this.commit({ data: this.data });
            await repo.saveCompletion(record);
            return;
        }
        existing.note = note;
        existing.updatedAt = nowTimestamp();
        this.commit({ data: this.data });
        await repo.saveCompletion(existing);
    }
    /* -------------------------------------------------------------- */
    /* Habit CRUD                                                      */
    /* -------------------------------------------------------------- */
    async createHabit(draft) {
        const now = nowTimestamp();
        const maxOrder = this.data.habits.reduce((max, h) => Math.max(max, h.order), -1);
        const habit = {
            id: createId('habit'),
            name: draft.name,
            icon: draft.icon,
            categoryId: draft.categoryId,
            type: draft.type,
            target: draft.type === 'boolean' ? 1 : Math.max(1, Math.round(draft.target)),
            unit: draft.unit,
            difficulty: draft.difficulty,
            xp: clamp(Math.round(draft.xp) || suggestedXp(draft.difficulty), 1, 500),
            frequency: draft.frequency,
            reminder: draft.reminder,
            startDate: draft.startDate,
            notes: draft.notes,
            archived: false,
            archivedAt: null,
            order: maxOrder + 1,
            createdAt: now,
            updatedAt: now,
        };
        this.data.habits.push(habit);
        this.commit({ data: this.data });
        await repo.saveHabit(habit);
        return habit;
    }
    async updateHabit(id, draft) {
        const habit = this.data.habits.find((h) => h.id === id);
        if (!habit)
            return;
        habit.name = draft.name;
        habit.icon = draft.icon;
        habit.categoryId = draft.categoryId;
        habit.type = draft.type;
        habit.target = draft.type === 'boolean' ? 1 : Math.max(1, Math.round(draft.target));
        habit.unit = draft.unit;
        habit.difficulty = draft.difficulty;
        habit.xp = clamp(Math.round(draft.xp) || suggestedXp(draft.difficulty), 1, 500);
        habit.frequency = draft.frequency;
        habit.reminder = draft.reminder;
        habit.startDate = draft.startDate;
        habit.notes = draft.notes;
        habit.updatedAt = nowTimestamp();
        this.commit({ data: this.data });
        await repo.saveHabit(habit);
    }
    async setHabitArchived(id, archived) {
        const habit = this.data.habits.find((h) => h.id === id);
        if (!habit)
            return;
        habit.archived = archived;
        habit.archivedAt = archived ? this.state.today : null;
        habit.updatedAt = nowTimestamp();
        this.commit({ data: this.data });
        await repo.saveHabit(habit);
    }
    /** Permanent removal: the habit, its history and its XP all go away. */
    async deleteHabit(id) {
        const completionsToDrop = this.data.completions.filter((c) => c.habitId === id);
        const xpToDrop = this.data.xpEvents.filter((e) => e.kind === 'habit' && e.refId === id);
        this.data.habits = this.data.habits.filter((h) => h.id !== id);
        this.data.completions = this.data.completions.filter((c) => c.habitId !== id);
        this.data.xpEvents = this.data.xpEvents.filter((e) => !xpToDrop.includes(e));
        for (const entry of this.data.dailyEntries) {
            if (entry.topPriorityHabitId === id)
                entry.topPriorityHabitId = null;
        }
        for (const goal of this.data.goals) {
            goal.habitIds = goal.habitIds.filter((habitId) => habitId !== id);
        }
        this.commit({ data: this.data });
        await Promise.all([
            repo.deleteHabit(id),
            repo.deleteCompletions(completionsToDrop.map((c) => c.id)),
            repo.deleteXpEvents(xpToDrop.map((e) => e.id)),
            repo.saveHabits(this.data.habits),
        ]);
    }
    /* -------------------------------------------------------------- */
    /* Journal / review                                                */
    /* -------------------------------------------------------------- */
    async setMood(date, mood) {
        const entry = this.entryFor(date);
        entry.mood = mood;
        entry.updatedAt = nowTimestamp();
        this.commit({ data: this.data });
        await repo.saveDailyEntry(entry);
    }
    async setJournal(date, text) {
        const entry = this.entryFor(date);
        entry.journal = text;
        entry.updatedAt = nowTimestamp();
        this.commit({ data: this.data });
        await repo.saveDailyEntry(entry);
    }
    async setLearned(date, text) {
        const entry = this.entryFor(date);
        entry.learned = text;
        entry.updatedAt = nowTimestamp();
        this.commit({ data: this.data });
        await repo.saveDailyEntry(entry);
    }
    async setTopPriority(date, habitId) {
        const entry = this.entryFor(date);
        entry.topPriorityHabitId = habitId;
        entry.updatedAt = nowTimestamp();
        this.commit({ data: this.data });
        await repo.saveDailyEntry(entry);
    }
    /* -------------------------------------------------------------- */
    /* Goals                                                           */
    /* -------------------------------------------------------------- */
    async createGoal(draft) {
        const maxOrder = this.data.goals.reduce((max, g) => Math.max(max, g.order), -1);
        const goal = {
            id: createId('goal'),
            title: draft.title,
            description: draft.description,
            categoryId: draft.categoryId,
            deadline: draft.deadline,
            status: 'active',
            progressMode: draft.progressMode,
            manualProgress: clamp(Math.round(draft.manualProgress), 0, 100),
            habitIds: draft.habitIds,
            order: maxOrder + 1,
            createdAt: nowTimestamp(),
            completedAt: null,
        };
        this.data.goals.push(goal);
        this.commit({ data: this.data });
        await repo.saveGoal(goal);
        return goal;
    }
    async updateGoal(id, draft) {
        const goal = this.data.goals.find((g) => g.id === id);
        if (!goal)
            return;
        goal.title = draft.title;
        goal.description = draft.description;
        goal.categoryId = draft.categoryId;
        goal.deadline = draft.deadline;
        goal.progressMode = draft.progressMode;
        goal.manualProgress = clamp(Math.round(draft.manualProgress), 0, 100);
        goal.habitIds = draft.habitIds;
        this.commit({ data: this.data });
        await repo.saveGoal(goal);
    }
    async setGoalStatus(id, status) {
        const goal = this.data.goals.find((g) => g.id === id);
        if (!goal)
            return;
        goal.status = status;
        goal.completedAt = status === 'completed' ? nowTimestamp() : null;
        if (status === 'completed' && goal.progressMode === 'manual') {
            goal.manualProgress = 100;
        }
        this.commit({ data: this.data });
        await repo.saveGoal(goal);
    }
    async setGoalProgress(id, progress) {
        const goal = this.data.goals.find((g) => g.id === id);
        if (!goal)
            return;
        goal.progressMode = 'manual';
        goal.manualProgress = clamp(Math.round(progress), 0, 100);
        if (goal.manualProgress >= 100 && goal.status === 'active') {
            goal.status = 'completed';
            goal.completedAt = nowTimestamp();
        }
        this.commit({ data: this.data });
        await repo.saveGoal(goal);
    }
    async deleteGoal(id) {
        this.data.goals = this.data.goals.filter((g) => g.id !== id);
        this.commit({ data: this.data });
        await repo.deleteGoal(id);
    }
    /* -------------------------------------------------------------- */
    /* Categories                                                      */
    /* -------------------------------------------------------------- */
    async createCategory(name, icon, color) {
        const maxOrder = this.data.categories.reduce((m, c) => Math.max(m, c.order), -1);
        const category = {
            id: createId('cat'),
            name,
            icon,
            color,
            weight: 1,
            order: maxOrder + 1,
            builtin: false,
        };
        this.data.categories.push(category);
        this.commit({ data: this.data });
        await repo.saveCategory(category);
        return category;
    }
    async updateCategory(id, patch) {
        const category = this.data.categories.find((c) => c.id === id);
        if (!category)
            return;
        Object.assign(category, patch);
        category.weight = clamp(category.weight, 0.25, 3);
        this.commit({ data: this.data });
        await repo.saveCategory(category);
    }
    /** Refused while habits still reference the category. */
    async deleteCategory(id) {
        const inUse = this.data.habits.some((h) => h.categoryId === id);
        if (inUse)
            return false;
        this.data.categories = this.data.categories.filter((c) => c.id !== id);
        this.commit({ data: this.data });
        await repo.deleteCategory(id);
        return true;
    }
    /* -------------------------------------------------------------- */
    /* Profile & settings                                              */
    /* -------------------------------------------------------------- */
    async updateProfile(patch) {
        Object.assign(this.data.profile, patch, { updatedAt: nowTimestamp() });
        this.commit({ data: this.data });
        await repo.saveProfile(this.data.profile);
    }
    async updateSettings(patch) {
        Object.assign(this.data.settings, patch, { updatedAt: nowTimestamp() });
        this.data.settings.successThreshold = clamp(this.data.settings.successThreshold, 0.5, 1);
        this.commit({ data: this.data });
        await repo.saveSettings(this.data.settings);
    }
    /* -------------------------------------------------------------- */
    /* Backup                                                          */
    /* -------------------------------------------------------------- */
    exportJson() {
        return serializeBackup(this.data);
    }
    async importJson(raw) {
        const parsed = parseBackup(raw);
        if (!parsed.ok)
            return { ok: false, errors: parsed.errors };
        await repo.replaceAllData(parsed.data);
        this.commit({ data: parsed.data, seeded: false });
        return { ok: true, summary: parsed.summary, warnings: parsed.warnings };
    }
    async resetApplication() {
        await repo.wipeEverything();
        const result = await repo.loadAppData();
        this.commit({ data: result.data, seeded: result.seeded });
    }
}
export const store = new Store();
//# sourceMappingURL=store.js.map