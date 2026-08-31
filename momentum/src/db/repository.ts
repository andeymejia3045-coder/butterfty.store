/**
 * Typed persistence layer. The store talks to this module; this module is the
 * only thing that knows about object stores and keys.
 *
 * Every write is a single small transaction, which is what makes the app
 * autosave: there is no global "Save" button anywhere.
 */

import type {
  AppData,
  AppSettings,
  Category,
  DailyEntry,
  Goal,
  Habit,
  HabitCompletion,
  UserProfile,
  XpEvent,
} from '../types/index.js';
import {
  defaultCategories,
  defaultHabits,
  defaultProfile,
  defaultSettings,
} from '../data/defaults.js';
import * as idb from './idb.js';
import { META_KEYS, STORES } from './schema.js';

export interface LoadResult {
  data: AppData;
  /** True when the database was empty and first-run content was created. */
  seeded: boolean;
}

export async function loadAppData(): Promise<LoadResult> {
  const [categories, habits, completions, dailyEntries, goals, xpEvents] =
    await Promise.all([
      idb.getAll<Category>(STORES.categories),
      idb.getAll<Habit>(STORES.habits),
      idb.getAll<HabitCompletion>(STORES.completions),
      idb.getAll<DailyEntry>(STORES.dailyEntries),
      idb.getAll<Goal>(STORES.goals),
      idb.getAll<XpEvent>(STORES.xpEvents),
    ]);

  const storedProfile = await idb.get<UserProfile>(STORES.meta, META_KEYS.profile);
  const storedSettings = await idb.get<AppSettings>(STORES.meta, META_KEYS.settings);

  const isEmpty =
    categories.length === 0 &&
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

export const saveCategory = (category: Category): Promise<void> =>
  idb.put(STORES.categories, category);

export const saveCategories = (categories: Category[]): Promise<void> =>
  idb.putMany(STORES.categories, categories);

export const deleteCategory = (id: string): Promise<void> =>
  idb.remove(STORES.categories, id);

export const saveHabit = (habit: Habit): Promise<void> => idb.put(STORES.habits, habit);

export const saveHabits = (habits: Habit[]): Promise<void> =>
  idb.putMany(STORES.habits, habits);

export const deleteHabit = (id: string): Promise<void> => idb.remove(STORES.habits, id);

export const saveCompletion = (record: HabitCompletion): Promise<void> =>
  idb.put(STORES.completions, record);

export const deleteCompletion = (id: string): Promise<void> =>
  idb.remove(STORES.completions, id);

export const deleteCompletions = (ids: string[]): Promise<void> =>
  idb.removeMany(STORES.completions, ids);

export const saveDailyEntry = (entry: DailyEntry): Promise<void> =>
  idb.put(STORES.dailyEntries, entry);

export const saveGoal = (goal: Goal): Promise<void> => idb.put(STORES.goals, goal);

export const deleteGoal = (id: string): Promise<void> => idb.remove(STORES.goals, id);

export const saveXpEvents = (events: XpEvent[]): Promise<void> =>
  idb.putMany(STORES.xpEvents, events);

export const deleteXpEvents = (ids: string[]): Promise<void> =>
  idb.removeMany(STORES.xpEvents, ids);

export const saveProfile = (profile: UserProfile): Promise<void> =>
  idb.put(STORES.meta, profile);

export const saveSettings = (settings: AppSettings): Promise<void> =>
  idb.put(STORES.meta, settings);

/** Wipes every store and writes the given snapshot (used by Import). */
export async function replaceAllData(data: AppData): Promise<void> {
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
export async function wipeEverything(): Promise<void> {
  await idb.clearAll();
}

export const storageStatus = idb.storageStatus;
