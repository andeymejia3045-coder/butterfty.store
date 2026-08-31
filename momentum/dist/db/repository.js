/**
 * Typed persistence layer. The store talks to this module; this module is the
 * only thing that knows about object stores and keys.
 *
 * Every write is a single small transaction, which is what makes the app
 * autosave: there is no global "Save" button anywhere.
 */
import { defaultCategories, defaultHabits, defaultProfile, defaultSettings, } from '../data/defaults.js';
import * as idb from './idb.js';
import { META_KEYS, STORES } from './schema.js';
export async function loadAppData() {
    const [categories, habits, completions, dailyEntries, goals, xpEvents] = await Promise.all([
        idb.getAll(STORES.categories),
        idb.getAll(STORES.habits),
        idb.getAll(STORES.completions),
        idb.getAll(STORES.dailyEntries),
        idb.getAll(STORES.goals),
        idb.getAll(STORES.xpEvents),
    ]);
    const storedProfile = await idb.get(STORES.meta, META_KEYS.profile);
    const storedSettings = await idb.get(STORES.meta, META_KEYS.settings);
    const isEmpty = categories.length === 0 &&
        habits.length === 0 &&
        completions.length === 0 &&
        storedProfile === null;
    if (isEmpty) {
        const seededCategories = defaultCategories();
        const seededHabits = defaultHabits();
        const profile = defaultProfile();
        const settings = defaultSettings();
        await idb.putMany(STORES.categories, seededCategories);
        await idb.putMany(STORES.habits, seededHabits);
        await idb.put(STORES.meta, profile);
        await idb.put(STORES.meta, settings);
        return {
            seeded: true,
            data: {
                categories: seededCategories,
                habits: seededHabits,
                completions: [],
                dailyEntries: [],
                goals: [],
                xpEvents: [],
                profile,
                settings,
            },
        };
    }
    // Repair partial states (e.g. a failed import) without destroying data.
    let profile = storedProfile;
    if (!profile) {
        profile = defaultProfile();
        profile.onboarded = habits.length > 0;
        await idb.put(STORES.meta, profile);
    }
    let settings = storedSettings;
    if (!settings) {
        settings = defaultSettings();
        await idb.put(STORES.meta, settings);
    }
    let categoryList = categories;
    if (categoryList.length === 0) {
        categoryList = defaultCategories();
        await idb.putMany(STORES.categories, categoryList);
    }
    return {
        seeded: false,
        data: {
            categories: categoryList,
            habits,
            completions,
            dailyEntries,
            goals,
            xpEvents,
            profile,
            settings,
        },
    };
}
/* ------------------------------------------------------------------ */
/* Writes                                                             */
/* ------------------------------------------------------------------ */
export const saveCategory = (category) => idb.put(STORES.categories, category);
export const saveCategories = (categories) => idb.putMany(STORES.categories, categories);
export const deleteCategory = (id) => idb.remove(STORES.categories, id);
export const saveHabit = (habit) => idb.put(STORES.habits, habit);
export const saveHabits = (habits) => idb.putMany(STORES.habits, habits);
export const deleteHabit = (id) => idb.remove(STORES.habits, id);
export const saveCompletion = (record) => idb.put(STORES.completions, record);
export const deleteCompletion = (id) => idb.remove(STORES.completions, id);
export const deleteCompletions = (ids) => idb.removeMany(STORES.completions, ids);
export const saveDailyEntry = (entry) => idb.put(STORES.dailyEntries, entry);
export const saveGoal = (goal) => idb.put(STORES.goals, goal);
export const deleteGoal = (id) => idb.remove(STORES.goals, id);
export const saveXpEvents = (events) => idb.putMany(STORES.xpEvents, events);
export const deleteXpEvents = (ids) => idb.removeMany(STORES.xpEvents, ids);
export const saveProfile = (profile) => idb.put(STORES.meta, profile);
export const saveSettings = (settings) => idb.put(STORES.meta, settings);
/** Wipes every store and writes the given snapshot (used by Import). */
export async function replaceAllData(data) {
    await idb.clearAll();
    await idb.putMany(STORES.categories, data.categories);
    await idb.putMany(STORES.habits, data.habits);
    await idb.putMany(STORES.completions, data.completions);
    await idb.putMany(STORES.dailyEntries, data.dailyEntries);
    await idb.putMany(STORES.goals, data.goals);
    await idb.putMany(STORES.xpEvents, data.xpEvents);
    await idb.put(STORES.meta, data.profile);
    await idb.put(STORES.meta, data.settings);
}
/** Full factory reset. The next load reseeds first-run content. */
export async function wipeEverything() {
    await idb.clearAll();
}
export const storageStatus = idb.storageStatus;
//# sourceMappingURL=repository.js.map