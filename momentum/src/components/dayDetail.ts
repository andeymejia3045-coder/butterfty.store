/**
 * Day detail sheet: everything that happened on one day, and the ability to
 * log habits retroactively (an honest tracker has to let you fix yesterday).
 */

import type { LocalDate } from '../types/index.js';
import { h } from '../utils/dom.js';
import { formatDayHeader, relativeDayLabel } from '../utils/date.js';
import { formatNumber, formatPercent } from '../utils/format.js';
import { progressRing } from '../lib/charts.js';
import { useCategories, useHabits, useJournal, useProgress } from '../hooks/index.js';
import { openSheet } from './sheet.js';
import { runHabitAction } from './habitActions.js';
import { autoSaveTextarea, moodPicker } from './journalSheet.js';
import { barList, divider, pill, statTile } from './ui.js';
import { icon } from '../lib/icons.js';

export function openDayDetail(date: LocalDate): void {
  const progress = useProgress();
  const habits = useHabits();
  const categories = useCategories();
  const journal = useJournal();

  const dayProgress = progress.dayProgress(date);
  const scheduled = habits.forDate(date);
  const entry = journal.entry(date);
  const isFuture = date > progress.today;

  openSheet({
    title: relativeDayLabel(date, progress.today),
    subtitle: formatDayHeader(date),
    size: 'tall',
    build: () => {
      const body = h('div', { class: 'form' });

      body.appendChild(
        h(
          'div',
          { class: 'day-detail__hero' },
          h(
            'div',
            { class: 'day-detail__ring' },
            progressRing({
              value: dayProgress.lifeScore,
              size: 108,
              thickness: 9,
              animate: false,
            }),
            h(
              'div',
              { class: 'day-detail__ring-center' },
              h('span', {
                class: 'day-detail__score',
                text: String(dayProgress.lifeScore),
              }),
              h('span', { class: 'day-detail__score-label', text: 'SCORE' }),
            ),
          ),
          h(
            'div',
            { class: 'day-detail__stats' },
            statTile({
              label: 'COMPLETED',
              value: `${dayProgress.completed}/${dayProgress.scheduled}`,
              hint: dayProgress.scheduled > 0 ? formatPercent(dayProgress.rate) : '—',
            }),
            statTile({
              label: 'XP',
              value: `+${formatNumber(dayProgress.xp)}`,
            }),
          ),
        ),
      );

      if (dayProgress.perfect) {
        body.appendChild(
          h(
            'div',
            { class: 'day-detail__badges' },
            pill('PERFECT DAY', 'var(--positive)'),
          ),
        );
      } else if (dayProgress.successful) {
        body.appendChild(
          h(
            'div',
            { class: 'day-detail__badges' },
            pill('SUCCESSFUL DAY', 'var(--accent)'),
          ),
        );
      }

      /* Categories ---------------------------------------------- */
      if (dayProgress.perCategory.length > 0) {
        body.appendChild(
          h(
            'div',
            { class: 'field' },
            h('span', { class: 'field__label', text: 'Categories' }),
            barList(
              dayProgress.perCategory.map((row) => {
                const category = categories.byId(row.categoryId);
                return {
                  label: `${category?.icon ?? '•'} ${category?.name ?? 'Unknown'}`,
                  value: row.score / 100,
                  color: category?.color,
                  meta: `${row.completed}/${row.scheduled}`,
                };
              }),
            ),
          ),
        );
      }

      body.appendChild(divider());

      /* Habits -------------------------------------------------- */
      if (scheduled.length === 0) {
        body.appendChild(
          h('p', { class: 'muted-text', text: 'No habits were scheduled on this day.' }),
        );
      } else {
        const list = h('div', { class: 'action-stack' });
        for (const habit of scheduled) {
          const done = progress.engine.isDone(habit.id, date);
          const value = progress.engine.valueFor(habit.id, date);
          const note = progress.engine.noteFor(habit.id, date);
          const accent = categories.byId(habit.categoryId)?.color ?? 'var(--accent)';

          list.appendChild(
            h(
              'button',
              {
                class: `day-habit${done ? ' is-done' : ''}`,
                attrs: {
                  type: 'button',
                  disabled: isFuture,
                  'aria-pressed': done ? 'true' : 'false',
                },
                style: { '--habit-accent': accent } as Partial<CSSStyleDeclaration>,
                on: {
                  click: (event) => {
                    const element = event.currentTarget as HTMLElement;
                    const rect = element.getBoundingClientRect();
                    void runHabitAction(() => habits.toggle(habit.id, date), {
                      habitName: habit.name,
                      rect,
                      wasCompleted: done,
                    }).then(() => {
                      element.classList.toggle('is-done', !done);
                      element.setAttribute('aria-pressed', done ? 'false' : 'true');
                    });
                  },
                },
              },
              h('span', { class: 'day-habit__icon', text: habit.icon }),
              h(
                'span',
                { class: 'day-habit__text' },
                h('span', { class: 'day-habit__name', text: habit.name }),
                h('span', {
                  class: 'day-habit__meta',
                  text:
                    habit.type === 'boolean'
                      ? done
                        ? 'Completed'
                        : 'Not completed'
                      : `${value} / ${habit.target} ${habit.unit}`.trim(),
                }),
                note.trim() !== ''
                  ? h('span', { class: 'day-habit__note', text: note })
                  : null,
              ),
              h(
                'span',
                { class: 'day-habit__check' },
                icon('check', { size: 18, strokeWidth: 2.6 }),
              ),
            ),
          );
        }
        body.appendChild(
          h(
            'div',
            { class: 'field' },
            h('span', {
              class: 'field__label',
              text: isFuture ? 'Scheduled habits' : 'Habits (tap to toggle)',
            }),
            list,
          ),
        );
      }

      if (isFuture) return body;

      body.appendChild(divider());

      /* Journal ------------------------------------------------- */
      body.appendChild(
        h(
          'div',
          { class: 'field' },
          h('span', { class: 'field__label', text: 'Mood' }),
          moodPicker(date, entry?.mood ?? null),
        ),
      );

      const journalArea = autoSaveTextarea(
        entry?.journal ?? '',
        'One sentence about this day…',
        (text) => void journal.setJournal(date, text),
      );
      journalArea.id = 'day-journal';
      body.appendChild(
        h(
          'div',
          { class: 'field' },
          h('label', {
            class: 'field__label',
            text: 'Journal',
            attrs: { for: 'day-journal' },
          }),
          journalArea,
        ),
      );

      const learnedArea = autoSaveTextarea(
        entry?.learned ?? '',
        'Optional…',
        (text) => void journal.setLearned(date, text),
        2,
      );
      learnedArea.id = 'day-learned';
      body.appendChild(
        h(
          'div',
          { class: 'field' },
          h('label', {
            class: 'field__label',
            text: 'What did you learn?',
            attrs: { for: 'day-learned' },
          }),
          learnedArea,
        ),
      );

      return body;
    },
  });
}
