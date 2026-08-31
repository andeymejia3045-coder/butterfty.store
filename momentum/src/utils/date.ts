/**
 * Centralised date handling.
 *
 * RULE: a "day" in Momentum is always a *local* calendar day encoded as
 * "YYYY-MM-DD". We never call `toISOString()` to derive a day key, because
 * that converts to UTC and can silently shift the date by one.
 * Every conversion below goes through the local constructor
 * `new Date(year, monthIndex, day)`.
 */

import type { LocalDate, Timestamp, WeekStart } from '../types/index.js';

const KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

/** Current instant as an ISO-8601 string (for audit fields only). */
export function nowTimestamp(): Timestamp {
  return new Date().toISOString();
}

/** Local day key for a `Date`. */
export function toKey(date: Date): LocalDate {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Today's local day key. */
export function todayKey(): LocalDate {
  return toKey(new Date());
}

export function isValidKey(key: string): boolean {
  if (!KEY_PATTERN.test(key)) return false;
  const parts = key.split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  const probe = new Date(y, m - 1, d);
  return probe.getFullYear() === y && probe.getMonth() === m - 1 && probe.getDate() === d;
}

/** Local `Date` at midnight for a day key. Throws on malformed input. */
export function fromKey(key: LocalDate): Date {
  if (!KEY_PATTERN.test(key)) {
    throw new Error(`Invalid local date key: "${key}"`);
  }
  const parts = key.split('-');
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

/** Shift a day key by whole days (negative goes back). */
export function addDays(key: LocalDate, amount: number): LocalDate {
  const d = fromKey(key);
  d.setDate(d.getDate() + amount);
  return toKey(d);
}

export function addMonths(key: LocalDate, amount: number): LocalDate {
  const d = fromKey(key);
  const targetDay = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + amount);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(targetDay, lastDay));
  return toKey(d);
}

/** Whole days from `a` to `b` (b − a). Immune to DST because we compare noon. */
export function diffDays(a: LocalDate, b: LocalDate): number {
  const da = fromKey(a);
  const db = fromKey(b);
  da.setHours(12, 0, 0, 0);
  db.setHours(12, 0, 0, 0);
  return Math.round((db.getTime() - da.getTime()) / 86_400_000);
}

/** -1 | 0 | 1 */
export function compareKeys(a: LocalDate, b: LocalDate): number {
  return a === b ? 0 : a < b ? -1 : 1;
}

export function minKey(a: LocalDate, b: LocalDate): LocalDate {
  return a <= b ? a : b;
}

export function maxKey(a: LocalDate, b: LocalDate): LocalDate {
  return a >= b ? a : b;
}

/** Sunday-based weekday index (0–6). */
export function weekdayOf(key: LocalDate): number {
  return fromKey(key).getDay();
}

export function startOfWeek(key: LocalDate, weekStart: WeekStart): LocalDate {
  const wd = weekdayOf(key);
  const back = (wd - weekStart + 7) % 7;
  return addDays(key, -back);
}

export function endOfWeek(key: LocalDate, weekStart: WeekStart): LocalDate {
  return addDays(startOfWeek(key, weekStart), 6);
}

export function startOfMonth(key: LocalDate): LocalDate {
  const d = fromKey(key);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`;
}

export function endOfMonth(key: LocalDate): LocalDate {
  const d = fromKey(key);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return toKey(last);
}

export function daysInMonth(key: LocalDate): number {
  const d = fromKey(key);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

/** "YYYY-MM" */
export function monthKey(key: LocalDate): string {
  return key.slice(0, 7);
}

/** Inclusive list of day keys from `from` to `to`. Empty when reversed. */
export function rangeKeys(from: LocalDate, to: LocalDate): LocalDate[] {
  const out: LocalDate[] = [];
  const total = diffDays(from, to);
  if (total < 0) return out;
  let cursor = from;
  for (let i = 0; i <= total; i += 1) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return out;
}

/** The `count` days ending on `end` (inclusive), chronological order. */
export function lastNDays(end: LocalDate, count: number): LocalDate[] {
  if (count <= 0) return [];
  return rangeKeys(addDays(end, -(count - 1)), end);
}

/** Seven day keys of the week containing `key`. */
export function weekDays(key: LocalDate, weekStart: WeekStart): LocalDate[] {
  const start = startOfWeek(key, weekStart);
  return rangeKeys(start, addDays(start, 6));
}

/* ------------------------------------------------------------------ */
/* Labels                                                             */
/* ------------------------------------------------------------------ */

const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** Single letters used by the compact weekly view. */
const WEEKDAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function at<T>(arr: readonly T[], i: number, fallback: T): T {
  const v = arr[i];
  return v === undefined ? fallback : v;
}

export function weekdayLong(index: number): string {
  return at(WEEKDAY_LONG, index, 'Sunday');
}

export function weekdayShort(index: number): string {
  return at(WEEKDAY_SHORT, index, 'Sun');
}

export function weekdayLetter(index: number): string {
  return at(WEEKDAY_LETTER, index, 'S');
}

export function monthLong(index: number): string {
  return at(MONTH_LONG, index, 'January');
}

export function monthShort(index: number): string {
  return at(MONTH_SHORT, index, 'Jan');
}

/** "Monday, 31 August" — used in the Today header. */
export function formatDayHeader(key: LocalDate): string {
  const d = fromKey(key);
  return `${weekdayLong(d.getDay())}, ${d.getDate()} ${monthLong(d.getMonth())}`;
}

/** "31 Aug 2026" */
export function formatMedium(key: LocalDate): string {
  const d = fromKey(key);
  return `${d.getDate()} ${monthShort(d.getMonth())} ${d.getFullYear()}`;
}

/** "Aug 2026" */
export function formatMonthYear(key: LocalDate): string {
  const d = fromKey(key);
  return `${monthLong(d.getMonth())} ${d.getFullYear()}`;
}

/** "31 Aug" */
export function formatShort(key: LocalDate): string {
  const d = fromKey(key);
  return `${d.getDate()} ${monthShort(d.getMonth())}`;
}

/** Human relative label used in the calendar / review headers. */
export function relativeDayLabel(key: LocalDate, today: LocalDate): string {
  const delta = diffDays(today, key);
  if (delta === 0) return 'Today';
  if (delta === -1) return 'Yesterday';
  if (delta === 1) return 'Tomorrow';
  return formatMedium(key);
}

export const DAY_PART = ['morning', 'afternoon', 'evening'] as const;
export type DayPart = (typeof DAY_PART)[number];

/** Local hour → part of day. Evening starts at 18:00. */
export function dayPartForHour(hour: number): DayPart {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

export function greetingForHour(hour: number): string {
  const part = dayPartForHour(hour);
  if (part === 'morning') return 'Good morning';
  if (part === 'afternoon') return 'Good afternoon';
  return 'Good evening';
}

/** "07:30" → "7:30 AM". Returns "" for null. */
export function formatTime(hhmm: string | null): string {
  if (!hhmm) return '';
  const parts = hhmm.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '';
  const suffix = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad2(m)} ${suffix}`;
}
