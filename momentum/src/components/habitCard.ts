/**
 * Habit card — the most-touched surface in the app.
 *
 * Supports all four habit types with a single layout:
 *  boolean            → one large check control
 *  count / duration   → − / + stepper plus the check control
 *  number             → free numeric entry plus the stepper
 *
 * Touch targets are 44px or larger and the check control sits on the right,
 * inside comfortable thumb reach.
 */

import type { Category, Habit, LocalDate } from '../types/index.js';
import { h } from '../utils/dom.js';
import { icon } from '../lib/icons.js';
import { clamp01, formatProgressLabel, formatValue } from '../utils/format.js';
import { progressBar } from './ui.js';

export interface HabitCardOptions {
  habit: Habit;
  category: Category | undefined;
  date: LocalDate;
  value: number;
  completed: boolean;
  streak: number;
  /** Completed days this week — only shown for "X times per week" habits. */
  weeklyDone: number | null;
  note: string;
  isTopPriority: boolean;
  onToggle: (element: HTMLElement) => void;
  onStep: (delta: number, element: HTMLElement) => void;
  onSetValue: (value: number) => void;
  onOpenDetails: () => void;
}

/**
 * Sensible increment for the stepper, per habit type.
 * Large targets step in tenths so reaching the goal never needs dozens of taps
 * (8 glasses steps by 1, 50 reps steps by 5, 10,000 steps steps by 1,000).
 */
export function stepSize(habit: Habit): number {
  const target = Math.max(1, habit.target);
  if (habit.type === 'count') return target >= 20 ? Math.round(target / 10) : 1;
  if (habit.type === 'duration') return target >= 60 ? 15 : 5;
  if (habit.type === 'number') return Math.max(1, Math.round(target / 10));
  return 1;
}

export function habitCard(options: HabitCardOptions): HTMLElement {
  const { habit, category, completed, value } = options;
  const target = habit.type === 'boolean' ? 1 : Math.max(1, habit.target);
  const ratio = clamp01(value / target);
  const measurable = habit.type !== 'boolean';
  const accent = category?.color ?? 'var(--accent)';

  const checkButton = h(
    'button',
    {
      class: `habit__check${completed ? ' is-done' : ''}`,
      attrs: {
        type: 'button',
        'aria-pressed': completed ? 'true' : 'false',
        'aria-label': completed
          ? `Mark ${habit.name} as not done`
          : `Mark ${habit.name} as done`,
      },
      on: {
        click: (event) => {
          const element = event.currentTarget as HTMLElement;
          element.classList.add('is-pressed');
          window.setTimeout(() => element.classList.remove('is-pressed'), 220);
          options.onToggle(element);
        },
      },
    },
    icon('check', { size: 22, strokeWidth: 2.6 }),
  );

  const meta: Node[] = [];
  if (category) {
    meta.push(
      h('span', {
        class: 'habit__category',
        text: category.name,
        style: { color: accent },
      }),
    );
  }
  if (options.streak > 0) {
    meta.push(
      h(
        'span',
        { class: 'habit__streak' },
        icon('flame', { size: 13, filled: true }),
        h('span', { text: `${options.streak}` }),
      ),
    );
  }
  if (options.weeklyDone !== null) {
    meta.push(
      h('span', {
        class: 'habit__weekly',
        text: `${options.weeklyDone}/${habit.frequency.timesPerWeek} this week`,
      }),
    );
  }
  if (options.note.trim() !== '') {
    meta.push(
      h(
        'span',
        { class: 'habit__note-flag', attrs: { title: options.note } },
        icon('book', { size: 12 }),
        h('span', { text: 'Note' }),
      ),
    );
  }

  const stepper = measurable
    ? h(
        'div',
        { class: 'habit__stepper' },
        h(
          'button',
          {
            class: 'step-btn',
            attrs: {
              type: 'button',
              'aria-label': `Decrease ${habit.name}`,
              disabled: value <= 0,
            },
            on: {
              click: (event) =>
                options.onStep(-stepSize(habit), event.currentTarget as HTMLElement),
            },
          },
          icon('minus', { size: 18, strokeWidth: 2.4 }),
        ),
        habit.type === 'number'
          ? h('input', {
              class: 'habit__number',
              attrs: {
                type: 'number',
                min: '0',
                inputmode: 'numeric',
                'aria-label': `${habit.name} value`,
              },
              props: { value: String(Math.round(value)) },
              on: {
                change: (event) => {
                  const input = event.currentTarget as HTMLInputElement;
                  const parsed = Number(input.value);
                  options.onSetValue(Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
                },
              },
            })
          : h('span', {
              class: 'habit__count',
              text: `${formatValue(value)} / ${formatValue(target)}`,
            }),
        h(
          'button',
          {
            class: 'step-btn',
            attrs: { type: 'button', 'aria-label': `Increase ${habit.name}` },
            on: {
              click: (event) =>
                options.onStep(stepSize(habit), event.currentTarget as HTMLElement),
            },
          },
          icon('plus', { size: 18, strokeWidth: 2.4 }),
        ),
        habit.type === 'number'
          ? h('span', {
              class: 'habit__unit',
              text: `/ ${formatValue(target)} ${habit.unit}`.trim(),
            })
          : habit.unit
            ? h('span', { class: 'habit__unit', text: habit.unit })
            : null,
      )
    : null;

  return h(
    'article',
    {
      class: `habit${completed ? ' is-done' : ''}${options.isTopPriority ? ' is-priority' : ''}`,
      style: { '--habit-accent': accent } as Partial<CSSStyleDeclaration>,
      dataset: { habitId: habit.id },
    },
    h(
      'div',
      { class: 'habit__main' },
      h('span', { class: 'habit__icon', text: habit.icon, aria: { hidden: 'true' } }),
      h(
        'div',
        { class: 'habit__text' },
        h(
          'div',
          { class: 'habit__title-row' },
          options.isTopPriority
            ? h(
                'span',
                { class: 'habit__priority-flag', attrs: { title: 'Top priority' } },
                icon('star', { size: 12, filled: true }),
              )
            : null,
          h('h3', { class: 'habit__name', text: habit.name }),
        ),
        meta.length > 0 ? h('div', { class: 'habit__meta' }, ...meta) : null,
      ),
      h(
        'div',
        { class: 'habit__actions' },
        h(
          'button',
          {
            class: 'icon-btn icon-btn--quiet habit__more',
            attrs: { type: 'button', 'aria-label': `Options for ${habit.name}` },
            on: { click: () => options.onOpenDetails() },
          },
          icon('more', { size: 18, filled: true }),
        ),
        checkButton,
      ),
    ),
    measurable
      ? h(
          'div',
          { class: 'habit__progress' },
          progressBar(ratio, { color: accent, height: 6 }),
          h('span', {
            class: 'habit__progress-label',
            text: formatProgressLabel(value, target, habit.unit),
          }),
        )
      : null,
    stepper,
  );
}
