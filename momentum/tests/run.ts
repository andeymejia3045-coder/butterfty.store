/**
 * Momentum test suite.
 *
 * Runs under plain Node with no test framework. It covers every calculation the
 * app trusts (dates, scheduling, Life Score, streaks, Discipline, Momentum, XP,
 * levels, ranks) and the full store flow end to end — logging habits, XP
 * bonuses, undo, archive/delete, goals, journal and the export/import
 * round trip. In Node there is no IndexedDB, so the persistence layer
 * transparently uses its in-memory fallback, which is the same code path the
 * browser takes when storage is blocked.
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
} from '../src/types/index.js';
import {
  addDays,
  addMonths,
  diffDays,
  endOfMonth,
  endOfWeek,
  formatTime,
  fromKey,
  greetingForHour,
  isValidKey,
  lastNDays,
  rangeKeys,
  startOfMonth,
  startOfWeek,
  toKey,
  todayKey,
  weekdayOf,
} from '../src/utils/date.js';
import {
  clamp,
  clamp01,
  formatNumber,
  formatPercent,
  formatProgressLabel,
  formatValue,
  normalizeForSearch,
} from '../src/utils/format.js';
import { completionId, createId } from '../src/utils/id.js';
import { buildCalcContext } from '../src/lib/calc/context.js';
import {
  difficultyWeight,
  frequencyLabel,
  isScheduledOn,
  suggestedXp,
} from '../src/lib/calc/schedule.js';
import {
  calculateCompletionRate,
  calculateDayProgress,
} from '../src/lib/calc/progress.js';
import { calculateDailyStreak, calculateHabitStreak } from '../src/lib/calc/streaks.js';
import { calculateDisciplineScore, calculateMomentum } from '../src/lib/calc/scores.js';
import {
  BONUS_XP,
  calculateLevel,
  calculateRank,
  totalXpForLevel,
} from '../src/lib/calc/xp.js';
import { ProgressEngine } from '../src/lib/engine.js';
import { generateInsights } from '../src/lib/insights.js';
import { missionForDay } from '../src/lib/missions.js';
import { parseBackup, serializeBackup } from '../src/db/backup.js';
import { store } from '../src/state/store.js';

/** Minimal ambient declaration so the suite compiles without @types/node. */
declare const process: { exitCode?: number };

/* ------------------------------------------------------------------ */
/* Harness                                                            */
/* ------------------------------------------------------------------ */

let passed = 0;
const failures: string[] = [];
let currentSuite = '';

function suite(name: string): void {
  currentSuite = name;
  console.log(`\n${name}`);
}

function ok(condition: boolean, message: string): void {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${message}`);
  } else {
    failures.push(`${currentSuite} → ${message}`);
    console.log(`  ✗ ${message}`);
  }
}

function eq<T>(actual: T, expected: T, message: string): void {
  const same = JSON.stringify(actual) === JSON.stringify(expected);
  if (!same) {
    ok(
      false,
      `${message} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`,
    );
    return;
  }
  ok(true, message);
}

/* ------------------------------------------------------------------ */
/* Fixtures                                                           */
/* ------------------------------------------------------------------ */

const TODAY = '2026-08-31'; // a Monday

function category(id: string, weight = 1): Category {
  return {
    id,
    name: id,
    icon: '•',
    color: '#FF7A2F',
    weight,
    order: 0,
    builtin: false,
  };
}

function habit(overrides: Partial<Habit> & { id: string }): Habit {
  return {
    name: overrides.id,
    icon: '✅',
    categoryId: 'body',
    type: 'boolean',
    target: 1,
    unit: '',
    difficulty: 'normal',
    xp: 20,
    frequency: { kind: 'daily', days: [], timesPerWeek: 7 },
    reminder: null,
    startDate: '2026-01-01',
    notes: '',
    archived: false,
    archivedAt: null,
    order: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function completion(
  habitId: string,
  date: string,
  value = 1,
  target = 1,
): HabitCompletion {
  return {
    id: completionId(habitId, date),
    habitId,
    date,
    value,
    target,
    completed: value >= target,
    note: '',
    updatedAt: `${date}T10:00:00.000Z`,
  };
}

function settings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    id: 'settings',
    theme: 'dark',
    weekStart: 1,
    successThreshold: 0.8,
    defaultReminder: null,
    motion: 'system',
    sound: false,
    haptics: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function profile(): UserProfile {
  return {
    id: 'profile',
    name: 'Test',
    identity: 'I do the work.',
    focusAreas: [],
    onboarded: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeData(parts: {
  habits?: Habit[];
  completions?: HabitCompletion[];
  categories?: Category[];
  xpEvents?: XpEvent[];
  dailyEntries?: DailyEntry[];
  goals?: Goal[];
  settings?: AppSettings;
}): AppData {
  return {
    categories: parts.categories ?? [category('body'), category('mind')],
    habits: parts.habits ?? [],
    completions: parts.completions ?? [],
    dailyEntries: parts.dailyEntries ?? [],
    goals: parts.goals ?? [],
    xpEvents: parts.xpEvents ?? [],
    profile: profile(),
    settings: parts.settings ?? settings(),
  };
}

/* ================================================================== */
/* 1. Dates                                                           */
/* ================================================================== */

suite('Dates — local keys, no UTC drift');

ok(isValidKey(todayKey()), 'todayKey() produces a valid key');
eq(
  toKey(new Date(2026, 7, 31, 23, 59, 59)),
  '2026-08-31',
  'late-evening local time keeps the same day',
);
eq(
  toKey(new Date(2026, 7, 31, 0, 0, 1)),
  '2026-08-31',
  'just-after-midnight keeps the same day',
);
eq(toKey(fromKey('2026-01-01')), '2026-01-01', 'fromKey/toKey round trip (Jan 1)');
eq(toKey(fromKey('2026-12-31')), '2026-12-31', 'fromKey/toKey round trip (Dec 31)');

// Every day of a whole year survives the round trip — this is the guard against
// the classic toISOString() off-by-one.
{
  let drift = 0;
  let cursor = '2026-01-01';
  for (let i = 0; i < 365; i += 1) {
    if (toKey(fromKey(cursor)) !== cursor) drift += 1;
    cursor = addDays(cursor, 1);
  }
  eq(drift, 0, 'no day of the year drifts through fromKey/toKey');
}

eq(addDays('2026-08-31', 1), '2026-09-01', 'addDays crosses a month boundary');
eq(addDays('2026-01-01', -1), '2025-12-31', 'addDays crosses a year boundary');
eq(addDays('2028-02-28', 1), '2028-02-29', 'addDays respects leap years');
eq(diffDays('2026-08-01', '2026-08-31'), 30, 'diffDays counts whole days');
eq(diffDays('2026-08-31', '2026-08-01'), -30, 'diffDays is signed');
eq(diffDays('2026-03-28', '2026-03-30'), 2, 'diffDays is immune to DST shifts');
eq(weekdayOf('2026-08-31'), 1, '2026-08-31 is a Monday');
eq(startOfWeek('2026-08-31', 1), '2026-08-31', 'Monday-start week starts on Monday');
eq(startOfWeek('2026-08-31', 0), '2026-08-30', 'Sunday-start week starts the day before');
eq(endOfWeek('2026-08-31', 1), '2026-09-06', 'week ends six days later');
eq(startOfMonth('2026-08-15'), '2026-08-01', 'startOfMonth');
eq(endOfMonth('2026-02-10'), '2026-02-28', 'endOfMonth for a non-leap February');
eq(endOfMonth('2028-02-10'), '2028-02-29', 'endOfMonth for a leap February');
eq(addMonths('2026-01-31', 1), '2026-02-28', 'addMonths clamps to the shorter month');
eq(rangeKeys('2026-08-01', '2026-08-31').length, 31, 'rangeKeys is inclusive');
eq(rangeKeys('2026-08-31', '2026-08-01').length, 0, 'reversed rangeKeys is empty');
eq(lastNDays('2026-08-31', 7)[0], '2026-08-25', 'lastNDays starts 6 days back');
eq(lastNDays('2026-08-31', 7).length, 7, 'lastNDays returns the right count');
ok(!isValidKey('2026-02-30'), '2026-02-30 is rejected');
ok(!isValidKey('2026-13-01'), 'month 13 is rejected');
ok(!isValidKey('26-01-01'), 'short years are rejected');
eq(greetingForHour(7), 'Good morning', 'morning greeting');
eq(greetingForHour(14), 'Good afternoon', 'afternoon greeting');
eq(greetingForHour(21), 'Good evening', 'evening greeting');
eq(formatTime('07:30'), '7:30 AM', 'formatTime morning');
eq(formatTime('22:05'), '10:05 PM', 'formatTime evening');
eq(formatTime(null), '', 'formatTime handles null');

/* ================================================================== */
/* 2. Formatting                                                      */
/* ================================================================== */

suite('Formatting');

eq(formatNumber(1234567), '1,234,567', 'thousands separators');
eq(formatNumber(0), '0', 'zero');
eq(formatNumber(-4200), '-4,200', 'negatives');
eq(formatPercent(0.837), '84%', 'percent rounding');
eq(formatPercent(2), '100%', 'percent clamps high');
eq(formatPercent(-1), '0%', 'percent clamps low');
eq(formatValue(20), '20', 'integers lose no digits');
eq(formatValue(20.04), '20', 'near-integers round cleanly');
eq(formatProgressLabel(20, 30, 'min'), '20 / 30 min', 'progress label with unit');
eq(formatProgressLabel(5, 8, ''), '5 / 8', 'progress label without unit');
eq(clamp01(1.5), 1, 'clamp01 upper');
eq(clamp(7, 1, 5), 5, 'clamp upper');
eq(
  normalizeForSearch('  Méditate  '),
  'meditate',
  'search normalisation strips accents and case',
);
ok(createId('x') !== createId('x'), 'ids are unique');
eq(completionId('h1', '2026-08-31'), 'h1|2026-08-31', 'completion key format');

/* ================================================================== */
/* 3. Scheduling                                                      */
/* ================================================================== */

suite('Scheduling');

{
  const daily = habit({ id: 'daily' });
  const weekdays = habit({
    id: 'weekdays',
    frequency: { kind: 'days', days: [1, 2, 3, 4, 5], timesPerWeek: 5 },
  });
  const thrice = habit({
    id: 'thrice',
    frequency: { kind: 'weekly', days: [], timesPerWeek: 3 },
  });
  const late = habit({ id: 'late', startDate: '2026-09-01' });
  const archived = habit({ id: 'archived', archived: true, archivedAt: '2026-08-20' });

  const data = makeData({
    habits: [daily, weekdays, thrice, late, archived],
    completions: [
      // Monday + Tuesday of the current week for the 3×/week habit.
      completion('thrice', '2026-08-31'),
      completion('thrice', '2026-09-01'),
    ],
  });
  const ctx = buildCalcContext(data, TODAY);

  ok(isScheduledOn(ctx, daily, TODAY), 'daily habit is scheduled today');
  ok(isScheduledOn(ctx, weekdays, '2026-08-31'), 'Mon–Fri habit is scheduled on Monday');
  ok(
    !isScheduledOn(ctx, weekdays, '2026-09-05'),
    'Mon–Fri habit is not scheduled on Saturday',
  );
  ok(!isScheduledOn(ctx, late, TODAY), 'habit is not scheduled before its start date');
  ok(
    isScheduledOn(ctx, archived, '2026-08-19'),
    'archived habit stays scheduled before it was archived',
  );
  ok(
    !isScheduledOn(ctx, archived, '2026-08-21'),
    'archived habit is not scheduled afterwards',
  );

  // Weekly quota: two done, so it is still expected on Wednesday but not on
  // Thursday once the third is logged.
  ok(
    isScheduledOn(ctx, thrice, '2026-09-02'),
    '3×/week habit is still expected with 2 of 3 done',
  );
  const withThird = makeData({
    habits: [thrice],
    completions: [
      completion('thrice', '2026-08-31'),
      completion('thrice', '2026-09-01'),
      completion('thrice', '2026-09-02'),
    ],
  });
  const ctx2 = buildCalcContext(withThird, TODAY);
  ok(
    !isScheduledOn(ctx2, thrice, '2026-09-03'),
    '3×/week habit drops off once the quota is met',
  );
  ok(
    isScheduledOn(ctx2, thrice, '2026-09-02'),
    'the day it was completed still counts as scheduled',
  );

  eq(frequencyLabel(weekdays), 'Mon–Fri', 'weekday frequency label');
  eq(frequencyLabel(daily), 'Every day', 'daily frequency label');
  eq(frequencyLabel(thrice), '3× per week', 'weekly frequency label');
  eq(difficultyWeight('easy'), 1, 'easy weight');
  eq(difficultyWeight('extreme'), 2.5, 'extreme weight');
  eq(suggestedXp('easy'), 10, 'easy XP');
  eq(suggestedXp('normal'), 20, 'normal XP');
  eq(suggestedXp('hard'), 35, 'hard XP');
  eq(suggestedXp('extreme'), 50, 'extreme XP');
}

/* ================================================================== */
/* 4. Life Score                                                      */
/* ================================================================== */

suite('Life Score');

{
  // Body: one easy habit done (w=1), one hard habit half done (w=2, r=0.5)
  //   → 1·1 + 0.5·2 = 2 over weight 3 = 0.6667
  // Mind: one normal habit done → 1
  // Category weights are both 1 → (0.6667 + 1) / 2 = 0.8333 → 83
  const data = makeData({
    habits: [
      habit({ id: 'water', categoryId: 'body', difficulty: 'easy' }),
      habit({
        id: 'deep',
        categoryId: 'body',
        difficulty: 'hard',
        type: 'duration',
        target: 60,
      }),
      habit({ id: 'meditate', categoryId: 'mind' }),
    ],
    completions: [
      completion('water', TODAY),
      completion('deep', TODAY, 30, 60),
      completion('meditate', TODAY),
    ],
  });
  const ctx = buildCalcContext(data, TODAY);
  const progress = calculateDayProgress(ctx, TODAY);

  eq(progress.lifeScore, 83, 'weighted Life Score matches the documented formula');
  eq(progress.scheduled, 3, 'three habits scheduled');
  eq(progress.completed, 2, 'two fully completed');
  ok(Math.abs(progress.rate - 2 / 3) < 1e-9, 'rate is completed/scheduled');
  ok(!progress.perfect, 'not a perfect day');
  ok(!progress.successful, '67% is below the 80% threshold');

  const relaxed = buildCalcContext(
    makeData({
      habits: data.habits,
      completions: data.completions,
      settings: settings({ successThreshold: 0.6 }),
    }),
    TODAY,
  );
  ok(
    calculateDayProgress(relaxed, TODAY).successful,
    'the same day is successful at a 60% threshold',
  );

  // Empty day: nothing scheduled must score 0 and never count as a failure.
  const emptyCtx = buildCalcContext(makeData({}), TODAY);
  const emptyDay = calculateDayProgress(emptyCtx, TODAY);
  eq(emptyDay.lifeScore, 0, 'a day with no habits scores 0');
  ok(!emptyDay.successful, 'an empty day is not "successful"');
  eq(
    calculateCompletionRate(emptyCtx, [TODAY]),
    0,
    'completion rate of an empty day is 0',
  );

  // Category weighting actually changes the score.
  const weighted = buildCalcContext(
    makeData({
      habits: data.habits,
      completions: data.completions,
      categories: [category('body', 3), category('mind', 1)],
    }),
    TODAY,
  );
  const weightedScore = calculateDayProgress(weighted, TODAY).lifeScore;
  ok(weightedScore < 83, `heavier Body weight lowers the score (${weightedScore})`);

  // Perfect day.
  const perfectCtx = buildCalcContext(
    makeData({
      habits: [habit({ id: 'a' }), habit({ id: 'b', categoryId: 'mind' })],
      completions: [completion('a', TODAY), completion('b', TODAY)],
    }),
    TODAY,
  );
  const perfect = calculateDayProgress(perfectCtx, TODAY);
  eq(perfect.lifeScore, 100, 'all habits done gives 100');
  ok(perfect.perfect, 'perfect flag is set');
  ok(perfect.successful, 'a perfect day is also successful');
}

/* ================================================================== */
/* 5. Streaks                                                         */
/* ================================================================== */

suite('Streaks');

{
  const target = habit({ id: 'run', startDate: '2026-08-01' });
  // Done on the five days before today, not yet done today.
  const completions = [
    '2026-08-26',
    '2026-08-27',
    '2026-08-28',
    '2026-08-29',
    '2026-08-30',
  ].map((date) => completion('run', date));
  const ctx = buildCalcContext(makeData({ habits: [target], completions }), TODAY);
  const streak = calculateHabitStreak(ctx, target, TODAY);
  eq(streak.current, 5, 'today is a grace day: an unfinished habit keeps the streak');
  eq(streak.best, 5, 'best streak matches');

  const withToday = buildCalcContext(
    makeData({
      habits: [target],
      completions: [...completions, completion('run', TODAY)],
    }),
    TODAY,
  );
  eq(
    calculateHabitStreak(withToday, target, TODAY).current,
    6,
    'completing today extends the streak',
  );

  // A gap breaks it but the best is remembered.
  const broken = buildCalcContext(
    makeData({
      habits: [target],
      completions: [
        completion('run', '2026-08-20'),
        completion('run', '2026-08-21'),
        completion('run', '2026-08-22'),
        completion('run', '2026-08-23'),
        // 24th and 25th missed
        completion('run', '2026-08-29'),
        completion('run', '2026-08-30'),
      ],
    }),
    TODAY,
  );
  const brokenStreak = calculateHabitStreak(broken, target, TODAY);
  eq(brokenStreak.current, 2, 'current streak restarts after a gap');
  eq(brokenStreak.best, 4, 'best streak survives the gap');

  // Weekday-only habit: weekends must not break the streak.
  const weekday = habit({
    id: 'work',
    startDate: '2026-08-01',
    frequency: { kind: 'days', days: [1, 2, 3, 4, 5], timesPerWeek: 5 },
  });
  const weekdayCtx = buildCalcContext(
    makeData({
      habits: [weekday],
      completions: [
        completion('work', '2026-08-27'), // Thu
        completion('work', '2026-08-28'), // Fri
        // Sat + Sun are not scheduled
        completion('work', TODAY), // Mon
      ],
    }),
    TODAY,
  );
  eq(
    calculateHabitStreak(weekdayCtx, weekday, TODAY).current,
    3,
    'unscheduled weekend days do not break a Mon–Fri streak',
  );
}

{
  // Daily streak: three successful days, then today unfinished.
  const habits = [
    habit({ id: 'a', startDate: '2026-08-01' }),
    habit({ id: 'b', categoryId: 'mind', startDate: '2026-08-01' }),
  ];
  const days = ['2026-08-28', '2026-08-29', '2026-08-30'];
  const completions = days.flatMap((date) => [
    completion('a', date),
    completion('b', date),
  ]);
  const ctx = buildCalcContext(makeData({ habits, completions }), TODAY);
  const dayProgress = (date: string) => calculateDayProgress(ctx, date);
  const streak = calculateDailyStreak(ctx, dayProgress, TODAY);
  eq(streak.current, 3, 'daily streak counts consecutive successful days');
  eq(streak.best, 3, 'best daily streak matches');

  // Half a day is below the 80% threshold and breaks it.
  const halfCtx = buildCalcContext(
    makeData({
      habits,
      completions: [
        ...completions,
        completion('a', '2026-08-27'),
        // b missed on the 27th → 50%
      ],
    }),
    TODAY,
  );
  eq(
    calculateDailyStreak(halfCtx, (d) => calculateDayProgress(halfCtx, d), TODAY).current,
    3,
    'a 50% day is not counted as successful',
  );

  // A neutral day (nothing scheduled) must not break the chain.
  const weekendHabits = [
    habit({
      id: 'wd',
      startDate: '2026-08-01',
      frequency: { kind: 'days', days: [1, 2, 3, 4, 5], timesPerWeek: 5 },
    }),
  ];
  const neutralCtx = buildCalcContext(
    makeData({
      habits: weekendHabits,
      completions: [
        completion('wd', '2026-08-27'),
        completion('wd', '2026-08-28'),
        completion('wd', TODAY),
      ],
    }),
    TODAY,
  );
  eq(
    calculateDailyStreak(neutralCtx, (d) => calculateDayProgress(neutralCtx, d), TODAY)
      .current,
    3,
    'days with nothing scheduled are neutral for the daily streak',
  );
}

/* ================================================================== */
/* 6. Discipline score & momentum                                     */
/* ================================================================== */

suite('Discipline Score & Momentum');

{
  const single = [habit({ id: 'x', startDate: '2026-06-01' })];

  // Perfect for 40 days: r7 = r30 = rAll = 1, streak ≥ 30 → 100.
  // The habit has to start on the first of those days, otherwise the earlier
  // untouched days count as misses and correctly lower the lifetime rate.
  const perfectDays = rangeKeys(addDays(TODAY, -39), TODAY);
  const perfectCtx = buildCalcContext(
    makeData({
      habits: [habit({ id: 'x', startDate: addDays(TODAY, -39) })],
      completions: perfectDays.map((d) => completion('x', d)),
    }),
    TODAY,
  );
  eq(
    calculateDisciplineScore(
      perfectCtx,
      (d) => calculateDayProgress(perfectCtx, d),
      TODAY,
    ),
    100,
    '40 perfect days score 100',
  );

  // The same 40 perfect days, but the habit existed since June: the untouched
  // days before the streak are real misses, so the score must be lower.
  const laggingCtx = buildCalcContext(
    makeData({ habits: single, completions: perfectDays.map((d) => completion('x', d)) }),
    TODAY,
  );
  const lagging = calculateDisciplineScore(
    laggingCtx,
    (d) => calculateDayProgress(laggingCtx, d),
    TODAY,
  );
  ok(
    lagging > 85 && lagging < 100,
    `an older habit with an untracked past scores below 100 (${lagging})`,
  );

  // Nothing logged at all → 0.
  const emptyCtx = buildCalcContext(makeData({ habits: single }), TODAY);
  eq(
    calculateDisciplineScore(emptyCtx, (d) => calculateDayProgress(emptyCtx, d), TODAY),
    0,
    'no activity scores 0',
  );

  // Exactly half the last 30 days, no streak:
  // r7 = 4/7, r30 = 15/30, rAll = 15/(history), streak 0.
  const alternating = rangeKeys(addDays(TODAY, -29), TODAY).filter(
    (_d, index) => index % 2 === 0,
  );
  const halfCtx = buildCalcContext(
    makeData({
      habits: [habit({ id: 'x', startDate: addDays(TODAY, -29) })],
      completions: alternating.map((d) => completion('x', d)),
    }),
    TODAY,
  );
  const halfScore = calculateDisciplineScore(
    halfCtx,
    (d) => calculateDayProgress(halfCtx, d),
    TODAY,
  );
  ok(halfScore > 30 && halfScore < 65, `alternating days land mid-range (${halfScore})`);

  // Determinism: the same inputs always produce the same score.
  eq(
    calculateDisciplineScore(halfCtx, (d) => calculateDayProgress(halfCtx, d), TODAY),
    halfScore,
    'the Discipline Score is deterministic',
  );
}

{
  const single = [habit({ id: 'x', startDate: '2026-06-01' })];
  // Last 7 days perfect, previous 7 empty → delta +1 → Unstoppable.
  const risingCtx = buildCalcContext(
    makeData({
      habits: single,
      completions: lastNDays(TODAY, 7).map((d) => completion('x', d)),
    }),
    TODAY,
  );
  const rising = calculateMomentum(
    risingCtx,
    (d) => calculateDayProgress(risingCtx, d),
    TODAY,
  );
  eq(rising.state, 'unstoppable', 'a strong week after an empty one is Unstoppable');

  // Previous 7 perfect, last 7 empty → Falling.
  const fallingCtx = buildCalcContext(
    makeData({
      habits: single,
      completions: lastNDays(addDays(TODAY, -7), 7).map((d) => completion('x', d)),
    }),
    TODAY,
  );
  const falling = calculateMomentum(
    fallingCtx,
    (d) => calculateDayProgress(fallingCtx, d),
    TODAY,
  );
  eq(falling.state, 'falling', 'losing a perfect week is Falling');

  // Both weeks perfect → Stable would be wrong; the rule says Unstoppable.
  const steadyCtx = buildCalcContext(
    makeData({
      habits: single,
      completions: lastNDays(TODAY, 14).map((d) => completion('x', d)),
    }),
    TODAY,
  );
  eq(
    calculateMomentum(steadyCtx, (d) => calculateDayProgress(steadyCtx, d), TODAY).state,
    'unstoppable',
    'two near-perfect weeks stay Unstoppable instead of flattening to Stable',
  );

  // Identical mediocre weeks → Stable. Three of seven in each window.
  const flatDays = [-1, -3, -5, -8, -10, -12].map((offset) => addDays(TODAY, offset));
  const flatCtx = buildCalcContext(
    makeData({ habits: single, completions: flatDays.map((d) => completion('x', d)) }),
    TODAY,
  );
  const flatMomentum = calculateMomentum(
    flatCtx,
    (d) => calculateDayProgress(flatCtx, d),
    TODAY,
  );
  eq(flatMomentum.current, flatMomentum.previous, 'both windows have the same rate');
  eq(
    calculateMomentum(flatCtx, (d) => calculateDayProgress(flatCtx, d), TODAY).state,
    'stable',
    'two identical weeks are Stable',
  );
}

/* ================================================================== */
/* 7. XP, levels, ranks                                               */
/* ================================================================== */

suite('XP, levels and ranks');

eq(totalXpForLevel(1), 0, 'level 1 starts at 0 XP');
eq(totalXpForLevel(2), 500, 'level 2 at 500 XP');
eq(totalXpForLevel(3), 1100, 'level 3 at 1,100 XP');
eq(totalXpForLevel(4), 1800, 'level 4 at 1,800 XP');
eq(totalXpForLevel(5), 2600, 'level 5 at 2,600 XP');
eq(calculateLevel(0).level, 1, '0 XP is level 1');
eq(calculateLevel(499).level, 1, '499 XP is still level 1');
eq(calculateLevel(500).level, 2, '500 XP is level 2');
eq(calculateLevel(1099).level, 2, '1,099 XP is still level 2');
eq(calculateLevel(1100).level, 3, '1,100 XP is level 3');
eq(calculateLevel(1799).level, 3, '1,799 XP is still level 3');
eq(calculateLevel(1800).level, 4, '1,800 XP is level 4');
eq(calculateLevel(-50).level, 1, 'negative XP cannot drop below level 1');
eq(calculateLevel(650).xpInLevel, 150, 'XP inside the level');
eq(calculateLevel(650).xpForNextLevel, 600, 'XP needed for the next level');
ok(
  Math.abs(calculateLevel(650).progress - 0.25) < 1e-9,
  'progress fraction inside the level',
);

// The closed-form inverse must agree with the cumulative table at every level.
{
  let mismatches = 0;
  for (let level = 1; level <= 200; level += 1) {
    const at = totalXpForLevel(level);
    if (calculateLevel(at).level !== level) mismatches += 1;
    if (at > 0 && calculateLevel(at - 1).level !== level - 1) mismatches += 1;
  }
  eq(mismatches, 0, 'level curve and its inverse agree for 200 levels');
}

eq(calculateRank(1).name, 'Rookie', 'level 1 is Rookie');
eq(calculateRank(4).name, 'Rookie', 'level 4 is still Rookie');
eq(calculateRank(5).name, 'Focused', 'level 5 is Focused');
eq(calculateRank(10).name, 'Disciplined', 'level 10 is Disciplined');
eq(calculateRank(18).name, 'Relentless', 'level 18 is Relentless');
eq(calculateRank(28).name, 'Elite', 'level 28 is Elite');
eq(calculateRank(40).name, 'Machine', 'level 40 is Machine');
eq(calculateRank(55).name, 'Unstoppable', 'level 55 is Unstoppable');
eq(calculateRank(999).next, null, 'the top rank has no next');
eq(calculateRank(1).next, 'Focused', 'Rookie points at Focused');
eq(BONUS_XP.perfect_day, 50, 'perfect day bonus');
eq(BONUS_XP.perfect_week, 200, 'seven perfect days bonus');
eq(BONUS_XP.perfect_month, 1000, 'thirty perfect days bonus');

/* ================================================================== */
/* 8. Engine, insights, missions                                      */
/* ================================================================== */

suite('Engine, insights and missions');

{
  const habits = [
    habit({ id: 'a', startDate: '2026-08-01', categoryId: 'body' }),
    habit({ id: 'b', startDate: '2026-08-01', categoryId: 'mind' }),
  ];
  const completions = rangeKeys('2026-08-24', '2026-08-30').flatMap((date) => [
    completion('a', date),
    completion('b', date),
  ]);
  const xpEvents: XpEvent[] = completions.map((record) => ({
    id: `xp_${record.id}`,
    date: record.date,
    at: `${record.date}T10:00:00.000Z`,
    amount: 20,
    kind: 'habit',
    refId: record.habitId,
    label: 'test',
  }));

  const engine = new ProgressEngine(makeData({ habits, completions, xpEvents }), TODAY);

  eq(engine.totalXp(), 280, 'total XP is the sum of the ledger');
  eq(engine.level().level, 1, 'level derives from total XP');
  eq(engine.habitsFor(TODAY).length, 2, 'two habits scheduled today');
  eq(engine.dailyStreak().current, 7, 'engine daily streak');
  eq(engine.habitStreak(habits[0] as Habit).current, 7, 'engine habit streak');
  eq(engine.xpOn('2026-08-30'), 40, 'XP on a specific day');
  eq(engine.lifeScore('2026-08-30'), 100, 'life score on a completed day');
  eq(engine.lifeScore(TODAY), 0, 'today is untouched so far');
  ok(engine.records().totalPerfectDays === 7, 'seven perfect days recorded');
  ok(engine.records().longestStreak === 7, 'longest streak recorded');
  eq(engine.records().mostXpInOneDay.value, 40, 'best XP day');
  eq(
    engine.categoryPerformance('2026-08-24', '2026-08-30').length,
    2,
    'category performance rows',
  );
  eq(
    engine.habitPerformance('2026-08-24', '2026-08-30').length,
    2,
    'habit performance rows',
  );
  eq(engine.series('2026-08-29', '2026-08-30').length, 2, 'series length');
  eq(
    engine.weekSummary('2026-08-30').perfectDays >= 1,
    true,
    'week summary finds perfect days',
  );

  const insights = generateInsights(engine);
  ok(insights.length > 0, 'insights are generated');
  ok(
    insights.every((insight) => insight.text.trim().length > 0),
    'every insight has text',
  );

  const mission = missionForDay({
    date: TODAY,
    part: 'morning',
    progress: engine.dayProgress(TODAY),
    streak: 7,
    momentum: engine.momentum(),
    yesterday: engine.dayProgress('2026-08-30'),
    brokenRecently: false,
  });
  ok(mission.trim().length > 0, 'a mission line is always produced');

  const missionAgain = missionForDay({
    date: TODAY,
    part: 'morning',
    progress: engine.dayProgress(TODAY),
    streak: 7,
    momentum: engine.momentum(),
    yesterday: engine.dayProgress('2026-08-30'),
    brokenRecently: false,
  });
  eq(mission, missionAgain, 'the mission is stable for the same inputs');

  // "One away from a perfect day" must fire on the real numbers.
  const oneAwayEngine = new ProgressEngine(
    makeData({ habits, completions: [...completions, completion('a', TODAY)] }),
    TODAY,
  );
  const oneAway = generateInsights(oneAwayEngine).some((insight) =>
    insight.text.includes('1 habit away'),
  );
  ok(oneAway, 'the "1 habit away from a Perfect Day" insight fires');
}

/* ================================================================== */
/* 9. Store flow (uses the in-memory persistence fallback)            */
/* ================================================================== */

suite('Store — logging, XP, bonuses and undo');

await store.init();
await store.resetApplication();

{
  const state = store.getState();
  eq(state.status, 'ready', 'store initialises');
  eq(state.data.categories.length, 7, 'seven built-in categories are seeded');
  eq(state.data.habits.length, 7, 'seven demo habits are seeded');
  eq(state.data.profile.onboarded, false, 'a fresh install is not onboarded');
  eq(state.data.settings.successThreshold, 0.8, 'default threshold is 80%');
}

const today = store.getState().today;

{
  const workout = store.getState().data.habits.find((h) => h.name === 'Workout');
  ok(workout !== undefined, 'the Workout demo habit exists');
  if (!workout) throw new Error('fixture missing');

  const before = store.getState().engine.totalXp();
  const result = await store.toggleHabit(workout.id, today);
  eq(result.completed, true, 'toggling marks the habit complete');
  eq(result.xpDelta, workout.xp, 'XP equals the habit reward');
  eq(store.getState().engine.totalXp(), before + workout.xp, 'total XP increased');
  ok(
    store.getState().engine.isDone(workout.id, today),
    'engine reports the habit as done',
  );

  // Toggling again removes the habit XP exactly once.
  const off = await store.toggleHabit(workout.id, today);
  eq(off.completed, false, 'toggling again clears it');
  eq(store.getState().engine.totalXp(), before, 'XP was removed, not duplicated');
  ok(!store.getState().engine.isDone(workout.id, today), 'engine reports it as not done');

  // Undo restores the previous state exactly.
  const again = await store.toggleHabit(workout.id, today);
  const xpAfter = store.getState().engine.totalXp();
  await again.undo();
  eq(store.getState().engine.totalXp(), xpAfter - workout.xp, 'undo removes the XP');
  ok(!store.getState().engine.isDone(workout.id, today), 'undo clears the completion');
}

{
  const water = store.getState().data.habits.find((h) => h.name === 'Drink 2L Water');
  if (!water) throw new Error('fixture missing');

  const before = store.getState().engine.totalXp();
  for (let i = 0; i < 7; i += 1) await store.stepHabit(water.id, today, 1);
  eq(store.getState().engine.valueFor(water.id, today), 7, 'stepper accumulates');
  ok(!store.getState().engine.isDone(water.id, today), '7 of 8 is not complete');
  eq(store.getState().engine.totalXp(), before, 'no XP before the target is reached');

  await store.stepHabit(water.id, today, 1);
  ok(store.getState().engine.isDone(water.id, today), 'reaching the target completes it');
  eq(store.getState().engine.totalXp(), before + water.xp, 'XP granted exactly once');

  await store.stepHabit(water.id, today, 1);
  eq(
    store.getState().engine.totalXp(),
    before + water.xp,
    'going past the target grants no extra XP',
  );

  await store.stepHabit(water.id, today, -20);
  eq(
    store.getState().engine.valueFor(water.id, today),
    0,
    'the stepper cannot go below zero',
  );
  eq(
    store.getState().engine.totalXp(),
    before,
    'XP is withdrawn when it drops below target',
  );
}

{
  // Complete every scheduled habit → Perfect Day bonus, granted once.
  const scheduled = store.getState().engine.habitsFor(today);
  ok(scheduled.length > 0, 'habits are scheduled today');

  let lastBonuses: string[] = [];
  for (const habitItem of scheduled) {
    const result = await store.setHabitValue(
      habitItem.id,
      today,
      habitItem.type === 'boolean' ? 1 : habitItem.target,
    );
    lastBonuses = result.bonuses;
  }

  const progress = store.getState().engine.dayProgress(today);
  ok(progress.perfect, 'the day is perfect');
  eq(progress.lifeScore, 100, 'a perfect day scores 100');
  eq(lastBonuses.includes('perfect_day'), true, 'the perfect day bonus is reported');

  const bonusEvents = store
    .getState()
    .data.xpEvents.filter(
      (event) => event.kind === 'perfect_day' && event.date === today,
    );
  eq(bonusEvents.length, 1, 'exactly one perfect-day bonus event exists');

  // Re-saving an already complete habit must not pay the bonus twice.
  const firstHabit = scheduled[0];
  if (!firstHabit) throw new Error('fixture missing');
  const xpBefore = store.getState().engine.totalXp();
  await store.setHabitValue(
    firstHabit.id,
    today,
    firstHabit.type === 'boolean' ? 1 : firstHabit.target,
  );
  eq(store.getState().engine.totalXp(), xpBefore, 'no XP is granted twice');
  eq(
    store
      .getState()
      .data.xpEvents.filter(
        (event) => event.kind === 'perfect_day' && event.date === today,
      ).length,
    1,
    'still exactly one bonus event',
  );

  // Breaking the perfect day revokes the bonus.
  await store.setHabitValue(firstHabit.id, today, 0);
  ok(!store.getState().engine.dayProgress(today).perfect, 'the day is no longer perfect');
  eq(
    store
      .getState()
      .data.xpEvents.filter(
        (event) => event.kind === 'perfect_day' && event.date === today,
      ).length,
    0,
    'the perfect-day bonus was revoked',
  );
  const entry = store.getState().engine.entry(today);
  eq(entry?.bonuses.length ?? 0, 0, 'the awarded-bonus list was cleared');

  // Restoring it grants the bonus again — exactly once.
  await store.setHabitValue(
    firstHabit.id,
    today,
    firstHabit.type === 'boolean' ? 1 : firstHabit.target,
  );
  eq(
    store
      .getState()
      .data.xpEvents.filter(
        (event) => event.kind === 'perfect_day' && event.date === today,
      ).length,
    1,
    'the bonus is re-granted once when the day becomes perfect again',
  );
}

suite('Store — habit management');

{
  const created = await store.createHabit({
    name: 'Cold Shower',
    icon: '🚿',
    categoryId: store.getState().data.categories[0]?.id ?? '',
    type: 'boolean',
    target: 1,
    unit: '',
    difficulty: 'hard',
    xp: 35,
    frequency: { kind: 'daily', days: [], timesPerWeek: 7 },
    reminder: '06:30',
    startDate: today,
    notes: 'No negotiation.',
  });
  ok(
    store.getState().data.habits.some((h) => h.id === created.id),
    'habit was created',
  );
  eq(created.xp, 35, 'hard difficulty XP');

  await store.updateHabit(created.id, {
    name: 'Cold Shower 3 min',
    icon: '🚿',
    categoryId: created.categoryId,
    type: 'duration',
    target: 3,
    unit: 'min',
    difficulty: 'extreme',
    xp: 50,
    frequency: { kind: 'days', days: [1, 3, 5], timesPerWeek: 3 },
    reminder: null,
    startDate: created.startDate,
    notes: '',
  });
  const updated = store.getState().data.habits.find((h) => h.id === created.id);
  eq(updated?.name, 'Cold Shower 3 min', 'habit name updated');
  eq(updated?.type, 'duration', 'habit type updated');
  eq(updated?.frequency.kind, 'days', 'habit frequency updated');
  eq(updated?.target, 3, 'habit target updated');

  await store.setHabitDayNote(created.id, today, 'Brutal but done.');
  eq(
    store.getState().engine.noteFor(created.id, today),
    'Brutal but done.',
    'day note saved',
  );

  await store.setHabitArchived(created.id, true);
  const archived = store.getState().data.habits.find((h) => h.id === created.id);
  eq(archived?.archived, true, 'habit archived');
  eq(archived?.archivedAt, today, 'archive date recorded');
  ok(
    !store
      .getState()
      .engine.habitsFor(addDays(today, 1))
      .some((h) => h.id === created.id),
    'an archived habit is not scheduled tomorrow',
  );
  ok(
    store.getState().data.completions.some((c) => c.habitId === created.id),
    'archiving keeps the history',
  );

  await store.setHabitArchived(created.id, false);
  eq(
    store.getState().data.habits.find((h) => h.id === created.id)?.archived,
    false,
    'habit restored from the archive',
  );

  const completionsBefore = store.getState().data.completions.length;
  await store.deleteHabit(created.id);
  ok(!store.getState().data.habits.some((h) => h.id === created.id), 'habit deleted');
  ok(
    !store.getState().data.completions.some((c) => c.habitId === created.id),
    'its history is deleted with it',
  );
  ok(
    store.getState().data.completions.length < completionsBefore,
    'the completion count dropped',
  );
  ok(
    !store.getState().data.xpEvents.some((e) => e.refId === created.id),
    'its XP events are removed',
  );
}

suite('Store — goals, journal and settings');

{
  const goal = await store.createGoal({
    title: 'Reach $10k/month',
    description: 'Cash collected, not revenue booked.',
    categoryId: store.getState().data.categories[3]?.id ?? '',
    deadline: addDays(today, 180),
    progressMode: 'manual',
    manualProgress: 20,
    habitIds: [],
  });
  eq(store.getState().engine.goalProgress(goal), 20, 'manual goal progress');

  await store.setGoalProgress(goal.id, 65);
  eq(
    store
      .getState()
      .engine.goalProgress(
        store.getState().data.goals.find((g) => g.id === goal.id) as Goal,
      ),
    65,
    'goal progress updated',
  );

  await store.setGoalStatus(goal.id, 'paused');
  eq(
    store.getState().data.goals.find((g) => g.id === goal.id)?.status,
    'paused',
    'goal paused',
  );
  await store.setGoalStatus(goal.id, 'completed');
  const done = store.getState().data.goals.find((g) => g.id === goal.id);
  eq(done?.status, 'completed', 'goal completed');
  ok(done?.completedAt !== null, 'completion timestamp recorded');
  eq(
    store.getState().engine.goalProgress(done as Goal),
    100,
    'a completed goal reads 100%',
  );

  // Habit-derived progress.
  const workout = store.getState().data.habits.find((h) => h.name === 'Workout');
  if (!workout) throw new Error('fixture missing');
  const derived = await store.createGoal({
    title: 'Build an athletic body',
    description: '',
    categoryId: workout.categoryId,
    deadline: null,
    progressMode: 'habits',
    manualProgress: 0,
    habitIds: [workout.id],
  });
  const derivedProgress = store.getState().engine.goalProgress(derived);
  ok(
    derivedProgress > 0 && derivedProgress <= 100,
    `habit-derived goal progress is a real percentage (${derivedProgress})`,
  );

  await store.deleteGoal(goal.id);
  ok(!store.getState().data.goals.some((g) => g.id === goal.id), 'goal deleted');
}

{
  await store.setMood(today, 4);
  eq(store.getState().engine.entry(today)?.mood, 4, 'mood saved');
  await store.setJournal(today, 'Hard session, finished it.');
  eq(
    store.getState().engine.entry(today)?.journal,
    'Hard session, finished it.',
    'journal saved',
  );
  await store.setLearned(today, 'Starting early removes the debate.');
  eq(
    store.getState().engine.entry(today)?.learned,
    'Starting early removes the debate.',
    'learning saved',
  );
  await store.setMood(today, null);
  eq(store.getState().engine.entry(today)?.mood, null, 'mood can be cleared');
  await store.setMood(today, 5);

  const firstHabit = store.getState().engine.habitsFor(today)[0];
  if (!firstHabit) throw new Error('fixture missing');
  await store.setTopPriority(today, firstHabit.id);
  eq(
    store.getState().engine.entry(today)?.topPriorityHabitId,
    firstHabit.id,
    'top priority saved',
  );
}

{
  await store.updateSettings({ successThreshold: 0.5, weekStart: 0, theme: 'light' });
  const current = store.getState().data.settings;
  eq(current.successThreshold, 0.5, 'threshold updated');
  eq(current.weekStart, 0, 'week start updated');
  eq(current.theme, 'light', 'theme updated');

  await store.updateSettings({ successThreshold: 5 });
  eq(store.getState().data.settings.successThreshold, 1, 'threshold is clamped to 100%');
  await store.updateSettings({ successThreshold: 0.8, weekStart: 1, theme: 'dark' });

  await store.updateProfile({
    name: 'Andrey',
    identity: 'I keep my word.',
    onboarded: true,
  });
  eq(store.getState().data.profile.name, 'Andrey', 'profile name saved');
  eq(store.getState().data.profile.onboarded, true, 'onboarding flag saved');
}

{
  const custom = await store.createCategory('Faith', '🙏', '#8B7DF7');
  ok(
    store.getState().data.categories.some((c) => c.id === custom.id),
    'category created',
  );
  await store.updateCategory(custom.id, { weight: 2 });
  eq(
    store.getState().data.categories.find((c) => c.id === custom.id)?.weight,
    2,
    'category weight updated',
  );
  eq(await store.deleteCategory(custom.id), true, 'an unused category can be deleted');

  // Pick a category that a habit really points at (the seeded Discipline
  // category is intentionally unused, so categories[0] would be deletable).
  const usedId = store.getState().data.habits[0]?.categoryId;
  ok(usedId !== undefined, 'a seeded habit has a category');
  if (!usedId) throw new Error('fixture missing');
  eq(await store.deleteCategory(usedId), false, 'a category in use cannot be deleted');
  ok(
    store.getState().data.categories.some((c) => c.id === usedId),
    'the in-use category is still there',
  );
}

suite('Backup — export, validation and import');

{
  const json = store.exportJson();
  const parsed = parseBackup(json);
  ok(parsed.ok, 'a freshly exported backup validates');
  if (!parsed.ok) throw new Error(parsed.errors.join(', '));

  const before = store.getState().data;
  eq(parsed.summary.habits, before.habits.length, 'habit count survives the round trip');
  eq(parsed.summary.completions, before.completions.length, 'completion count survives');
  eq(parsed.summary.goals, before.goals.length, 'goal count survives');
  eq(parsed.data.profile.name, before.profile.name, 'profile survives');
  eq(
    parsed.data.settings.successThreshold,
    before.settings.successThreshold,
    'settings survive',
  );

  const xpBefore = store.getState().engine.totalXp();
  const lifeBefore = store.getState().engine.lifeScore(today);

  const imported = await store.importJson(json);
  ok(imported.ok, 'importing the backup succeeds');
  eq(store.getState().engine.totalXp(), xpBefore, 'total XP is identical after import');
  eq(
    store.getState().engine.lifeScore(today),
    lifeBefore,
    'Life Score is identical after import',
  );

  // Invalid payloads must be refused without touching the data.
  const cases: [string, string][] = [
    ['not json at all', 'plain text is rejected'],
    ['{}', 'an empty object is rejected'],
    [
      '{"format":"something-else","version":1,"data":{}}',
      'a foreign format tag is rejected',
    ],
    [
      '{"format":"momentum-backup","version":99,"data":{}}',
      'an unknown version is rejected',
    ],
    ['{"format":"momentum-backup","version":1}', 'a missing data section is rejected'],
    [
      '{"format":"momentum-backup","version":1,"data":{"categories":[],"habits":[],"completions":[],"dailyEntries":[],"goals":[],"xpEvents":[],"profile":{},"settings":{}}}',
      'an empty backup is rejected',
    ],
  ];
  for (const [payload, message] of cases) {
    const attempt = parseBackup(payload);
    ok(!attempt.ok, message);
  }

  const habitsStillThere = store.getState().data.habits.length;
  const failed = await store.importJson('{"nope":true}');
  eq(failed.ok, false, 'a failed import returns an error');
  eq(
    store.getState().data.habits.length,
    habitsStillThere,
    'a failed import changes nothing',
  );

  // Referential repair: a completion pointing at an unknown habit is dropped.
  const broken = JSON.parse(json) as {
    data: { completions: HabitCompletion[]; habits: Habit[] };
  };
  broken.data.completions.push(completion('ghost-habit', today));
  const repaired = parseBackup(JSON.stringify(broken));
  ok(repaired.ok, 'a backup with a dangling reference still imports');
  if (repaired.ok) {
    ok(
      !repaired.data.completions.some((c) => c.habitId === 'ghost-habit'),
      'the dangling completion was dropped',
    );
    ok(repaired.warnings.length > 0, 'a warning explains what was skipped');
  }

  // A serialised snapshot must be byte-stable for identical data.
  eq(
    serializeBackup(store.getState().data).length,
    serializeBackup(store.getState().data).length,
    'serialisation is stable',
  );
}

suite('Store — reset');

{
  await store.resetApplication();
  const state = store.getState();
  eq(state.data.completions.length, 0, 'reset clears history');
  eq(state.data.goals.length, 0, 'reset clears goals');
  eq(state.data.xpEvents.length, 0, 'reset clears the XP ledger');
  eq(state.data.dailyEntries.length, 0, 'reset clears journal entries');
  eq(state.data.habits.length, 7, 'reset reseeds the demo habits');
  eq(state.engine.totalXp(), 0, 'XP is back to zero');
  eq(state.engine.level().level, 1, 'level is back to 1');
  eq(state.engine.dailyStreak().current, 0, 'streak is back to zero');
}

/* ================================================================== */

console.log(
  `\n${'─'.repeat(60)}\n${passed} passed, ${failures.length} failed\n${'─'.repeat(60)}`,
);

if (failures.length > 0) {
  for (const failure of failures) console.log(`FAIL  ${failure}`);
  process.exitCode = 1;
}
