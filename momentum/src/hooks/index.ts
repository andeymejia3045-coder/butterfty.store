/**
 * Read/write facades over the store.
 *
 * The UI never reaches into `store.getState().data` directly; it goes through
 * these small hooks, which keeps pages readable and makes the data flow
 * obvious: hook → store → repository → IndexedDB.
 */

import type {
  AppSettings,
  Category,
  DailyEntry,
  DayProgress,
  Goal,
  GoalStatus,
  Habit,
  Insight,
  LevelInfo,
  LocalDate,
  MomentumResult,
  Mood,
  PersonalRecords,
  RankInfo,
  UserProfile,
} from '../types/index.js';
import type { ProgressEngine } from '../lib/engine.js';
import { generateInsights } from '../lib/insights.js';
import type { CompletionResult, GoalDraft, HabitDraft } from '../state/store.js';
import { store } from '../state/store.js';
import { normalizeForSearch } from '../utils/format.js';

/* ------------------------------------------------------------------ */
/* Settings                                                           */
/* ------------------------------------------------------------------ */

export interface SettingsApi {
  settings: AppSettings;
  update: (patch: Partial<Omit<AppSettings, 'id'>>) => Promise<void>;
}

export function useSettings(): SettingsApi {
  return {
    settings: store.getState().data.settings,
    update: (patch) => store.updateSettings(patch),
  };
}

/* ------------------------------------------------------------------ */
/* Profile                                                            */
/* ------------------------------------------------------------------ */

export interface ProfileApi {
  profile: UserProfile;
  update: (patch: Partial<Omit<UserProfile, 'id'>>) => Promise<void>;
}

export function useProfile(): ProfileApi {
  return {
    profile: store.getState().data.profile,
    update: (patch) => store.updateProfile(patch),
  };
}

/* ------------------------------------------------------------------ */
/* Categories                                                         */
/* ------------------------------------------------------------------ */

export interface CategoriesApi {
  all: Category[];
  byId: (id: string) => Category | undefined;
  create: (name: string, icon: string, color: string) => Promise<Category>;
  update: (id: string, patch: Partial<Omit<Category, 'id'>>) => Promise<void>;
  remove: (id: string) => Promise<boolean>;
  usageCount: (id: string) => number;
}

export function useCategories(): CategoriesApi {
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

/* ------------------------------------------------------------------ */
/* Habits                                                            */
/* ------------------------------------------------------------------ */

export interface HabitFilter {
  query?: string;
  status?: 'active' | 'archived' | 'all';
  categoryId?: string | null;
  difficulty?: Habit['difficulty'] | null;
}

export interface HabitsApi {
  all: Habit[];
  active: Habit[];
  archived: Habit[];
  byId: (id: string) => Habit | undefined;
  forDate: (date: LocalDate) => Habit[];
  search: (filter: HabitFilter) => Habit[];
  create: (draft: HabitDraft) => Promise<Habit>;
  update: (id: string, draft: HabitDraft) => Promise<void>;
  archive: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  toggle: (id: string, date: LocalDate) => Promise<CompletionResult>;
  step: (id: string, date: LocalDate, delta: number) => Promise<CompletionResult>;
  setValue: (id: string, date: LocalDate, value: number) => Promise<CompletionResult>;
  setDayNote: (id: string, date: LocalDate, note: string) => Promise<void>;
}

export function useHabits(): HabitsApi {
  const { data, engine } = store.getState();
  const ordered = [...data.habits].sort(
    (a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt),
  );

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

function filterHabits(habits: Habit[], filter: HabitFilter): Habit[] {
  const status = filter.status ?? 'active';
  const query = normalizeForSearch(filter.query ?? '');

  return habits.filter((habit) => {
    if (status === 'active' && habit.archived) return false;
    if (status === 'archived' && !habit.archived) return false;
    if (filter.categoryId && habit.categoryId !== filter.categoryId) return false;
    if (filter.difficulty && habit.difficulty !== filter.difficulty) return false;
    if (query.length > 0) {
      const haystack = normalizeForSearch(`${habit.name} ${habit.notes}`);
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* Progress                                                          */
/* ------------------------------------------------------------------ */

export interface ProgressApi {
  engine: ProgressEngine;
  today: LocalDate;
  dayProgress: (date: LocalDate) => DayProgress;
  lifeScore: number;
  streak: { current: number; best: number; brokenRecently: boolean };
  level: LevelInfo;
  rank: RankInfo;
  disciplineScore: number;
  momentum: MomentumResult;
  insights: Insight[];
  records: PersonalRecords;
}

export function useProgress(): ProgressApi {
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

/* ------------------------------------------------------------------ */
/* Journal                                                           */
/* ------------------------------------------------------------------ */

export interface JournalApi {
  entry: (date: LocalDate) => DailyEntry | undefined;
  setMood: (date: LocalDate, mood: Mood | null) => Promise<void>;
  setJournal: (date: LocalDate, text: string) => Promise<void>;
  setLearned: (date: LocalDate, text: string) => Promise<void>;
  setTopPriority: (date: LocalDate, habitId: string | null) => Promise<void>;
  recent: (limit: number) => DailyEntry[];
}

export function useJournal(): JournalApi {
  const { data, engine } = store.getState();
  return {
    entry: (date) => engine.entry(date),
    setMood: (date, mood) => store.setMood(date, mood),
    setJournal: (date, text) => store.setJournal(date, text),
    setLearned: (date, text) => store.setLearned(date, text),
    setTopPriority: (date, habitId) => store.setTopPriority(date, habitId),
    recent: (limit) =>
      [...data.dailyEntries]
        .filter(
          (e) => e.journal.trim() !== '' || e.mood !== null || e.learned.trim() !== '',
        )
        .sort((a, b) => (a.date < b.date ? 1 : -1))
        .slice(0, limit),
  };
}

/* ------------------------------------------------------------------ */
/* Goals                                                             */
/* ------------------------------------------------------------------ */

export interface GoalsApi {
  all: Goal[];
  byStatus: (status: GoalStatus) => Goal[];
  progressOf: (goal: Goal) => number;
  create: (draft: GoalDraft) => Promise<Goal>;
  update: (id: string, draft: GoalDraft) => Promise<void>;
  setStatus: (id: string, status: GoalStatus) => Promise<void>;
  setProgress: (id: string, progress: number) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

export function useGoals(): GoalsApi {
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
