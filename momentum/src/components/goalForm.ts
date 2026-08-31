/** Create / edit a long-term goal. */

import type { Goal, GoalProgressMode, LocalDate } from '../types/index.js';
import { h } from '../utils/dom.js';
import { clamp } from '../utils/format.js';
import { useCategories, useGoals, useHabits } from '../hooks/index.js';
import type { GoalDraft } from '../state/store.js';
import { labeledInput, segmented } from './ui.js';
import { openSheet } from './sheet.js';
import { showError, showToast } from './toast.js';

export interface GoalFormOptions {
  goal?: Goal;
  onSaved?: (goalId: string) => void;
}

export function openGoalForm(options: GoalFormOptions = {}): void {
  const goals = useGoals();
  const categories = useCategories();
  const habits = useHabits();
  const editing = options.goal;

  const draft: GoalDraft = editing
    ? {
        title: editing.title,
        description: editing.description,
        categoryId: editing.categoryId,
        deadline: editing.deadline,
        progressMode: editing.progressMode,
        manualProgress: editing.manualProgress,
        habitIds: [...editing.habitIds],
      }
    : {
        title: '',
        description: '',
        categoryId: categories.all[0]?.id ?? '',
        deadline: null,
        progressMode: 'manual',
        manualProgress: 0,
        habitIds: [],
      };

  openSheet({
    title: editing ? 'Edit goal' : 'New goal',
    subtitle: 'Long-term direction, not a daily task.',
    size: 'tall',
    build: () => buildForm(),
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
          editing ? 'Save changes' : 'Create goal',
        ),
      ),
  });

  function buildForm(): Node {
    const form = h('div', { class: 'form' });

    const titleInput = h('input', {
      class: 'input',
      attrs: {
        type: 'text',
        maxlength: '80',
        placeholder: 'e.g. Build an athletic body',
        autocomplete: 'off',
      },
      props: { value: draft.title },
      on: {
        input: (event) => {
          draft.title = (event.currentTarget as HTMLInputElement).value;
        },
      },
    });
    form.appendChild(labeledInput('goal-title', 'Goal', titleInput));

    const descInput = h('textarea', {
      class: 'input input--area',
      attrs: { rows: '3', maxlength: '400', placeholder: 'What does success look like?' },
      props: { value: draft.description },
      on: {
        input: (event) => {
          draft.description = (event.currentTarget as HTMLTextAreaElement).value;
        },
      },
    });
    form.appendChild(labeledInput('goal-desc', 'Description', descInput));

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

    const deadlineInput = h('input', {
      class: 'input',
      attrs: { type: 'date' },
      props: { value: draft.deadline ?? '' },
      on: {
        input: (event) => {
          const value = (event.currentTarget as HTMLInputElement).value;
          draft.deadline = value === '' ? null : (value as LocalDate);
        },
      },
    });
    form.appendChild(labeledInput('goal-deadline', 'Deadline (optional)', deadlineInput));

    const modeHost = h('div', { class: 'field-group' });
    const modeControl = h('div', { class: 'field' });

    const renderExtras = (): void => {
      modeHost.replaceChildren();
      if (draft.progressMode === 'manual') {
        const valueLabel = h('span', {
          class: 'range__value',
          text: `${draft.manualProgress}%`,
        });
        const range = h('input', {
          class: 'range',
          attrs: { type: 'range', min: '0', max: '100', step: '5' },
          props: { value: String(draft.manualProgress) },
          on: {
            input: (event) => {
              const parsed = Number((event.currentTarget as HTMLInputElement).value);
              draft.manualProgress = clamp(Math.round(parsed), 0, 100);
              valueLabel.textContent = `${draft.manualProgress}%`;
            },
          },
        });
        modeHost.appendChild(
          h(
            'div',
            { class: 'field' },
            h(
              'div',
              { class: 'field__label-row' },
              h('span', { class: 'field__label', text: 'Progress' }),
              valueLabel,
            ),
            range,
          ),
        );
        return;
      }

      const active = habits.active;
      if (active.length === 0) {
        modeHost.appendChild(
          h('p', {
            class: 'field__hint',
            text: 'No active habits to link yet. Create habits first, or use manual progress.',
          }),
        );
        return;
      }
      modeHost.appendChild(
        h(
          'div',
          { class: 'field' },
          h('span', { class: 'field__label', text: 'Linked habits' }),
          h(
            'div',
            { class: 'check-list' },
            ...active.map((habit) => {
              const checked = draft.habitIds.includes(habit.id);
              return h(
                'label',
                { class: 'check-list__item' },
                h('input', {
                  attrs: { type: 'checkbox' },
                  props: { checked },
                  on: {
                    change: (event) => {
                      const input = event.currentTarget as HTMLInputElement;
                      draft.habitIds = input.checked
                        ? [...draft.habitIds, habit.id]
                        : draft.habitIds.filter((id) => id !== habit.id);
                    },
                  },
                }),
                h('span', { class: 'check-list__icon', text: habit.icon }),
                h('span', { class: 'check-list__label', text: habit.name }),
              );
            }),
          ),
          h('p', {
            class: 'field__hint',
            text: 'Progress is the average 30-day completion rate of the linked habits.',
          }),
        ),
      );
    };

    const renderMode = (): void => {
      modeControl.replaceChildren(
        h('span', { class: 'field__label', text: 'Progress source' }),
        segmented<GoalProgressMode>(
          [
            { value: 'manual', label: 'Manual' },
            { value: 'habits', label: 'From habits' },
          ],
          draft.progressMode,
          (value) => {
            draft.progressMode = value;
            renderMode();
            renderExtras();
          },
          'Progress source',
        ),
      );
    };
    renderMode();
    renderExtras();
    form.appendChild(modeControl);
    form.appendChild(modeHost);

    return form;
  }

  async function save(close: () => void): Promise<void> {
    const title = draft.title.trim();
    if (title === '') {
      showError('Give the goal a title.');
      return;
    }
    if (draft.categoryId === '') {
      showError('Pick a category.');
      return;
    }
    const payload: GoalDraft = {
      ...draft,
      title,
      description: draft.description.trim(),
    };
    try {
      if (editing) {
        await goals.update(editing.id, payload);
        showToast({ text: 'Goal updated.', tone: 'success' });
        options.onSaved?.(editing.id);
      } else {
        const created = await goals.create(payload);
        showToast({ text: 'Goal created.', tone: 'success' });
        options.onSaved?.(created.id);
      }
      close();
    } catch (error) {
      showError(error instanceof Error ? error.message : 'The goal could not be saved.');
    }
  }
}
