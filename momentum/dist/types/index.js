/**
 * Momentum — core domain model.
 *
 * Two date representations are used across the whole app and never mixed:
 *  - `LocalDate`  : "YYYY-MM-DD" derived from the *local* calendar. Used for
 *                   everything a human perceives as "a day" (habit days,
 *                   journal entries, streaks). Never produced via UTC.
 *  - `Timestamp`  : full ISO-8601 string. Used for audit trails only.
 */
/* ------------------------------------------------------------------ */
/* Habits                                                             */
/* ------------------------------------------------------------------ */
export const HABIT_TYPES = ['boolean', 'count', 'duration', 'number'];
export const DIFFICULTIES = ['easy', 'normal', 'hard', 'extreme'];
export const FREQUENCY_KINDS = ['daily', 'days', 'weekly'];
/* ------------------------------------------------------------------ */
/* Goals                                                              */
/* ------------------------------------------------------------------ */
export const GOAL_STATUSES = ['active', 'completed', 'paused'];
export const GOAL_PROGRESS_MODES = ['manual', 'habits'];
/* ------------------------------------------------------------------ */
/* XP ledger                                                          */
/* ------------------------------------------------------------------ */
export const XP_EVENT_KINDS = [
    'habit',
    'perfect_day',
    'perfect_week',
    'perfect_month',
    'goal',
];
export const THEMES = ['dark', 'light', 'system'];
export const MOTION_MODES = ['system', 'reduced', 'full'];
export const MOMENTUM_STATES = [
    'falling',
    'low',
    'stable',
    'strong',
    'unstoppable',
];
//# sourceMappingURL=index.js.map