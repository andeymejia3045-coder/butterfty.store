/**
 * Create / edit habit form. Every field in the product spec is present and
 * editable, and editing an existing habit preserves its history.
 */

import type {
  Difficulty,
  Frequency,
  Habit,
  HabitType,
  LocalDate,
} from '../types/index.js';
import { DIFFICULTIES } from '../types/index.js';
import { h } from '../utils/dom.js';
import { todayKey, weekdayShort } from '../utils/date.js';
import { clamp } from '../utils/format.js';
import { DIFFICULTY_LABEL, suggestedXp } from '../lib/calc/schedule.js';
import { HABIT_EMOJI } from '../data/emoji.js';
import { useCategories, useHabits, useSettings } from '../hooks/index.js';
import type { HabitDraft } from '../state/store.js';
import { labeledInput, segmented } from './ui.js';
import { openSheet } from './sheet.js';
import { showError, showToast } from './toast.js';
import { feedback } from '../utils/feedback.js';

const TYPE_OPTIONS: { value: HabitType; label: string }[] = [
  { value: 'boolean', label: 'Done / Not' },
  { value: 'count', label: 'Count' },
  { value: 'duration', label: 'Duration' },
  { value: 'number', label: 'Number' },
];

const TYPE_HINT: Record<HabitType, string> = {
  boolean: 'A simple yes or no, like "Meditate".',
  count: 'Counts repetitions, like 8 glasses of water.',
  duration: 'Tracks minutes, like "Read 30 minutes".',
  number: 'Any measurable value, like 10,000 steps.',
};

const DEFAULT_UNIT: Record<HabitType, string> = {
  boolean: '',
  count: 'times',
  duration: 'min',
  number: '',
};

export interface HabitFormOptions {
  /** Omit to create a new habit. */
  habit?: Habit;
  onSaved?: (habitId: string) => void;
}

export function openHabitForm(options: HabitFormOptions = {}): void {
  const habits = useHabits();
  const categories = useCategories();
  const { settings } = useSettings();
  const editing = options.habit;

  if (categories.all.length === 0) {
    showError('Create a category first.');
    return;
  }

  const draft: HabitDraft = editing
    ? {
        name: editing.name,
        icon: editing.icon,
        categoryId: editing.categoryId,
        type: editing.type,
        target: editing.target,
        unit: editing.unit,
        difficulty: editing.difficulty,
        xp: editing.xp,
        frequency: {
          kind: editing.frequency.kind,
          days: [...editing.frequency.days],
          timesPerWeek: editing.frequency.timesPerWeek,
        },
        reminder: editing.reminder,
        startDate: editing.startDate,
        notes: editing.notes,
      }
    : {
        name: '',
        icon: '✅',
        categoryId: categories.all[0]?.id ?? '',
        type: 'boolean',
        target: 1,
        unit: '',
        difficulty: 'normal',
        xp: suggestedXp('normal'),
        frequency: { kind: 'daily', days: [1, 2, 3, 4, 5], timesPerWeek: 3 },
        reminder: settings.defaultReminder,
        startDate: todayKey(),
        notes: '',
      };

  /** True while the XP field still mirrors the difficulty suggestion. */
  let xpFollowsDifficulty = !editing || editing.xp === suggestedXp(editing.difficulty);

  const sheet = openSheet({
    title: editing ? 'Edit habit' : 'New habit',
    subtitle: editing ? editing.name : 'Every field can be changed later.',
    size: 'tall',
    build: (handle) => buildForm(handle),
    footer: (handle) =>
      h(
        'div',
        { class: 'dialog__actions' },
        h(
          'button',
          {
            class: 'btn btn--ghost',
            attrs: { type: 'button' },
            on: { click: () => handle.close() },
          },
          'Cancel',
        ),
        h(
          'button',
          {
            class: 'btn btn--primary',
            attrs: { type: 'button' },
            on: { click: () => void save(handle.close) },
          },
          editing ? 'Save changes' : 'Create habit',
        ),
      ),
  });

  void sheet;

  function buildForm(handle: { close: () => void }): Node {
    void handle;
    const form = h('div', { class: 'form' });

    /* Name + icon ------------------------------------------------ */
    const nameInput = h('input', {
      class: 'input',
      attrs: {
        type: 'text',
        maxlength: '60',
        placeholder: 'e.g. Workout',
        autocomplete: 'off',
        enterkeyhint: 'done',
      },
      props: { value: draft.name },
      on: {
        input: (event) => {
          draft.name = (event.currentTarget as HTMLInputElement).value;
        },
      },
    });

    const iconPreview = h('span', { class: 'icon-picker__current', text: draft.icon });
    const iconGrid = h(
      'div',
      { class: 'icon-picker__grid' },
      ...HABIT_EMOJI.map((glyph) =>
        h(
          'button',
          {
            class: `icon-picker__option${glyph === draft.icon ? ' is-active' : ''}`,
            attrs: { type: 'button', 'aria-label': `Icon ${glyph}` },
            on: {
              click: (event) => {
                draft.icon = glyph;
                iconPreview.textContent = glyph;
                for (const node of iconGrid.querySelectorAll('.icon-picker__option')) {
                  node.classList.remove('is-active');
                }
                (event.currentTarget as HTMLElement).classList.add('is-active');
              },
            },
          },
          glyph,
        ),
      ),
    );

    form.appendChild(labeledInput('habit-name', 'Habit name', nameInput));
    form.appendChild(
      h(
        'div',
        { class: 'field' },
        h(
          'div',
          { class: 'field__label-row' },
          h('span', { class: 'field__label', text: 'Icon' }),
          iconPreview,
        ),
        h('div', { class: 'icon-picker' }, iconGrid),
      ),
    );

    /* Category --------------------------------------------------- */
    const categoryRow = h(
      'div',
      { class: 'chip-row' },
      ...categories.all.map((category) =>
        h(
          'button',
          {
            class: `chip${category.id === draft.categoryId ? ' is-active' : ''}`,
            attrs: { type: 'button' },
            style: { '--chip-color': category.color } as Partial<CSSStyleDeclaration>,
            on: {
              click: (event) => {
                draft.categoryId = category.id;
                for (const node of categoryRow.querySelectorAll('.chip')) {
                  node.classList.remove('is-active');
                }
                (event.currentTarget as HTMLElement).classList.add('is-active');
              },
            },
          },
          h('span', { text: category.icon }),
          h('span', { text: category.name }),
        ),
      ),
    );
    form.appendChild(
      h(
        'div',
        { class: 'field' },
        h('span', { class: 'field__label', text: 'Category' }),
        categoryRow,
      ),
    );

    /* Type + target ---------------------------------------------- */
    const typeHint = h('p', { class: 'field__hint', text: TYPE_HINT[draft.type] });
    const targetHost = h('div', { class: 'field-group' });

    const renderTarget = (): void => {
      targetHost.replaceChildren();
      if (draft.type === 'boolean') return;

      const targetInput = h('input', {
        class: 'input',
        attrs: { type: 'number', min: '1', step: '1', inputmode: 'numeric' },
        props: { value: String(draft.target) },
        on: {
          input: (event) => {
            const parsed = Number((event.currentTarget as HTMLInputElement).value);
            draft.target = Number.isFinite(parsed) ? Math.max(1, Math.round(parsed)) : 1;
          },
        },
      });
      const unitInput = h('input', {
        class: 'input',
        attrs: { type: 'text', maxlength: '12', placeholder: DEFAULT_UNIT[draft.type] },
        props: { value: draft.unit },
        on: {
          input: (event) => {
            draft.unit = (event.currentTarget as HTMLInputElement).value;
          },
        },
      });
      targetHost.appendChild(
        h(
          'div',
          { class: 'grid-2' },
          labeledInput('habit-target', 'Target', targetInput),
          labeledInput('habit-unit', 'Unit', unitInput),
        ),
      );
    };

    const typeControl = h('div', { class: 'field' });
    const renderTypeControl = (): void => {
      typeControl.replaceChildren(
        h('span', { class: 'field__label', text: 'Habit type' }),
        segmented(
          TYPE_OPTIONS,
          draft.type,
          (value) => {
            draft.type = value;
            if (draft.unit === '' || Object.values(DEFAULT_UNIT).includes(draft.unit)) {
              draft.unit = DEFAULT_UNIT[value];
            }
            if (value === 'boolean') draft.target = 1;
            else if (draft.target <= 1) draft.target = value === 'duration' ? 20 : 8;
            typeHint.textContent = TYPE_HINT[value];
            renderTypeControl();
            renderTarget();
          },
          'Habit type',
        ),
        typeHint,
      );
    };
    renderTypeControl();
    renderTarget();
    form.appendChild(typeControl);
    form.appendChild(targetHost);

    /* Difficulty + XP -------------------------------------------- */
    const xpInput = h('input', {
      class: 'input',
      attrs: { type: 'number', min: '1', max: '500', step: '1', inputmode: 'numeric' },
      props: { value: String(draft.xp) },
      on: {
        input: (event) => {
          const parsed = Number((event.currentTarget as HTMLInputElement).value);
          draft.xp = Number.isFinite(parsed) ? clamp(Math.round(parsed), 1, 500) : 20;
          xpFollowsDifficulty = draft.xp === suggestedXp(draft.difficulty);
        },
      },
    });

    const difficultyControl = h('div', { class: 'field' });
    const renderDifficulty = (): void => {
      difficultyControl.replaceChildren(
        h('span', { class: 'field__label', text: 'Difficulty' }),
        segmented(
          DIFFICULTIES.map((value: Difficulty) => ({
            value,
            label: DIFFICULTY_LABEL[value],
          })),
          draft.difficulty,
          (value) => {
            draft.difficulty = value;
            if (xpFollowsDifficulty) {
              draft.xp = suggestedXp(value);
              xpInput.value = String(draft.xp);
            }
            renderDifficulty();
          },
          'Difficulty',
        ),
      );
    };
    renderDifficulty();
    form.appendChild(difficultyControl);
    form.appendChild(
      labeledInput(
        'habit-xp',
        'XP reward',
        xpInput,
        `Suggested for ${DIFFICULTY_LABEL[draft.difficulty].toLowerCase()}: ${suggestedXp(draft.difficulty)} XP`,
      ),
    );

    /* Frequency -------------------------------------------------- */
    const frequencyHost = h('div', { class: 'field-group' });
    const frequencyControl = h('div', { class: 'field' });

    const renderFrequencyExtras = (): void => {
      frequencyHost.replaceChildren();
      if (draft.frequency.kind === 'days') {
        const dayRow = h(
          'div',
          { class: 'day-row' },
          ...Array.from({ length: 7 }, (_unused, offset) => {
            // Respect the user's week start when laying the toggles out.
            const weekday = (settings.weekStart + offset) % 7;
            const active = draft.frequency.days.includes(weekday);
            return h(
              'button',
              {
                class: `day-toggle${active ? ' is-active' : ''}`,
                attrs: {
                  type: 'button',
                  'aria-pressed': active ? 'true' : 'false',
                  'aria-label': weekdayShort(weekday),
                },
                on: {
                  click: (event) => {
                    const button = event.currentTarget as HTMLElement;
                    const has = draft.frequency.days.includes(weekday);
                    draft.frequency.days = has
                      ? draft.frequency.days.filter((d) => d !== weekday)
                      : [...draft.frequency.days, weekday];
                    button.classList.toggle('is-active', !has);
                    button.setAttribute('aria-pressed', has ? 'false' : 'true');
                  },
                },
              },
              weekdayShort(weekday).slice(0, 3),
            );
          }),
        );
        frequencyHost.appendChild(
          h(
            'div',
            { class: 'field' },
            h('span', { class: 'field__label', text: 'Days' }),
            dayRow,
          ),
        );
        return;
      }

      if (draft.frequency.kind === 'weekly') {
        const valueLabel = h('span', {
          class: 'stepper__value',
          text: `${draft.frequency.timesPerWeek}× per week`,
        });
        const change = (delta: number): void => {
          draft.frequency.timesPerWeek = clamp(
            draft.frequency.timesPerWeek + delta,
            1,
            7,
          );
          valueLabel.textContent = `${draft.frequency.timesPerWeek}× per week`;
        };
        frequencyHost.appendChild(
          h(
            'div',
            { class: 'field' },
            h('span', { class: 'field__label', text: 'Times per week' }),
            h(
              'div',
              { class: 'stepper' },
              h(
                'button',
                {
                  class: 'step-btn',
                  attrs: { type: 'button', 'aria-label': 'Fewer times per week' },
                  on: { click: () => change(-1) },
                },
                '−',
              ),
              valueLabel,
              h(
                'button',
                {
                  class: 'step-btn',
                  attrs: { type: 'button', 'aria-label': 'More times per week' },
                  on: { click: () => change(1) },
                },
                '+',
              ),
            ),
          ),
        );
      }
    };

    const renderFrequency = (): void => {
      frequencyControl.replaceChildren(
        h('span', { class: 'field__label', text: 'Frequency' }),
        segmented<Frequency['kind']>(
          [
            { value: 'daily', label: 'Every day' },
            { value: 'days', label: 'Specific days' },
            { value: 'weekly', label: 'X per week' },
          ],
          draft.frequency.kind,
          (value) => {
            draft.frequency.kind = value;
            renderFrequency();
            renderFrequencyExtras();
          },
          'Frequency',
        ),
      );
    };
    renderFrequency();
    renderFrequencyExtras();
    form.appendChild(frequencyControl);
    form.appendChild(frequencyHost);

    /* Reminder + start date -------------------------------------- */
    const reminderInput = h('input', {
      class: 'input',
      attrs: { type: 'time' },
      props: { value: draft.reminder ?? '' },
      on: {
        input: (event) => {
          const value = (event.currentTarget as HTMLInputElement).value;
          draft.reminder = value === '' ? null : value;
        },
      },
    });
    const startInput = h('input', {
      class: 'input',
      attrs: { type: 'date' },
      props: { value: draft.startDate },
      on: {
        input: (event) => {
          const value = (event.currentTarget as HTMLInputElement).value;
          if (value !== '') draft.startDate = value as LocalDate;
        },
      },
    });
    form.appendChild(
      h(
        'div',
        { class: 'grid-2' },
        labeledInput('habit-reminder', 'Reminder time', reminderInput),
        labeledInput('habit-start', 'Start date', startInput),
      ),
    );

    /* Notes ------------------------------------------------------ */
    const notesInput = h('textarea', {
      class: 'input input--area',
      attrs: { rows: '3', maxlength: '280', placeholder: 'Why this habit matters…' },
      props: { value: draft.notes },
      on: {
        input: (event) => {
          draft.notes = (event.currentTarget as HTMLTextAreaElement).value;
        },
      },
    });
    form.appendChild(labeledInput('habit-notes', 'Notes (optional)', notesInput));

    return form;
  }

  async function save(close: () => void): Promise<void> {
    const name = draft.name.trim();
    if (name === '') {
      showError('Give the habit a name.');
      return;
    }
    if (draft.frequency.kind === 'days' && draft.frequency.days.length === 0) {
      showError('Select at least one day.');
      return;
    }
    if (draft.categoryId === '') {
      showError('Pick a category.');
      return;
    }

    const payload: HabitDraft = {
      ...draft,
      name,
      unit: draft.type === 'boolean' ? '' : draft.unit.trim(),
      notes: draft.notes.trim(),
    };

    try {
      if (editing) {
        await habits.update(editing.id, payload);
        showToast({ text: `${name} updated.`, tone: 'success' });
        options.onSaved?.(editing.id);
      } else {
        const created = await habits.create(payload);
        showToast({ text: `${name} added.`, tone: 'success' });
        options.onSaved?.(created.id);
      }
      feedback('tap');
      close();
    } catch (error) {
      showError(error instanceof Error ? error.message : 'The habit could not be saved.');
    }
  }
}
