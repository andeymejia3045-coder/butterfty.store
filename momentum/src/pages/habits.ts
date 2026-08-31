/**
 * HABITS — the management surface: search, filters, archive and permanent
 * delete. Filter state lives at module scope so it survives the re-render that
 * every completion triggers.
 */

import type { Difficulty, Habit } from '../types/index.js';
import { DIFFICULTIES } from '../types/index.js';
import { h } from '../utils/dom.js';
import { formatPercent } from '../utils/format.js';
import { icon } from '../lib/icons.js';
import { DIFFICULTY_LABEL, frequencyLabel } from '../lib/calc/schedule.js';
import { useCategories, useHabits, useProgress } from '../hooks/index.js';
import { navigate } from '../app/router.js';
import { openHabitDetails } from '../components/habitDetails.js';
import { openHabitForm } from '../components/habitForm.js';
import { openCategoryManager } from '../components/categoryManager.js';
import {
  card,
  emptyState,
  iconButton,
  progressBar,
  sectionHeader,
  segmented,
  textButton,
} from '../components/ui.js';

type StatusFilter = 'active' | 'archived' | 'all';

interface FilterState {
  query: string;
  status: StatusFilter;
  categoryId: string | null;
  difficulty: Difficulty | null;
}

const filters: FilterState = {
  query: '',
  status: 'active',
  categoryId: null,
  difficulty: null,
};

export function renderHabits(): HTMLElement {
  const habits = useHabits();
  const categories = useCategories();
  const progress = useProgress();

  const page = h('div', { class: 'page page--habits' });
  const listHost = h('div', { class: 'habit-rows' });

  page.appendChild(
    h(
      'header',
      { class: 'page-head' },
      h(
        'div',
        { class: 'page-head__text' },
        h('p', { class: 'page-head__kicker', text: 'SYSTEM' }),
        h('h1', { class: 'page-head__title', text: 'Habits' }),
      ),
      h(
        'div',
        { class: 'page-head__actions' },
        iconButton('plus', 'New habit', () => openHabitForm()),
        iconButton('sun', 'Back to Today', () => navigate('today')),
      ),
    ),
  );

  /* Search ---------------------------------------------------------- */
  const searchInput = h('input', {
    class: 'input search__input',
    attrs: {
      type: 'search',
      placeholder: 'Search habits…',
      'aria-label': 'Search habits',
      autocomplete: 'off',
      enterkeyhint: 'search',
    },
    dataset: { focusKey: 'habit-search' },
    props: { value: filters.query },
    on: {
      input: (event) => {
        filters.query = (event.currentTarget as HTMLInputElement).value;
        renderList();
      },
    },
  });

  page.appendChild(
    h(
      'div',
      { class: 'search' },
      h('span', { class: 'search__icon' }, icon('search', { size: 17 })),
      searchInput,
      h(
        'button',
        {
          class: 'search__clear',
          attrs: { type: 'button', 'aria-label': 'Clear search' },
          on: {
            click: () => {
              filters.query = '';
              searchInput.value = '';
              renderList();
            },
          },
        },
        icon('x', { size: 16 }),
      ),
    ),
  );

  /* Filters --------------------------------------------------------- */
  const statusHost = h('div', { class: 'filter-row' });
  const renderStatus = (): void => {
    statusHost.replaceChildren(
      segmented<StatusFilter>(
        [
          { value: 'active', label: 'Active' },
          { value: 'archived', label: 'Archived' },
          { value: 'all', label: 'All' },
        ],
        filters.status,
        (value) => {
          filters.status = value;
          renderStatus();
          renderList();
        },
        'Habit status',
      ),
    );
  };
  renderStatus();
  page.appendChild(statusHost);

  const chipRow = h('div', { class: 'chip-row chip-row--scroll' });
  const renderChips = (): void => {
    chipRow.replaceChildren(
      h(
        'button',
        {
          class: `chip${filters.categoryId === null ? ' is-active' : ''}`,
          attrs: { type: 'button' },
          on: {
            click: () => {
              filters.categoryId = null;
              renderChips();
              renderList();
            },
          },
        },
        h('span', { text: 'All categories' }),
      ),
      ...categories.all.map((category) =>
        h(
          'button',
          {
            class: `chip${filters.categoryId === category.id ? ' is-active' : ''}`,
            attrs: { type: 'button' },
            style: { '--chip-color': category.color } as Partial<CSSStyleDeclaration>,
            on: {
              click: () => {
                filters.categoryId =
                  filters.categoryId === category.id ? null : category.id;
                renderChips();
                renderList();
              },
            },
          },
          h('span', { text: category.icon }),
          h('span', { text: category.name }),
        ),
      ),
    );
  };
  renderChips();
  page.appendChild(chipRow);

  const difficultyRow = h('div', { class: 'chip-row chip-row--scroll' });
  const renderDifficulty = (): void => {
    difficultyRow.replaceChildren(
      h(
        'button',
        {
          class: `chip chip--sm${filters.difficulty === null ? ' is-active' : ''}`,
          attrs: { type: 'button' },
          on: {
            click: () => {
              filters.difficulty = null;
              renderDifficulty();
              renderList();
            },
          },
        },
        h('span', { text: 'Any difficulty' }),
      ),
      ...DIFFICULTIES.map((difficulty) =>
        h(
          'button',
          {
            class: `chip chip--sm${filters.difficulty === difficulty ? ' is-active' : ''}`,
            attrs: { type: 'button' },
            on: {
              click: () => {
                filters.difficulty =
                  filters.difficulty === difficulty ? null : difficulty;
                renderDifficulty();
                renderList();
              },
            },
          },
          h('span', { text: DIFFICULTY_LABEL[difficulty] }),
        ),
      ),
    );
  };
  renderDifficulty();
  page.appendChild(difficultyRow);

  page.appendChild(listHost);

  page.appendChild(
    sectionHeader(
      'CATEGORIES',
      textButton('Manage', () => openCategoryManager(), { iconName: 'sliders' }),
    ),
  );
  page.appendChild(
    h(
      'div',
      { class: 'chip-row chip-row--wrap' },
      ...categories.all.map((category) =>
        h(
          'span',
          {
            class: 'chip chip--static',
            style: { '--chip-color': category.color } as Partial<CSSStyleDeclaration>,
          },
          h('span', { text: category.icon }),
          h('span', { text: category.name }),
          h('span', {
            class: 'chip__count',
            text: String(categories.usageCount(category.id)),
          }),
        ),
      ),
    ),
  );

  renderList();
  return page;

  function renderList(): void {
    const results = habits.search({
      query: filters.query,
      status: filters.status,
      categoryId: filters.categoryId,
      difficulty: filters.difficulty,
    });

    listHost.replaceChildren();

    if (habits.all.length === 0) {
      listHost.appendChild(
        emptyState({
          iconName: 'checkCircle',
          title: 'No habits yet.',
          message: 'Add the first behaviour you want to repeat every day.',
          actionLabel: 'Create your first habit',
          onAction: () => openHabitForm(),
        }),
      );
      return;
    }

    if (results.length === 0) {
      listHost.appendChild(
        emptyState({
          iconName: 'search',
          title: 'Nothing matches.',
          message: 'No habit matches this search and filter combination.',
          actionLabel: 'Reset filters',
          onAction: () => {
            filters.query = '';
            filters.status = 'active';
            filters.categoryId = null;
            filters.difficulty = null;
            searchInput.value = '';
            renderStatus();
            renderChips();
            renderDifficulty();
            renderList();
          },
        }),
      );
      return;
    }

    listHost.appendChild(
      h('p', {
        class: 'result-count',
        text: `${results.length} ${results.length === 1 ? 'habit' : 'habits'}`,
      }),
    );

    for (const habit of results) listHost.appendChild(buildRow(habit));
  }

  function buildRow(habit: Habit): HTMLElement {
    const category = categories.byId(habit.categoryId);
    const streak = progress.engine.habitStreak(habit);
    const performance = progress.engine
      .habitPerformance(habit.startDate, progress.today)
      .find((row) => row.habit.id === habit.id);
    const rate = performance?.rate ?? 0;
    const accent = category?.color ?? 'var(--accent)';

    return card(
      `habit-row${habit.archived ? ' is-archived' : ''}`,
      h(
        'button',
        {
          class: 'habit-row__button',
          attrs: { type: 'button' },
          on: { click: () => openHabitDetails(habit, progress.today) },
        },
        h('span', { class: 'habit-row__icon', text: habit.icon }),
        h(
          'div',
          { class: 'habit-row__text' },
          h(
            'div',
            { class: 'habit-row__title-row' },
            h('span', { class: 'habit-row__name', text: habit.name }),
            habit.archived
              ? h('span', { class: 'tag tag--muted', text: 'Archived' })
              : null,
          ),
          h(
            'div',
            { class: 'habit-row__meta' },
            h('span', {
              text: category?.name ?? 'No category',
              style: { color: accent },
            }),
            h('span', { text: '·' }),
            h('span', { text: frequencyLabel(habit) }),
            h('span', { text: '·' }),
            h('span', { text: `${habit.xp} XP` }),
          ),
          h(
            'div',
            { class: 'habit-row__stats' },
            progressBar(rate, { color: accent, height: 5 }),
            h('span', { class: 'habit-row__rate', text: formatPercent(rate) }),
          ),
        ),
        h(
          'div',
          { class: 'habit-row__side' },
          streak.current > 0
            ? h(
                'span',
                { class: 'habit-row__streak' },
                icon('flame', { size: 13, filled: true }),
                h('span', { text: String(streak.current) }),
              )
            : null,
          icon('chevronRight', { size: 18 }),
        ),
      ),
    );
  }
}
