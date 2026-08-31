/**
 * ONBOARDING — five screens, no more. It writes the profile, the identity
 * statement and the focus areas (which nudge those categories' Life Score
 * weight up to 1.25 so the choice actually means something).
 */

import { h } from '../utils/dom.js';
import { icon } from '../lib/icons.js';
import { useCategories, useHabits, useProfile } from '../hooks/index.js';
import { feedback } from '../utils/feedback.js';
import { showError } from '../components/toast.js';

interface Draft {
  step: number;
  name: string;
  identity: string;
  focus: string[];
}

const draft: Draft = { step: 0, name: '', identity: '', focus: [] };

const IDENTITY_SUGGESTIONS = [
  'I am disciplined, strong, financially free and reliable.',
  'I train, I build, I keep my word.',
  'I do what I said I would do, especially when it is hard.',
];

export function renderOnboarding(onDone: () => void): HTMLElement {
  const profileApi = useProfile();
  const categories = useCategories();
  const habits = useHabits();

  const root = h('div', { class: 'onboarding' });
  const stage = h('div', { class: 'onboarding__stage' });
  const dots = h('div', { class: 'onboarding__dots' });
  const TOTAL = 5;

  if (draft.name === '') draft.name = profileApi.profile.name;
  if (draft.identity === '') draft.identity = profileApi.profile.identity;
  if (draft.focus.length === 0) draft.focus = [...profileApi.profile.focusAreas];

  const renderDots = (): void => {
    dots.replaceChildren(
      ...Array.from({ length: TOTAL }, (_unused, index) =>
        h('span', {
          class: `onboarding__dot${index === draft.step ? ' is-active' : ''}${index < draft.step ? ' is-done' : ''}`,
        }),
      ),
    );
  };

  const goTo = (step: number): void => {
    draft.step = Math.max(0, Math.min(TOTAL - 1, step));
    render();
  };

  const nextButton = (label: string, onClick: () => void): HTMLElement =>
    h(
      'button',
      {
        class: 'btn btn--primary btn--block',
        attrs: { type: 'button' },
        on: {
          click: () => {
            feedback('tap');
            onClick();
          },
        },
      },
      label,
    );

  const backButton = (): HTMLElement =>
    h(
      'button',
      {
        class: 'btn btn--ghost btn--block',
        attrs: { type: 'button' },
        on: { click: () => goTo(draft.step - 1) },
      },
      'Back',
    );

  function render(): void {
    renderDots();
    stage.replaceChildren(screen());
  }

  function screen(): Node {
    switch (draft.step) {
      case 0:
        return h(
          'div',
          { class: 'onboarding__screen' },
          h(
            'div',
            { class: 'onboarding__mark' },
            icon('flame', { size: 34, filled: true }),
          ),
          h('h1', { class: 'onboarding__title', text: 'BUILD YOUR SYSTEM.' }),
          h('p', {
            class: 'onboarding__lead',
            text: 'Not a to-do list. A daily scoreboard for the person you are becoming.',
          }),
          h(
            'ul',
            { class: 'onboarding__points' },
            h('li', { text: 'One Life Score, every day.' }),
            h('li', { text: 'Streaks, XP and levels that come from real work.' }),
            h('li', { text: 'Everything stored on this device only.' }),
          ),
          nextButton('Start', () => goTo(1)),
        );

      case 1: {
        const input = h('input', {
          class: 'input input--large',
          attrs: {
            type: 'text',
            maxlength: '40',
            placeholder: 'Your name',
            'aria-label': 'Your name',
            autocomplete: 'off',
            enterkeyhint: 'next',
          },
          props: { value: draft.name },
          on: {
            input: (event) => {
              draft.name = (event.currentTarget as HTMLInputElement).value;
            },
            keydown: (event) => {
              if ((event as KeyboardEvent).key === 'Enter') goTo(2);
            },
          },
        });
        return h(
          'div',
          { class: 'onboarding__screen' },
          h('p', { class: 'onboarding__kicker', text: 'STEP 2 OF 5' }),
          h('h1', {
            class: 'onboarding__title onboarding__title--sm',
            text: 'What should I call you?',
          }),
          input,
          h('p', {
            class: 'onboarding__hint',
            text: 'Used in the morning greeting. You can change it any time.',
          }),
          nextButton('Continue', () => goTo(2)),
          backButton(),
        );
      }

      case 2: {
        const area = h('textarea', {
          class: 'input input--area input--large',
          attrs: {
            rows: '4',
            maxlength: '240',
            placeholder: IDENTITY_SUGGESTIONS[0] ?? '',
            'aria-label': 'Identity statement',
          },
          props: { value: draft.identity },
          on: {
            input: (event) => {
              draft.identity = (event.currentTarget as HTMLTextAreaElement).value;
            },
          },
        });
        return h(
          'div',
          { class: 'onboarding__screen' },
          h('p', { class: 'onboarding__kicker', text: 'STEP 3 OF 5' }),
          h('h1', {
            class: 'onboarding__title onboarding__title--sm',
            text: 'The person you are becoming',
          }),
          area,
          h(
            'div',
            { class: 'onboarding__suggestions' },
            ...IDENTITY_SUGGESTIONS.map((suggestion) =>
              h(
                'button',
                {
                  class: 'chip chip--sm',
                  attrs: { type: 'button' },
                  on: {
                    click: () => {
                      draft.identity = suggestion;
                      area.value = suggestion;
                    },
                  },
                },
                'Use this',
              ),
            ),
          ),
          nextButton('Continue', () => goTo(3)),
          backButton(),
        );
      }

      case 3:
        return h(
          'div',
          { class: 'onboarding__screen' },
          h('p', { class: 'onboarding__kicker', text: 'STEP 4 OF 5' }),
          h('h1', {
            class: 'onboarding__title onboarding__title--sm',
            text: 'What are you focused on?',
          }),
          h('p', {
            class: 'onboarding__hint',
            text: 'Focus areas weigh a little heavier in your Life Score.',
          }),
          h(
            'div',
            { class: 'chip-row chip-row--wrap onboarding__focus' },
            ...categories.all.map((category) => {
              const active = draft.focus.includes(category.id);
              return h(
                'button',
                {
                  class: `chip chip--lg${active ? ' is-active' : ''}`,
                  attrs: { type: 'button', 'aria-pressed': active ? 'true' : 'false' },
                  style: {
                    '--chip-color': category.color,
                  } as Partial<CSSStyleDeclaration>,
                  on: {
                    click: () => {
                      draft.focus = draft.focus.includes(category.id)
                        ? draft.focus.filter((id) => id !== category.id)
                        : [...draft.focus, category.id];
                      render();
                    },
                  },
                },
                h('span', { text: category.icon }),
                h('span', { text: category.name }),
              );
            }),
          ),
          nextButton('Continue', () => goTo(4)),
          backButton(),
        );

      case 4:
      default:
        return h(
          'div',
          { class: 'onboarding__screen' },
          h('p', { class: 'onboarding__kicker', text: 'STEP 5 OF 5' }),
          h('h1', { class: 'onboarding__title', text: 'READY.' }),
          h('p', {
            class: 'onboarding__lead',
            text: `${habits.active.length} starter habits are already set up. Delete what you do not need and add what you do.`,
          }),
          h(
            'ul',
            { class: 'onboarding__points' },
            ...habits.active
              .slice(0, 7)
              .map((habit) => h('li', { text: `${habit.icon}  ${habit.name}` })),
          ),
          nextButton('Enter Momentum', () => void finish()),
          backButton(),
        );
    }
  }

  async function finish(): Promise<void> {
    try {
      await profileApi.update({
        name: draft.name.trim(),
        identity: draft.identity.trim(),
        focusAreas: draft.focus,
        onboarded: true,
      });
      // Focus areas get a slightly heavier Life Score weight.
      for (const category of categories.all) {
        const target = draft.focus.includes(category.id) ? 1.25 : 1;
        if (category.weight !== target) {
          await categories.update(category.id, { weight: target });
        }
      }
      draft.step = 0;
      onDone();
    } catch (error) {
      showError(
        error instanceof Error ? error.message : 'Setup could not be saved. Try again.',
      );
    }
  }

  render();
  root.appendChild(h('div', { class: 'onboarding__inner' }, stage, dots));
  return root;
}
