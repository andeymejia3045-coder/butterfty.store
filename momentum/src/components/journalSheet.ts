/**
 * Journal + mood editor. Used by Quick Add, the evening review and the
 * calendar day detail. Everything autosaves — there is no Save button.
 */

import type { LocalDate, Mood } from '../types/index.js';
import { h } from '../utils/dom.js';
import { relativeDayLabel, todayKey } from '../utils/date.js';
import { useJournal, useProgress } from '../hooks/index.js';
import { openSheet } from './sheet.js';
import { feedback } from '../utils/feedback.js';

export const MOOD_GLYPH: Record<Mood, string> = {
  1: '😫',
  2: '😕',
  3: '😐',
  4: '🙂',
  5: '🔥',
};

export const MOOD_LABEL: Record<Mood, string> = {
  1: 'Awful',
  2: 'Rough',
  3: 'Neutral',
  4: 'Good',
  5: 'Excellent',
};

const MOODS: Mood[] = [1, 2, 3, 4, 5];

/** Mood row that can be embedded anywhere (Today, calendar, sheet). */
export function moodPicker(date: LocalDate, current: Mood | null): HTMLElement {
  const journal = useJournal();
  const row = h('div', {
    class: 'mood-row',
    attrs: { role: 'group', 'aria-label': 'How was your day' },
  });

  for (const mood of MOODS) {
    const active = current === mood;
    row.appendChild(
      h(
        'button',
        {
          class: `mood${active ? ' is-active' : ''}`,
          attrs: {
            type: 'button',
            'aria-pressed': active ? 'true' : 'false',
            'aria-label': MOOD_LABEL[mood],
            title: MOOD_LABEL[mood],
          },
          on: {
            click: () => {
              feedback('tap');
              void journal.setMood(date, active ? null : mood);
            },
          },
        },
        MOOD_GLYPH[mood],
      ),
    );
  }
  return row;
}

/** Autosaving textarea used by the journal fields. */
export function autoSaveTextarea(
  value: string,
  placeholder: string,
  save: (text: string) => void,
  rows = 3,
): HTMLTextAreaElement {
  const area = h('textarea', {
    class: 'input input--area',
    attrs: { rows: String(rows), maxlength: '1000', placeholder },
    props: { value },
  });
  let timer: number | null = null;
  const commit = (): void => save(area.value);
  area.addEventListener('input', () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(commit, 700);
  });
  area.addEventListener('blur', () => {
    if (timer !== null) window.clearTimeout(timer);
    commit();
  });
  return area;
}

export function openJournalSheet(date: LocalDate = todayKey()): void {
  const journal = useJournal();
  const progress = useProgress();

  openSheet({
    title: 'Daily journal',
    subtitle: relativeDayLabel(date, progress.today),
    build: () => {
      const entry = journal.entry(date);
      const body = h('div', { class: 'form' });

      body.appendChild(
        h(
          'div',
          { class: 'field' },
          h('span', { class: 'field__label', text: 'How was your day?' }),
          moodPicker(date, entry?.mood ?? null),
        ),
      );

      const journalArea = autoSaveTextarea(
        entry?.journal ?? '',
        'One sentence about today…',
        (text) => void journal.setJournal(date, text),
      );
      journalArea.id = 'journal-text';
      body.appendChild(
        h(
          'div',
          { class: 'field' },
          h('label', {
            class: 'field__label',
            text: 'Today',
            attrs: { for: 'journal-text' },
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
      learnedArea.id = 'journal-learned';
      body.appendChild(
        h(
          'div',
          { class: 'field' },
          h('label', {
            class: 'field__label',
            text: 'What did you learn today?',
            attrs: { for: 'journal-learned' },
          }),
          learnedArea,
        ),
      );

      body.appendChild(h('p', { class: 'field__hint', text: 'Saved automatically.' }));
      return body;
    },
  });
}
