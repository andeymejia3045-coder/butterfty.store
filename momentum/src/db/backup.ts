/**
 * Export / import. The backup file is the user's real safety net, so the
 * importer validates aggressively and refuses anything it does not fully
 * understand instead of half-restoring a broken state.
 */

import type {
  AppData,
  AppSettings,
  BackupFile,
  Category,
  DailyEntry,
  Difficulty,
  Goal,
  Habit,
  HabitCompletion,
  HabitType,
  Mood,
  UserProfile,
  XpEvent,
} from '../types/index.js';
import {
  DIFFICULTIES,
  GOAL_PROGRESS_MODES,
  GOAL_STATUSES,
  HABIT_TYPES,
  MOTION_MODES,
  THEMES,
  XP_EVENT_KINDS,
} from '../types/index.js';
import { isValidKey, nowTimestamp, todayKey } from '../utils/date.js';
import { clamp } from '../utils/format.js';
import { completionId, createId } from '../utils/id.js';
import { defaultCategories, defaultSettings } from '../data/defaults.js';

export const BACKUP_VERSION = 1;

export function createBackup(data: AppData): BackupFile {
  return {
    format: 'momentum-backup',
    version: BACKUP_VERSION,
    exportedAt: nowTimestamp(),
    data,
  };
}

export function serializeBackup(data: AppData): string {
  return JSON.stringify(createBackup(data), null, 2);
}

/** File name like "momentum-backup-2026-08-31.json". */
export function backupFileName(): string {
  return `momentum-backup-${todayKey()}.json`;
}

export interface ImportSummary {
  habits: number;
  completions: number;
  journalEntries: number;
  goals: number;
  xpEvents: number;
  categories: number;
}

export type ParseResult =
  | { ok: true; data: AppData; summary: ImportSummary; warnings: string[] }
  | { ok: false; errors: string[] };

/* ------------------------------------------------------------------ */
/* Primitive guards                                                   */
/* ------------------------------------------------------------------ */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const str = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;

const num = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const bool = (value: unknown, fallback = false): boolean =>
  typeof value === 'boolean' ? value : fallback;

const oneOf = <T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

const dateKey = (value: unknown, fallback: string): string =>
  typeof value === 'string' && isValidKey(value) ? value : fallback;

const timestamp = (value: unknown): string =>
  typeof value === 'string' && value.length >= 10 ? value : nowTimestamp();

const timeOrNull = (value: unknown): string | null =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;

/* ------------------------------------------------------------------ */
/* Parser                                                            */
/* ------------------------------------------------------------------ */

export function parseBackup(raw: string): ParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, errors: ['The file is not valid JSON.'] };
  }

  if (!isRecord(parsed)) {
    return { ok: false, errors: ['The file does not contain a backup object.'] };
  }
  if (parsed['format'] !== 'momentum-backup') {
    return {
      ok: false,
      errors: [
        'This is not a Momentum backup file (missing "momentum-backup" format tag).',
      ],
    };
  }
  const version = num(parsed['version'], 0);
  if (version < 1 || version > BACKUP_VERSION) {
    return {
      ok: false,
      errors: [`Unsupported backup version: ${String(parsed['version'])}.`],
    };
  }
  const payload = parsed['data'];
  if (!isRecord(payload)) {
    return { ok: false, errors: ['The backup has no "data" section.'] };
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  const requireArray = (key: string): unknown[] => {
    const value = payload[key];
    if (!Array.isArray(value)) {
      errors.push(`"${key}" is missing or is not a list.`);
      return [];
    }
    return value;
  };

  const rawCategories = requireArray('categories');
  const rawHabits = requireArray('habits');
  const rawCompletions = requireArray('completions');
  const rawEntries = requireArray('dailyEntries');
  const rawGoals = requireArray('goals');
  const rawXp = requireArray('xpEvents');

  if (!isRecord(payload['profile'])) errors.push('"profile" is missing.');
  if (!isRecord(payload['settings'])) errors.push('"settings" is missing.');

  if (errors.length > 0) return { ok: false, errors };

  const today = todayKey();

  /* Categories */
  let categories: Category[] = [];
  for (const item of rawCategories) {
    if (!isRecord(item)) continue;
    const id = str(item['id']);
    const name = str(item['name']).trim();
    if (!id || !name) continue;
    categories.push({
      id,
      name,
      icon: str(item['icon'], '•'),
      color: /^#[0-9a-fA-F]{6}$/.test(str(item['color']))
        ? str(item['color'])
        : '#8B92A5',
      weight: clamp(num(item['weight'], 1), 0.25, 3),
      order: num(item['order'], categories.length),
      builtin: bool(item['builtin'], false),
    });
  }
  if (categories.length === 0) {
    categories = defaultCategories();
    warnings.push('No usable categories were found — the built-in set was restored.');
  }
  const categoryIds = new Set(categories.map((c) => c.id));
  const fallbackCategoryId = categories[0]?.id ?? 'cat_discipline';

  /* Habits */
  const habits: Habit[] = [];
  for (const item of rawHabits) {
    if (!isRecord(item)) continue;
    const id = str(item['id']);
    const name = str(item['name']).trim();
    if (!id || !name) continue;

    const type = oneOf<HabitType>(item['type'], HABIT_TYPES, 'boolean');
    const difficulty = oneOf<Difficulty>(item['difficulty'], DIFFICULTIES, 'normal');
    const freq = isRecord(item['frequency']) ? item['frequency'] : {};
    const kind = oneOf(freq['kind'], ['daily', 'days', 'weekly'] as const, 'daily');
    const days = Array.isArray(freq['days'])
      ? freq['days']
          .map((d) => num(d, -1))
          .filter((d) => d >= 0 && d <= 6)
          .map((d) => Math.floor(d))
      : [];

    let categoryId = str(item['categoryId']);
    if (!categoryIds.has(categoryId)) {
      categoryId = fallbackCategoryId;
      warnings.push(`Habit "${name}" pointed at a missing category and was reassigned.`);
    }

    const archived = bool(item['archived'], false);
    const archivedAtRaw = item['archivedAt'];
    const archivedAt =
      typeof archivedAtRaw === 'string' && isValidKey(archivedAtRaw)
        ? archivedAtRaw
        : archived
          ? today
          : null;

    habits.push({
      id,
      name,
      icon: str(item['icon'], '✓'),
      categoryId,
      type,
      target: type === 'boolean' ? 1 : Math.max(1, Math.round(num(item['target'], 1))),
      unit: str(item['unit'], ''),
      difficulty,
      xp: clamp(Math.round(num(item['xp'], 20)), 1, 500),
      frequency: {
        kind,
        days: kind === 'days' && days.length === 0 ? [1, 2, 3, 4, 5] : days,
        timesPerWeek: clamp(Math.round(num(freq['timesPerWeek'], 3)), 1, 7),
      },
      reminder: timeOrNull(item['reminder']),
      startDate: dateKey(item['startDate'], today),
      notes: str(item['notes'], ''),
      archived,
      archivedAt,
      order: num(item['order'], habits.length),
      createdAt: timestamp(item['createdAt']),
      updatedAt: timestamp(item['updatedAt']),
    });
  }
  const habitIds = new Set(habits.map((h) => h.id));

  /* Completions */
  const completions: HabitCompletion[] = [];
  const seenCompletions = new Set<string>();
  let droppedCompletions = 0;
  for (const item of rawCompletions) {
    if (!isRecord(item)) continue;
    const habitId = str(item['habitId']);
    const date = str(item['date']);
    if (!habitIds.has(habitId) || !isValidKey(date)) {
      droppedCompletions += 1;
      continue;
    }
    const key = completionId(habitId, date);
    if (seenCompletions.has(key)) continue;
    seenCompletions.add(key);

    const target = Math.max(1, Math.round(num(item['target'], 1)));
    const value = Math.max(0, num(item['value'], 0));
    completions.push({
      id: key,
      habitId,
      date,
      value,
      target,
      completed: bool(item['completed'], value >= target),
      note: str(item['note'], ''),
      updatedAt: timestamp(item['updatedAt']),
    });
  }
  if (droppedCompletions > 0) {
    warnings.push(
      `${droppedCompletions} completion ${
        droppedCompletions === 1 ? 'record' : 'records'
      } referenced unknown habits and were skipped.`,
    );
  }

  /* Daily entries */
  const dailyEntries: DailyEntry[] = [];
  const seenDates = new Set<string>();
  for (const item of rawEntries) {
    if (!isRecord(item)) continue;
    const date = str(item['date']);
    if (!isValidKey(date) || seenDates.has(date)) continue;
    seenDates.add(date);

    const moodRaw = Math.round(num(item['mood'], 0));
    const mood: Mood | null = moodRaw >= 1 && moodRaw <= 5 ? (moodRaw as Mood) : null;

    const topPriority = str(item['topPriorityHabitId']);
    const bonuses = Array.isArray(item['bonuses'])
      ? item['bonuses'].filter(
          (b): b is DailyEntry['bonuses'][number] =>
            b === 'perfect_day' || b === 'perfect_week' || b === 'perfect_month',
        )
      : [];

    dailyEntries.push({
      date,
      mood,
      journal: str(item['journal'], ''),
      learned: str(item['learned'], ''),
      topPriorityHabitId: habitIds.has(topPriority) ? topPriority : null,
      bonuses,
      updatedAt: timestamp(item['updatedAt']),
    });
  }

  /* Goals */
  const goals: Goal[] = [];
  for (const item of rawGoals) {
    if (!isRecord(item)) continue;
    const id = str(item['id']);
    const title = str(item['title']).trim();
    if (!id || !title) continue;
    const deadlineRaw = str(item['deadline']);
    let categoryId = str(item['categoryId']);
    if (!categoryIds.has(categoryId)) categoryId = fallbackCategoryId;

    goals.push({
      id,
      title,
      description: str(item['description'], ''),
      categoryId,
      deadline: isValidKey(deadlineRaw) ? deadlineRaw : null,
      status: oneOf(item['status'], GOAL_STATUSES, 'active'),
      progressMode: oneOf(item['progressMode'], GOAL_PROGRESS_MODES, 'manual'),
      manualProgress: clamp(Math.round(num(item['manualProgress'], 0)), 0, 100),
      habitIds: Array.isArray(item['habitIds'])
        ? item['habitIds'].map((h) => str(h)).filter((h) => habitIds.has(h))
        : [],
      order: num(item['order'], goals.length),
      createdAt: timestamp(item['createdAt']),
      completedAt: typeof item['completedAt'] === 'string' ? item['completedAt'] : null,
    });
  }

  /* XP ledger */
  const xpEvents: XpEvent[] = [];
  const seenXp = new Set<string>();
  for (const item of rawXp) {
    if (!isRecord(item)) continue;
    const date = str(item['date']);
    if (!isValidKey(date)) continue;
    const id = str(item['id']) || createId('xp');
    if (seenXp.has(id)) continue;
    seenXp.add(id);
    xpEvents.push({
      id,
      date,
      at: timestamp(item['at']),
      amount: Math.round(num(item['amount'], 0)),
      kind: oneOf(item['kind'], XP_EVENT_KINDS, 'habit'),
      refId: str(item['refId'], ''),
      label: str(item['label'], 'XP'),
    });
  }

  /* Profile */
  const rawProfile = payload['profile'] as Record<string, unknown>;
  const profile: UserProfile = {
    id: 'profile',
    name: str(rawProfile['name'], ''),
    identity: str(rawProfile['identity'], ''),
    focusAreas: Array.isArray(rawProfile['focusAreas'])
      ? rawProfile['focusAreas'].map((f) => str(f)).filter((f) => categoryIds.has(f))
      : [],
    onboarded: bool(rawProfile['onboarded'], true),
    createdAt: timestamp(rawProfile['createdAt']),
    updatedAt: nowTimestamp(),
  };

  /* Settings */
  const rawSettings = payload['settings'] as Record<string, unknown>;
  const base = defaultSettings();
  const settings: AppSettings = {
    id: 'settings',
    theme: oneOf(rawSettings['theme'], THEMES, base.theme),
    weekStart: num(rawSettings['weekStart'], base.weekStart) === 0 ? 0 : 1,
    successThreshold: clamp(
      num(rawSettings['successThreshold'], base.successThreshold),
      0.5,
      1,
    ),
    defaultReminder: timeOrNull(rawSettings['defaultReminder']),
    motion: oneOf(rawSettings['motion'], MOTION_MODES, base.motion),
    sound: bool(rawSettings['sound'], base.sound),
    haptics: bool(rawSettings['haptics'], base.haptics),
    updatedAt: nowTimestamp(),
  };

  if (habits.length === 0 && completions.length === 0 && goals.length === 0) {
    return {
      ok: false,
      errors: [
        'The backup contains no habits, no history and no goals — nothing to restore.',
      ],
    };
  }

  return {
    ok: true,
    warnings,
    data: {
      categories,
      habits,
      completions,
      dailyEntries,
      goals,
      xpEvents,
      profile,
      settings,
    },
    summary: {
      categories: categories.length,
      habits: habits.length,
      completions: completions.length,
      journalEntries: dailyEntries.length,
      goals: goals.length,
      xpEvents: xpEvents.length,
    },
  };
}
