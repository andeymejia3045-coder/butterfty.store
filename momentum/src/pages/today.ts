/**
 * TODAY — the screen that answers "am I becoming the person I want to be?"
 *
 * Visual hierarchy (top to bottom): greeting → Life Score → streak/XP/level →
 * mission → top priority → habits → evening review → insights.
 * The layout shifts emphasis by time of day without ever hiding functionality.
 */

import type { Habit } from '../types/index.js';
import { h } from '../utils/dom.js';
import {
  dayPartForHour,
  formatDayHeader,
  greetingForHour,
  addDays,
  lastNDays,
  weekdayLetter,
  weekdayOf,
} from '../utils/date.js';
import { formatNumber, formatPercent } from '../utils/format.js';
import { icon } from '../lib/icons.js';
import { progressRing } from '../lib/charts.js';
import { MOMENTUM_LABEL, MOMENTUM_RANK } from '../lib/calc/scores.js';
import { missionForDay } from '../lib/missions.js';
import {
  useCategories,
  useHabits,
  useJournal,
  useProfile,
  useProgress,
} from '../hooks/index.js';
import { navigate } from '../app/router.js';
import { habitCard } from '../components/habitCard.js';
import { openHabitDetails } from '../components/habitDetails.js';
import { openSheet } from '../components/sheet.js';
import { openHabitForm } from '../components/habitForm.js';
import { runHabitAction } from '../components/habitActions.js';
import { autoSaveTextarea, moodPicker } from '../components/journalSheet.js';
import {
  card,
  emptyState,
  iconButton,
  pill,
  progressBar,
  sectionHeader,
  statTile,
  textButton,
} from '../components/ui.js';

export function renderToday(): HTMLElement {
  const habits = useHabits();
  const categories = useCategories();
  const journal = useJournal();
  const profile = useProfile().profile;
  const progress = useProgress();

  const today = progress.today;
  const hour = new Date().getHours();
  const part = dayPartForHour(hour);
  const dayProgress = progress.dayProgress(today);
  const scheduled = habits.forDate(today);
  const entry = journal.entry(today);
  const streak = progress.streak;
  const level = progress.level;
  const momentum = progress.momentum;

  const page = h('div', { class: 'page page--today' });

  /* ---------------------------------------------------------------- */
  /* Header                                                           */
  /* ---------------------------------------------------------------- */

  const firstName = profile.name.trim().split(' ')[0] ?? '';
  page.appendChild(
    h(
      'header',
      { class: 'page-head' },
      h(
        'div',
        { class: 'page-head__text' },
        h('p', { class: 'page-head__kicker', text: formatDayHeader(today) }),
        h('h1', {
          class: 'page-head__title',
          text: firstName
            ? `${greetingForHour(hour)}, ${firstName}`
            : greetingForHour(hour),
        }),
      ),
      h(
        'div',
        { class: 'page-head__actions' },
        iconButton('list', 'Manage habits', () => navigate('habits')),
        iconButton('sliders', 'Settings', () => navigate('settings')),
      ),
    ),
  );

  /* ---------------------------------------------------------------- */
  /* Life Score hero                                                  */
  /* ---------------------------------------------------------------- */

  const ringWrap = h(
    'div',
    { class: 'hero__ring' },
    progressRing({ value: dayProgress.lifeScore, size: 176, thickness: 13 }),
    h(
      'div',
      { class: 'hero__ring-center' },
      h('span', { class: 'hero__score', text: String(dayProgress.lifeScore) }),
      h('span', { class: 'hero__score-label', text: 'LIFE SCORE' }),
    ),
  );

  const hero = card(
    'hero',
    ringWrap,
    h(
      'div',
      { class: 'hero__stats' },
      statTile({
        label: 'STREAK',
        value: `${streak.current}`,
        hint: streak.current === 1 ? 'day' : 'days',
        iconName: 'flame',
        tone: streak.current > 0 ? 'accent' : 'default',
      }),
      statTile({
        label: 'XP',
        value: `+${formatNumber(dayProgress.xp)}`,
        hint: `${formatNumber(level.totalXp)} total`,
        iconName: 'bolt',
      }),
      statTile({
        label: 'HABITS',
        value: `${dayProgress.completed} / ${dayProgress.scheduled}`,
        hint: dayProgress.scheduled > 0 ? formatPercent(dayProgress.rate) : 'none today',
        iconName: 'checkCircle',
        tone: dayProgress.perfect ? 'positive' : 'default',
      }),
    ),
    h(
      'div',
      { class: 'hero__footer' },
      h(
        'span',
        { class: `momentum momentum--${momentum.state}` },
        icon(
          MOMENTUM_RANK[momentum.state] >= 3
            ? 'arrowUp'
            : MOMENTUM_RANK[momentum.state] <= 1
              ? 'arrowDown'
              : 'arrowRight',
          { size: 14 },
        ),
        h('span', { text: `${MOMENTUM_LABEL[momentum.state]} momentum` }),
      ),
      dayProgress.perfect ? pill('PERFECT DAY', 'var(--positive)') : null,
    ),
  );
  page.appendChild(hero);

  /* ---------------------------------------------------------------- */
  /* Level + rank                                                     */
  /* ---------------------------------------------------------------- */

  page.appendChild(
    card(
      'level-card',
      h(
        'div',
        { class: 'level-card__top' },
        h(
          'div',
          null,
          h('p', { class: 'level-card__kicker', text: `LEVEL ${level.level}` }),
          h('p', { class: 'level-card__rank', text: progress.rank.name }),
        ),
        h('p', {
          class: 'level-card__xp',
          text: `${formatNumber(level.xpInLevel)} / ${formatNumber(level.xpForNextLevel)} XP`,
        }),
      ),
      progressBar(level.progress, { height: 8 }),
      h('p', {
        class: 'level-card__hint',
        text:
          progress.rank.next && progress.rank.nextAtLevel
            ? `${progress.rank.next} unlocks at level ${progress.rank.nextAtLevel}`
            : 'Highest rank reached',
      }),
    ),
  );

  /* ---------------------------------------------------------------- */
  /* Mission                                                          */
  /* ---------------------------------------------------------------- */

  const yesterday = progress.dayProgress(addDays(today, -1));
  const mission = missionForDay({
    date: today,
    part,
    progress: dayProgress,
    streak: streak.current,
    momentum,
    yesterday: yesterday.scheduled > 0 ? yesterday : null,
    brokenRecently: streak.brokenRecently,
  });

  page.appendChild(
    card(
      'mission',
      h('p', { class: 'mission__kicker', text: "TODAY'S MISSION" }),
      h('p', { class: 'mission__text', text: mission }),
    ),
  );

  /* ---------------------------------------------------------------- */
  /* Streak reset banner                                              */
  /* ---------------------------------------------------------------- */

  if (streak.brokenRecently && streak.current === 0) {
    page.appendChild(
      card(
        'banner banner--reset',
        h('p', { class: 'banner__title', text: 'RESET. NOT QUIT.' }),
        h('p', {
          class: 'banner__text',
          text: `Your streak ended, your best of ${streak.best} days stays on the board. Complete today and the new one starts at 1.`,
        }),
      ),
    );
  }

  /* ---------------------------------------------------------------- */
  /* Identity — shown morning and evening                             */
  /* ---------------------------------------------------------------- */

  if (profile.identity.trim() !== '' && part !== 'afternoon') {
    page.appendChild(
      card(
        'identity',
        h('p', { class: 'identity__kicker', text: 'THE PERSON I AM BECOMING' }),
        h('p', { class: 'identity__text', text: profile.identity }),
      ),
    );
  }

  /* ---------------------------------------------------------------- */
  /* Top priority                                                     */
  /* ---------------------------------------------------------------- */

  if (scheduled.length > 0) {
    const priorityHabit = entry?.topPriorityHabitId
      ? habits.byId(entry.topPriorityHabitId)
      : undefined;
    const priorityIsScheduled =
      priorityHabit !== undefined &&
      scheduled.some((habit) => habit.id === priorityHabit.id);

    page.appendChild(
      card(
        'priority',
        h(
          'div',
          { class: 'priority__head' },
          h('p', { class: 'priority__kicker', text: 'TOP PRIORITY' }),
          priorityIsScheduled
            ? textButton('Change', () => openPriorityPicker(scheduled))
            : null,
        ),
        priorityIsScheduled && priorityHabit
          ? h(
              'div',
              { class: 'priority__body' },
              h('span', { class: 'priority__icon', text: priorityHabit.icon }),
              h(
                'div',
                null,
                h('p', { class: 'priority__name', text: priorityHabit.name }),
                h('p', {
                  class: 'priority__meta',
                  text: progress.engine.isDone(priorityHabit.id, today)
                    ? 'Done. That was the one that mattered.'
                    : 'Do this one first.',
                }),
              ),
            )
          : h(
              'div',
              { class: 'priority__empty' },
              h('p', {
                class: 'priority__meta',
                text: 'Choose the one habit that matters most today.',
              }),
              textButton('Select top priority', () => openPriorityPicker(scheduled), {
                iconName: 'star',
              }),
            ),
      ),
    );
  }

  /* ---------------------------------------------------------------- */
  /* Habits                                                           */
  /* ---------------------------------------------------------------- */

  const remaining = scheduled.filter((habit) => !progress.engine.isDone(habit.id, today));
  const done = scheduled.filter((habit) => progress.engine.isDone(habit.id, today));

  page.appendChild(
    sectionHeader(
      part === 'afternoon' && remaining.length > 0 ? 'REMAINING TODAY' : "TODAY'S HABITS",
      h('span', {
        class: 'section-header__meta',
        text: `${dayProgress.completed}/${dayProgress.scheduled}`,
      }),
    ),
  );

  if (scheduled.length === 0) {
    page.appendChild(
      habits.active.length === 0
        ? emptyState({
            iconName: 'checkCircle',
            title: 'No habits yet.',
            message: 'Your system starts with one habit you can repeat tomorrow.',
            actionLabel: 'Create your first habit',
            onAction: () => openHabitForm(),
          })
        : emptyState({
            iconName: 'moon',
            title: 'Nothing scheduled today.',
            message:
              'None of your habits are set for this weekday. Enjoy it, or add one.',
            actionLabel: 'Manage habits',
            onAction: () => navigate('habits'),
          }),
    );
  } else {
    const list = h('div', { class: 'habit-list' });
    for (const habit of remaining) list.appendChild(buildCard(habit));
    page.appendChild(list);

    if (done.length > 0) {
      page.appendChild(
        sectionHeader(
          'COMPLETED',
          h('span', { class: 'section-header__meta', text: `${done.length}` }),
        ),
      );
      const doneList = h('div', { class: 'habit-list habit-list--done' });
      for (const habit of done) doneList.appendChild(buildCard(habit));
      page.appendChild(doneList);
    }
  }

  /* ---------------------------------------------------------------- */
  /* Last 7 days strip                                                */
  /* ---------------------------------------------------------------- */

  if (habits.active.length > 0) {
    const week = lastNDays(today, 7);
    page.appendChild(
      card(
        'week-strip',
        h(
          'div',
          { class: 'week-strip__head' },
          h('p', { class: 'week-strip__kicker', text: 'LAST 7 DAYS' }),
          h('p', {
            class: 'week-strip__meta',
            text: formatPercent(progress.engine.completionRate(week)),
          }),
        ),
        h(
          'div',
          { class: 'week-strip__days' },
          ...week.map((date) => {
            const day = progress.dayProgress(date);
            const state =
              day.scheduled === 0
                ? 'empty'
                : day.perfect
                  ? 'perfect'
                  : day.successful
                    ? 'good'
                    : day.completed > 0
                      ? 'partial'
                      : 'missed';
            return h(
              'div',
              { class: 'week-strip__day' },
              h('span', {
                class: 'week-strip__label',
                text: weekdayLetter(weekdayOf(date)),
              }),
              h('span', {
                class: `week-strip__dot week-strip__dot--${state}`,
                attrs: {
                  title: `${date}: ${day.completed}/${day.scheduled}`,
                  'aria-label': `${date}: ${day.completed} of ${day.scheduled}`,
                },
              }),
            );
          }),
        ),
      ),
    );
  }

  /* ---------------------------------------------------------------- */
  /* Evening review                                                   */
  /* ---------------------------------------------------------------- */

  const showReview = part === 'evening' || dayProgress.perfect;
  if (showReview) {
    page.appendChild(sectionHeader('DAILY REVIEW'));
    const missed = scheduled.filter((habit) => !progress.engine.isDone(habit.id, today));

    const journalArea = autoSaveTextarea(
      entry?.journal ?? '',
      'One sentence about today…',
      (text) => void journal.setJournal(today, text),
    );
    journalArea.id = 'today-journal';

    const learnedArea = autoSaveTextarea(
      entry?.learned ?? '',
      'Optional…',
      (text) => void journal.setLearned(today, text),
      2,
    );
    learnedArea.id = 'today-learned';

    page.appendChild(
      card(
        'review',
        h(
          'div',
          { class: 'review__summary' },
          h(
            'div',
            { class: 'review__row' },
            h('span', { text: 'Life Score' }),
            h('strong', { text: String(dayProgress.lifeScore) }),
          ),
          h(
            'div',
            { class: 'review__row' },
            h('span', { text: 'Completed' }),
            h('strong', { text: `${dayProgress.completed} of ${dayProgress.scheduled}` }),
          ),
          h(
            'div',
            { class: 'review__row' },
            h('span', { text: 'XP earned' }),
            h('strong', { text: `+${formatNumber(dayProgress.xp)}` }),
          ),
          missed.length > 0
            ? h(
                'div',
                { class: 'review__row review__row--missed' },
                h('span', { text: 'Missed' }),
                h('strong', { text: missed.map((habit) => habit.name).join(', ') }),
              )
            : null,
        ),
        h(
          'div',
          { class: 'field' },
          h('span', { class: 'field__label', text: 'How was your day?' }),
          moodPicker(today, entry?.mood ?? null),
        ),
        h(
          'div',
          { class: 'field' },
          h('label', {
            class: 'field__label',
            text: 'One sentence about today',
            attrs: { for: 'today-journal' },
          }),
          journalArea,
        ),
        h(
          'div',
          { class: 'field' },
          h('label', {
            class: 'field__label',
            text: 'What did you learn today?',
            attrs: { for: 'today-learned' },
          }),
          learnedArea,
        ),
      ),
    );
  }

  /* ---------------------------------------------------------------- */
  /* Insights                                                         */
  /* ---------------------------------------------------------------- */

  if (progress.insights.length > 0) {
    page.appendChild(
      sectionHeader(
        'INSIGHTS',
        textButton('All progress', () => navigate('progress'), {
          iconName: 'arrowRight',
        }),
      ),
    );
    page.appendChild(
      h(
        'ul',
        { class: 'insight-list' },
        ...progress.insights.map((insight) =>
          h(
            'li',
            { class: `insight insight--${insight.tone}` },
            icon(
              insight.tone === 'warning'
                ? 'alert'
                : insight.tone === 'positive'
                  ? 'arrowUp'
                  : 'info',
              { size: 15 },
            ),
            h('span', { text: insight.text }),
          ),
        ),
      ),
    );
  }

  return page;

  /* ---------------------------------------------------------------- */
  /* Helpers                                                          */
  /* ---------------------------------------------------------------- */

  function buildCard(habit: Habit): HTMLElement {
    const completed = progress.engine.isDone(habit.id, today);
    return habitCard({
      habit,
      category: categories.byId(habit.categoryId),
      date: today,
      value: progress.engine.valueFor(habit.id, today),
      completed,
      streak: progress.engine.habitStreak(habit).current,
      weeklyDone:
        habit.frequency.kind === 'weekly'
          ? progress.engine.weeklyProgress(habit, today)
          : null,
      note: progress.engine.noteFor(habit.id, today),
      isTopPriority: entry?.topPriorityHabitId === habit.id,
      onToggle: (element) => {
        const rect = element.getBoundingClientRect();
        void runHabitAction(() => habits.toggle(habit.id, today), {
          habitName: habit.name,
          rect,
          wasCompleted: completed,
        });
      },
      onStep: (delta, element) => {
        const rect = element.getBoundingClientRect();
        void runHabitAction(() => habits.step(habit.id, today, delta), {
          habitName: habit.name,
          rect,
          wasCompleted: completed,
        });
      },
      onSetValue: (value) => {
        void runHabitAction(() => habits.setValue(habit.id, today, value), {
          habitName: habit.name,
          rect: null,
          wasCompleted: completed,
        });
      },
      onOpenDetails: () => openHabitDetails(habit, today),
    });
  }

  function openPriorityPicker(options: Habit[]): void {
    const current = entry?.topPriorityHabitId ?? null;
    openSheet({
      title: 'Top priority',
      subtitle: 'The one habit that matters most today.',
      build: (handle) =>
        h(
          'div',
          { class: 'action-stack' },
          ...options.map((habit) =>
            h(
              'button',
              {
                class: `row-action${habit.id === current ? ' is-active' : ''}`,
                attrs: { type: 'button' },
                on: {
                  click: () => {
                    void journal.setTopPriority(today, habit.id);
                    handle.close();
                  },
                },
              },
              h('span', { class: 'row-action__emoji', text: habit.icon }),
              h('span', { text: habit.name }),
            ),
          ),
          current
            ? h(
                'button',
                {
                  class: 'row-action row-action--danger',
                  attrs: { type: 'button' },
                  on: {
                    click: () => {
                      void journal.setTopPriority(today, null);
                      handle.close();
                    },
                  },
                },
                h('span', { text: 'Clear top priority' }),
              )
            : null,
        ),
    });
  }
}
