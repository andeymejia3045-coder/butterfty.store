/**
 * XP, levels, ranks and one-time bonuses.
 *
 * LEVEL CURVE
 * -----------
 *   The XP needed to go from level n to n+1 is  500 + 100·(n−1).
 *   Cumulative XP required to *reach* level n is therefore
 *
 *       T(n) = 500·(n−1) + 50·(n−1)·(n−2) = 50·(n−1)·(n+8)
 *
 *   T(1)=0, T(2)=500, T(3)=1100, T(4)=1800, T(5)=2600 …
 *
 *   Inverting the quadratic gives a closed-form level, so no table of
 *   hardcoded levels is needed and the curve never runs out:
 *
 *       level(xp) = floor( (−7 + sqrt(81 + 2·xp/25)) / 2 ),  minimum 1
 */

import type {
  BonusKind,
  DayProgress,
  LevelInfo,
  LocalDate,
  RankInfo,
  XpEventKind,
} from '../../types/index.js';
import { addDays } from '../../utils/date.js';
import { clamp01 } from '../../utils/format.js';
import type { CalcContext } from './context.js';

/** Cumulative XP required to reach `level`. */
export function totalXpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return 50 * (n - 1) * (n + 8);
}

export function calculateLevel(totalXp: number): LevelInfo {
  const xp = Number.isFinite(totalXp) && totalXp > 0 ? Math.floor(totalXp) : 0;
  const raw = Math.floor((-7 + Math.sqrt(81 + (2 * xp) / 25)) / 2);
  const level = Math.max(1, raw);

  const levelStartXp = totalXpForLevel(level);
  const nextLevelXp = totalXpForLevel(level + 1);
  const xpForNextLevel = nextLevelXp - levelStartXp;
  const xpInLevel = xp - levelStartXp;

  return {
    level,
    totalXp: xp,
    xpInLevel,
    xpForNextLevel,
    levelStartXp,
    progress: xpForNextLevel > 0 ? clamp01(xpInLevel / xpForNextLevel) : 0,
  };
}

/* ------------------------------------------------------------------ */
/* Ranks — motivational only, they never feed a calculation.          */
/* ------------------------------------------------------------------ */

interface RankDefinition {
  name: string;
  minLevel: number;
}

const RANKS: readonly RankDefinition[] = [
  { name: 'Rookie', minLevel: 1 },
  { name: 'Focused', minLevel: 5 },
  { name: 'Disciplined', minLevel: 10 },
  { name: 'Relentless', minLevel: 18 },
  { name: 'Elite', minLevel: 28 },
  { name: 'Machine', minLevel: 40 },
  { name: 'Unstoppable', minLevel: 55 },
];

export function calculateRank(level: number): RankInfo {
  let index = 0;
  for (let i = 0; i < RANKS.length; i += 1) {
    const rank = RANKS[i];
    if (rank && level >= rank.minLevel) index = i;
  }
  const current = RANKS[index] ?? { name: 'Rookie', minLevel: 1 };
  const upcoming = RANKS[index + 1];
  return {
    name: current.name,
    minLevel: current.minLevel,
    next: upcoming ? upcoming.name : null,
    nextAtLevel: upcoming ? upcoming.minLevel : null,
  };
}

export function allRanks(): readonly RankDefinition[] {
  return RANKS;
}

/* ------------------------------------------------------------------ */
/* Bonuses                                                            */
/* ------------------------------------------------------------------ */

export const BONUS_XP: Record<BonusKind, number> = {
  perfect_day: 50,
  perfect_week: 200,
  perfect_month: 1000,
};

export const BONUS_LABEL: Record<BonusKind, string> = {
  perfect_day: 'Perfect Day',
  perfect_week: '7 Perfect Days',
  perfect_month: '30 Perfect Days',
};

export interface PendingBonus {
  kind: BonusKind;
  eventKind: XpEventKind;
  amount: number;
  label: string;
}

/** Length of the run of consecutive perfect days ending on `date`. */
export function perfectRunLength(
  ctx: CalcContext,
  dayProgress: (date: LocalDate) => DayProgress,
  date: LocalDate,
): number {
  let cursor = date;
  let run = 0;
  for (let guard = 0; guard < 400; guard += 1) {
    if (cursor < ctx.earliest) break;
    const progress = dayProgress(cursor);
    if (progress.scheduled === 0) break;
    if (!progress.perfect) break;
    run += 1;
    cursor = addDays(cursor, -1);
  }
  return run;
}

/**
 * Which bonuses `date` has earned but not yet been paid.
 *
 * `awarded` is the list stored on the day's DailyEntry, which is why a bonus
 * can never be granted twice — not on re-render, not after an undo/redo, and
 * not after an import.
 */
export function evaluateBonuses(
  ctx: CalcContext,
  dayProgress: (date: LocalDate) => DayProgress,
  date: LocalDate,
  awarded: readonly BonusKind[],
): PendingBonus[] {
  const progress = dayProgress(date);
  if (!progress.perfect) return [];

  const pending: PendingBonus[] = [];
  const push = (kind: BonusKind, eventKind: XpEventKind): void => {
    if (awarded.includes(kind)) return;
    pending.push({
      kind,
      eventKind,
      amount: BONUS_XP[kind],
      label: BONUS_LABEL[kind],
    });
  };

  push('perfect_day', 'perfect_day');

  const run = perfectRunLength(ctx, dayProgress, date);
  if (run > 0 && run % 7 === 0) push('perfect_week', 'perfect_week');
  if (run > 0 && run % 30 === 0) push('perfect_month', 'perfect_month');

  return pending;
}
