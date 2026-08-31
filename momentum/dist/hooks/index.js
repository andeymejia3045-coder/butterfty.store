/**
 * Read/write facades over the store.
 *
 * The UI never reaches into `store.getState().data` directly; it goes through
 * these small hooks, which keeps pages readable and makes the data flow
 * obvious: hook → store → repository → IndexedDB.
 */
import { generateInsights } from '../lib/insights.js';
import { store } from '../state/store.js';
import { normalizeForSearch } from '../utils/format.js';
export function useSettings() {
    return {
        settings: store.getState().data.settings,
        update: (patch) => store.updateSettings(patch),
    };
}
export function useProfile() {
    return {
        profile: store.getState().data.profile,
        update: (patch) => store.updateProfile(patch),
    };
}
export function useCategories() {
    const { data } = store.getState();
    const sorted = [...data.categories].sort((a, b) => a.order - b.order);
    return {
        all: sorted,
        byId: (id) => data.categories.find((c) => c.id === id),
        create: (name, icon, color) => store.createCategory(name, icon, color),
        update: (id, patch) => store.updateCategory(id, patch),
        remove: (id) => store.deleteCategory(id),
        usageCount: (id) => data.habits.filter((h) => h.categoryId === id).length,
    };
}
export function useHabits() {
    const { data, engine } = store.getState();
    const ordered = [...data.habits].sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
    return {
        all: ordered,
        active: ordered.filter((h) => !h.archived),
        archived: ordered.filter((h) => h.archived),
        byId: (id) => data.habits.find((h) => h.id === id),
        forDate: (date) => engine.habitsFor(date),
        search: (filter) => filterHabits(ordered, filter),
        create: (draft) => store.createHabit(draft),
        update: (id, draft) => store.updateHabit(id, draft),
        archive: (id) => store.setHabitArchived(id, true),
        restore: (id) => store.setHabitArchived(id, false),
        remove: (id) => store.deleteHabit(id),
        toggle: (id, date) => store.toggleHabit(id, date),
        step: (id, date, delta) => store.stepHabit(id, date, delta),
        setValue: (id, date, value) => store.setHabitValue(id, date, value),
        setDayNote: (id, date, note) => store.setHabitDayNote(id, date, note),
    };
}
function filterHabits(habits, filter) {
    const status = filter.status ?? 'active';
    const query = normalizeForSearch(filter.query ?? '');
    return habits.filter((habit) => {
        if (status === 'active' && habit.archived)
            return false;
        if (status === 'archived' && !habit.archived)
            return false;
        if (filter.categoryId && habit.categoryId !== filter.categoryId)
            return false;
        if (filter.difficulty && habit.difficulty !== filter.difficulty)
            return false;
        if (query.length > 0) {
            const haystack = normalizeForSearch(`${habit.name} ${habit.notes}`);
            if (!haystack.includes(query))
                return false;
        }
        return true;
    });
}
export function useProgress() {
    const { engine, today } = store.getState();
    return {
        engine,
        today,
        dayProgress: engine.dayProgress,
        lifeScore: engine.lifeScore(today),
        streak: engine.dailyStreak(),
        level: engine.level(),
        rank: engine.rank(),
        disciplineScore: engine.disciplineScore(),
        momentum: engine.momentum(),
        insights: generateInsights(engine),
        records: engine.records(),
    };
}
export function useJournal() {
    const { data, engine } = store.getState();
    return {
        entry: (date) => engine.entry(date),
        setMood: (date, mood) => store.setMood(date, mood),
        setJournal: (date, text) => store.setJournal(date, text),
        setLearned: (date, text) => store.setLearned(date, text),
        setTopPriority: (date, habitId) => store.setTopPriority(date, habitId),
        recent: (limit) => [...data.dailyEntries]
            .filter((e) => e.journal.trim() !== '' || e.mood !== null || e.learned.trim() !== '')
            .sort((a, b) => (a.date < b.date ? 1 : -1))
            .slice(0, limit),
    };
}
export function useGoals() {
    const { data, engine } = store.getState();
    const ordered = [...data.goals].sort((a, b) => a.order - b.order);
    return {
        all: ordered,
        byStatus: (status) => ordered.filter((g) => g.status === status),
        progressOf: (goal) => engine.goalProgress(goal),
        create: (draft) => store.createGoal(draft),
        update: (id, draft) => store.updateGoal(id, draft),
        setStatus: (id, status) => store.setGoalStatus(id, status),
        setProgress: (id, progress) => store.setGoalProgress(id, progress),
        remove: (id) => store.deleteGoal(id),
    };
}
//# sourceMappingURL=index.js.map