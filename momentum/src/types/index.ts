/**
 * Momentum — core domain model.
 *
 * Two date representations are used across the whole app and never mixed:
 *  - `LocalDate`  : "YYYY-MM-DD" derived from the *local* calendar. Used for
 *                   everything a human perceives as "a day" (habit days,
 *                   journal entries, streaks). Never produced via UTC.
 *  - `Timestamp`  : full ISO-8601 string. Used for audit trails only.
 */

/** "YYYY-MM-DD" in the user's local calendar. */
export type LocalDate = string;

/** Full ISO-8601 instant, e.g. "2026-08-31T14:03:11.482Z". */
export type Timestamp = string;

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

export interface Category {
  id: string;
  name: string;
  /** Emoji glyph used as the category mark. */
  icon: string;
  /** Hex colour, e.g. "#FF7A2F". */
  color: string;
  /** Relative influence on the Life Score. 1 = normal. */
  weight: number;
  order: number;
  /** Built-in categories are protected from deletion. */
  builtin: boolean;
}

/* ------------------------------------------------------------------ */
/* Habits                                                             */
/* ------------------------------------------------------------------ */

export const HABIT_TYPES = ['boolean', 'count', 'duration', 'number'] as const;
export type HabitType = (typeof HABIT_TYPES)[number];

export const DIFFICULTIES = ['easy', 'normal', 'hard', 'extreme'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const FREQUENCY_KINDS = ['daily', 'days', 'weekly'] as const;
export type FrequencyKind = (typeof FREQUENCY_KINDS)[number];

/**
 * Habit schedule.
 *  - daily  : every calendar day
 *  - days   : specific weekdays (0 = Sunday … 6 = Saturday)
 *  - weekly : "X times per week", flexible days
 */
export interface Frequency {
  kind: FrequencyKind;
  /** Weekday numbers (0–6, Sunday-based). Only meaningful for kind "days". */
  days: number[];
  /** Only meaningful for kind "weekly". */
  timesPerWeek: number;
}

export interface Habit {
  id: string;
  name: string;
  /** Emoji glyph. */
  icon: string;
  categoryId: string;
  type: HabitType;
  /** Goal for one day. Always 1 for boolean habits. */
  target: number;
  /** Display unit, e.g. "min", "glasses", "steps". May be empty. */
  unit: string;
  difficulty: Difficulty;
  /** XP granted on completion. Defaults come from difficulty but are editable. */
  xp: number;
  frequency: Frequency;
  /** "HH:MM" local time, or null when no reminder is wanted. */
  reminder: string | null;
  startDate: LocalDate;
  notes: string;
  archived: boolean;
  /**
   * Local day the habit was archived on. Kept so historical days keep the
   * exact same denominator they had when they were lived.
   */
  archivedAt: LocalDate | null;
  order: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** One habit on one day. Absent record === untouched. */
export interface HabitCompletion {
  /** Deterministic composite key: `${habitId}|${date}`. */
  id: string;
  habitId: string;
  date: LocalDate;
  /** Raw progress value (1/0 for boolean, glasses, minutes, steps…). */
  value: number;
  /** Target snapshot at the time of logging, so history stays truthful. */
  target: number;
  completed: boolean;
  /** Optional short note for that day. */
  note: string;
  updatedAt: Timestamp;
}

/* ------------------------------------------------------------------ */
/* Daily entry (journal / mood / review)                              */
/* ------------------------------------------------------------------ */

/** 1 = awful … 5 = excellent. */
export type Mood = 1 | 2 | 3 | 4 | 5;

/** Identifiers of one-time XP bonuses, so they are never granted twice. */
export type BonusKind = 'perfect_day' | 'perfect_week' | 'perfect_month';

export interface DailyEntry {
  /** Primary key. */
  date: LocalDate;
  mood: Mood | null;
  journal: string;
  learned: string;
  topPriorityHabitId: string | null;
  /** Bonuses already awarded for this date. */
  bonuses: BonusKind[];
  updatedAt: Timestamp;
}

/* ------------------------------------------------------------------ */
/* Goals                                                              */
/* ------------------------------------------------------------------ */

export const GOAL_STATUSES = ['active', 'completed', 'paused'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const GOAL_PROGRESS_MODES = ['manual', 'habits'] as const;
export type GoalProgressMode = (typeof GOAL_PROGRESS_MODES)[number];

export interface Goal {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  /** Optional deadline as a local date. */
  deadline: LocalDate | null;
  status: GoalStatus;
  /** How `progress` is determined. */
  progressMode: GoalProgressMode;
  /** 0–100. Authoritative when progressMode === "manual". */
  manualProgress: number;
  /** Habits that feed this goal when progressMode === "habits". */
  habitIds: string[];
  order: number;
  createdAt: Timestamp;
  completedAt: Timestamp | null;
}

/* ------------------------------------------------------------------ */
/* XP ledger                                                          */
/* ------------------------------------------------------------------ */

export const XP_EVENT_KINDS = [
  'habit',
  'perfect_day',
  'perfect_week',
  'perfect_month',
  'goal',
] as const;
export type XpEventKind = (typeof XP_EVENT_KINDS)[number];

/**
 * Append-and-remove ledger. Total XP is always the sum of this table, which
 * makes every point auditable and keeps undo consistent.
 */
export interface XpEvent {
  id: string;
  date: LocalDate;
  at: Timestamp;
  amount: number;
  kind: XpEventKind;
  /** Habit id, goal id or bonus key. */
  refId: string;
  label: string;
}

/* ------------------------------------------------------------------ */
/* Profile & settings                                                 */
/* ------------------------------------------------------------------ */

export interface UserProfile {
  /** Singleton row. */
  id: 'profile';
  name: string;
  /** "The person I am becoming". */
  identity: string;
  /** Category ids selected during onboarding as focus areas. */
  focusAreas: string[];
  onboarded: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export const THEMES = ['dark', 'light', 'system'] as const;
export type Theme = (typeof THEMES)[number];

export const MOTION_MODES = ['system', 'reduced', 'full'] as const;
export type MotionMode = (typeof MOTION_MODES)[number];

/** 0 = Sunday, 1 = Monday. */
export type WeekStart = 0 | 1;

export interface AppSettings {
  /** Singleton row. */
  id: 'settings';
  theme: Theme;
  weekStart: WeekStart;
  /** Fraction of scheduled habits needed for a "Successful Day" (0.5–1). */
  successThreshold: number;
  /** Default reminder time offered when creating a habit ("HH:MM" or null). */
  defaultReminder: string | null;
  motion: MotionMode;
  sound: boolean;
  haptics: boolean;
  updatedAt: Timestamp;
}

/* ------------------------------------------------------------------ */
/* Derived value objects (never persisted)                            */
/* ------------------------------------------------------------------ */

export interface CategoryScore {
  categoryId: string;
  /** 0–100 */
  score: number;
  scheduled: number;
  completed: number;
}

export interface DayProgress {
  date: LocalDate;
  /** 0–100 weighted Life Score for the day. */
  lifeScore: number;
  /** Habits scheduled that day. */
  scheduled: number;
  /** Habits fully completed that day. */
  completed: number;
  /** completed / scheduled, 0 when nothing scheduled. */
  rate: number;
  /** True when the day met the success threshold (and had habits). */
  successful: boolean;
  perfect: boolean;
  xp: number;
  perCategory: CategoryScore[];
}

export const MOMENTUM_STATES = [
  'falling',
  'low',
  'stable',
  'strong',
  'unstoppable',
] as const;
export type MomentumState = (typeof MOMENTUM_STATES)[number];

export interface MomentumResult {
  state: MomentumState;
  /** rate(last 7 days) − rate(previous 7 days), in fraction points. */
  delta: number;
  current: number;
  previous: number;
}

export interface LevelInfo {
  level: number;
  totalXp: number;
  /** XP accumulated inside the current level. */
  xpInLevel: number;
  /** XP required to move from this level to the next. */
  xpForNextLevel: number;
  /** Cumulative XP at which the current level started. */
  levelStartXp: number;
  /** 0–1 */
  progress: number;
}

export interface RankInfo {
  name: string;
  minLevel: number;
  /** Next rank name, or null when at the top. */
  next: string | null;
  nextAtLevel: number | null;
}

export interface HabitStreak {
  current: number;
  best: number;
}

export interface Insight {
  id: string;
  text: string;
  tone: 'positive' | 'neutral' | 'warning';
}

export interface PersonalRecords {
  longestStreak: number;
  mostXpInOneDay: { value: number; date: LocalDate | null };
  mostPerfectDaysInWeek: { value: number; weekStart: LocalDate | null };
  bestMonth: { rate: number; month: string | null };
  highestDisciplineScore: number;
  totalPerfectDays: number;
  totalCompletions: number;
  daysTracked: number;
}

/* ------------------------------------------------------------------ */
/* Backup envelope                                                    */
/* ------------------------------------------------------------------ */

export interface BackupFile {
  format: 'momentum-backup';
  version: number;
  exportedAt: Timestamp;
  data: {
    categories: Category[];
    habits: Habit[];
    completions: HabitCompletion[];
    dailyEntries: DailyEntry[];
    goals: Goal[];
    xpEvents: XpEvent[];
    profile: UserProfile;
    settings: AppSettings;
  };
}

export type AppData = BackupFile['data'];
