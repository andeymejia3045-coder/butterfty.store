/**
 * GOALS — long-term direction. Progress is either set by hand or derived from
 * the 30-day completion rate of the habits linked to the goal.
 */

import type { Goal, GoalStatus } from '../types/index.js';
import { h } from '../utils/dom.js';
import { diffDays, formatMedium } from '../utils/date.js';
import { icon } from '../lib/icons.js';
import { useCategories, useGoals, useHabits, useProgress } from '../hooks/index.js';
import { navigate } from '../app/router.js';
import { openGoalForm } from '../components/goalForm.js';
import { confirmAction } from '../components/sheet.js';
import { showToast } from '../components/toast.js';
import {
  card,
  emptyState,
  iconButton,
  progressBar,
  segmented,
} from '../components/ui.js';

let statusFilter: GoalStatus = 'active';

const STATUS_LABEL: Record<GoalStatus, string> = {
  active: 'Active',
  completed: 'Completed',
  paused: 'Paused',
};

export function renderGoals(): HTMLElement {
  const goals = useGoals();
  const categories = useCategories();
  const habits = useHabits();
  const progress = useProgress();

  const page = h('div', { class: 'page page--goals' });
  const listHost = h('div', { class: 'goal-list' });

  page.appendChild(
    h(
      'header',
      { class: 'page-head' },
      h(
        'div',
        { class: 'page-head__text' },
        h('p', { class: 'page-head__kicker', text: 'DIRECTION' }),
        h('h1', { class: 'page-head__title', text: 'Goals' }),
      ),
      h(
        'div',
        { class: 'page-head__actions' },
        iconButton('plus', 'New goal', () => openGoalForm()),
        iconButton('chart', 'Progress', () => navigate('progress')),
      ),
    ),
  );

  const filterHost = h('div', { class: 'filter-row' });
  const renderFilter = (): void => {
    filterHost.replaceChildren(
      segmented<GoalStatus>(
        [
          { value: 'active', label: `Active (${goals.byStatus('active').length})` },
          { value: 'completed', label: `Done (${goals.byStatus('completed').length})` },
          { value: 'paused', label: `Paused (${goals.byStatus('paused').length})` },
        ],
        statusFilter,
        (value) => {
          statusFilter = value;
          renderFilter();
          renderList();
        },
        'Goal status',
      ),
    );
  };
  renderFilter();
  page.appendChild(filterHost);
  page.appendChild(listHost);
  renderList();

  return page;

  function renderList(): void {
    const list = goals.byStatus(statusFilter);
    listHost.replaceChildren();

    if (goals.all.length === 0) {
      listHost.appendChild(
        emptyState({
          iconName: 'target',
          title: 'No goals yet.',
          message:
            'Habits are the system. Goals are where the system is pointed — an athletic body, $10k/month, 24 books.',
          actionLabel: 'Create your first goal',
          onAction: () => openGoalForm(),
        }),
      );
      return;
    }

    if (list.length === 0) {
      listHost.appendChild(
        emptyState({
          iconName: 'target',
          title: `No ${STATUS_LABEL[statusFilter].toLowerCase()} goals.`,
          message: 'Switch the filter above to see your other goals.',
          actionLabel: 'New goal',
          onAction: () => openGoalForm(),
        }),
      );
      return;
    }

    for (const goal of list) listHost.appendChild(buildCard(goal));
  }

  function buildCard(goal: Goal): HTMLElement {
    const category = categories.byId(goal.categoryId);
    const value = goals.progressOf(goal);
    const accent = category?.color ?? 'var(--accent)';
    const linked = goal.habitIds
      .map((id) => habits.byId(id))
      .filter((habit): habit is NonNullable<typeof habit> => habit !== undefined);

    const deadlineNode = (): Node | null => {
      if (!goal.deadline) return null;
      const remaining = diffDays(progress.today, goal.deadline);
      const overdue = remaining < 0 && goal.status !== 'completed';
      return h('span', {
        class: `tag${overdue ? ' tag--danger' : ''}`,
        text: overdue
          ? `${Math.abs(remaining)} days overdue`
          : remaining === 0
            ? 'Due today'
            : `${remaining} days left`,
      });
    };

    return card(
      `goal goal--${goal.status}`,
      h(
        'div',
        { class: 'goal__head' },
        h(
          'div',
          { class: 'goal__titles' },
          h(
            'div',
            { class: 'goal__tags' },
            category
              ? h(
                  'span',
                  {
                    class: 'tag',
                    style: { color: accent, borderColor: `${accent}55` },
                  },
                  h('span', { text: category.icon }),
                  h('span', { text: category.name }),
                )
              : null,
            deadlineNode(),
            goal.status !== 'active'
              ? h('span', { class: 'tag tag--muted', text: STATUS_LABEL[goal.status] })
              : null,
          ),
          h('h3', { class: 'goal__title', text: goal.title }),
          goal.description.trim() !== ''
            ? h('p', { class: 'goal__desc', text: goal.description })
            : null,
        ),
        h('span', { class: 'goal__value', text: `${value}%` }),
      ),
      progressBar(value / 100, { color: accent, height: 8 }),
      goal.progressMode === 'habits'
        ? h('p', {
            class: 'goal__meta',
            text:
              linked.length > 0
                ? `From ${linked.map((habit) => habit.name).join(', ')} (30-day rate)`
                : 'No habits linked yet — edit the goal to link some.',
          })
        : h(
            'div',
            { class: 'goal__slider' },
            h('input', {
              class: 'range',
              attrs: {
                type: 'range',
                min: '0',
                max: '100',
                step: '5',
                'aria-label': `${goal.title} progress`,
              },
              props: { value: String(goal.manualProgress) },
              on: {
                change: (event) => {
                  const parsed = Number((event.currentTarget as HTMLInputElement).value);
                  void goals.setProgress(goal.id, parsed);
                },
              },
            }),
          ),
      goal.deadline
        ? h('p', { class: 'goal__meta', text: `Deadline ${formatMedium(goal.deadline)}` })
        : null,
      h(
        'div',
        { class: 'goal__actions' },
        h(
          'button',
          {
            class: 'text-btn',
            attrs: { type: 'button' },
            on: { click: () => openGoalForm({ goal }) },
          },
          icon('pencil', { size: 15 }),
          h('span', { text: 'Edit' }),
        ),
        goal.status === 'completed'
          ? h(
              'button',
              {
                class: 'text-btn',
                attrs: { type: 'button' },
                on: {
                  click: () => {
                    void goals.setStatus(goal.id, 'active');
                    showToast({ text: 'Goal reopened.', tone: 'neutral' });
                  },
                },
              },
              icon('undo', { size: 15 }),
              h('span', { text: 'Reopen' }),
            )
          : h(
              'button',
              {
                class: 'text-btn',
                attrs: { type: 'button' },
                on: {
                  click: () => {
                    void goals.setStatus(goal.id, 'completed');
                    showToast({ text: `"${goal.title}" completed.`, tone: 'success' });
                  },
                },
              },
              icon('check', { size: 15 }),
              h('span', { text: 'Complete' }),
            ),
        goal.status === 'paused'
          ? h(
              'button',
              {
                class: 'text-btn',
                attrs: { type: 'button' },
                on: {
                  click: () => {
                    void goals.setStatus(goal.id, 'active');
                    showToast({ text: 'Goal resumed.', tone: 'neutral' });
                  },
                },
              },
              icon('play', { size: 15 }),
              h('span', { text: 'Resume' }),
            )
          : goal.status === 'active'
            ? h(
                'button',
                {
                  class: 'text-btn',
                  attrs: { type: 'button' },
                  on: {
                    click: () => {
                      void goals.setStatus(goal.id, 'paused');
                      showToast({ text: 'Goal paused.', tone: 'neutral' });
                    },
                  },
                },
                icon('pause', { size: 15 }),
                h('span', { text: 'Pause' }),
              )
            : null,
        h(
          'button',
          {
            class: 'text-btn text-btn--danger',
            attrs: { type: 'button' },
            on: {
              click: () => {
                void (async () => {
                  const confirmed = await confirmAction({
                    title: 'Delete goal?',
                    message: `"${goal.title}" will be removed permanently. Your habits and history are not affected.`,
                    confirmLabel: 'Delete',
                    danger: true,
                  });
                  if (!confirmed) return;
                  await goals.remove(goal.id);
                  showToast({ text: 'Goal deleted.', tone: 'warning' });
                })();
              },
            },
          },
          icon('trash', { size: 15 }),
          h('span', { text: 'Delete' }),
        ),
      ),
    );
  }
}
