/**
 * PROGRESS — Life Score trend, XP, level, Discipline Score, streaks, weekly
 * view, analytics, records and the year heatmap in one scrollable column.
 */

import type { LocalDate } from '../types/index.js';
import { h } from '../utils/dom.js';
import {
  addDays,
  addMonths,
  endOfWeek,
  formatMedium,
  formatMonthYear,
  formatShort,
  lastNDays,
  monthShort,
  rangeKeys,
  startOfWeek,
  weekdayLetter,
  weekdayOf,
  fromKey,
} from '../utils/date.js';
import { formatNumber, formatPercent } from '../utils/format.js';
import { icon } from '../lib/icons.js';
import { barChart, heatmap, lineChart, progressRing } from '../lib/charts.js';
import { MOMENTUM_LABEL, MOMENTUM_RANK } from '../lib/calc/scores.js';
import {
  useCategories,
  useGoals,
  useHabits,
  useProgress,
  useSettings,
} from '../hooks/index.js';
import { navigate } from '../app/router.js';
import { openHabitDetails } from '../components/habitDetails.js';
import {
  barList,
  card,
  emptyState,
  iconButton,
  pill,
  sectionHeader,
  segmented,
  statTile,
  textButton,
} from '../components/ui.js';
import { openHabitForm } from '../components/habitForm.js';

type ChartRange = '7' | '30';

/** Module-scope so week/range selection survives re-renders. */
let weekOffset = 0;
let chartRange: ChartRange = '7';

export function renderProgress(): HTMLElement {
  const progress = useProgress();
  const habits = useHabits();
  const categories = useCategories();
  const goals = useGoals();
  const { settings } = useSettings();

  const today = progress.today;
  const engine = progress.engine;
  const page = h('div', { class: 'page page--progress' });

  page.appendChild(
    h(
      'header',
      { class: 'page-head' },
      h(
        'div',
        { class: 'page-head__text' },
        h('p', { class: 'page-head__kicker', text: 'THE LONG GAME' }),
        h('h1', { class: 'page-head__title', text: 'Progress' }),
      ),
      h(
        'div',
        { class: 'page-head__actions' },
        iconButton('target', 'Goals', () => navigate('goals')),
        iconButton('calendar', 'Calendar', () => navigate('calendar')),
      ),
    ),
  );

  if (habits.all.length === 0) {
    page.appendChild(
      emptyState({
        iconName: 'chart',
        title: 'No data yet.',
        message: 'Analytics appear as soon as you start logging habits.',
        actionLabel: 'Create your first habit',
        onAction: () => openHabitForm(),
      }),
    );
    return page;
  }

  /* ---------------------------------------------------------------- */
  /* Discipline + momentum                                            */
  /* ---------------------------------------------------------------- */

  page.appendChild(
    card(
      'hero hero--compact',
      h(
        'div',
        { class: 'hero__ring' },
        progressRing({
          value: progress.disciplineScore,
          size: 152,
          thickness: 12,
          color: 'var(--accent)',
        }),
        h(
          'div',
          { class: 'hero__ring-center' },
          h('span', { class: 'hero__score', text: String(progress.disciplineScore) }),
          h('span', { class: 'hero__score-label', text: 'DISCIPLINE' }),
        ),
      ),
      h(
        'div',
        { class: 'hero__stats' },
        statTile({
          label: 'LEVEL',
          value: String(progress.level.level),
          hint: progress.rank.name,
          iconName: 'trophy',
        }),
        statTile({
          label: 'XP',
          value: formatNumber(progress.level.totalXp),
          hint: `${formatNumber(progress.level.xpInLevel)} / ${formatNumber(progress.level.xpForNextLevel)}`,
          iconName: 'bolt',
        }),
        statTile({
          label: 'STREAK',
          value: String(progress.streak.current),
          hint: `Best ${progress.streak.best}`,
          iconName: 'flame',
          tone: progress.streak.current > 0 ? 'accent' : 'default',
        }),
      ),
      h(
        'div',
        { class: 'hero__footer' },
        h(
          'span',
          { class: `momentum momentum--${progress.momentum.state}` },
          icon(
            MOMENTUM_RANK[progress.momentum.state] >= 3
              ? 'arrowUp'
              : MOMENTUM_RANK[progress.momentum.state] <= 1
                ? 'arrowDown'
                : 'arrowRight',
            { size: 14 },
          ),
          h('span', {
            text: `${MOMENTUM_LABEL[progress.momentum.state]} · ${formatPercent(progress.momentum.current)} vs ${formatPercent(progress.momentum.previous)}`,
          }),
        ),
      ),
    ),
  );

  /* ---------------------------------------------------------------- */
  /* Analytics tiles                                                  */
  /* ---------------------------------------------------------------- */

  const records = progress.records;
  page.appendChild(sectionHeader('ANALYTICS'));
  page.appendChild(
    h(
      'div',
      { class: 'stat-grid stat-grid--2' },
      statTile({
        label: 'RATE 30D',
        value: formatPercent(engine.rateLastDays(30)),
        hint: `7d ${formatPercent(engine.rateLastDays(7))}`,
        iconName: 'chart',
      }),
      statTile({
        label: 'PERFECT DAYS',
        value: formatNumber(records.totalPerfectDays),
        hint: `${records.mostPerfectDaysInWeek.value} best week`,
        iconName: 'star',
      }),
      statTile({
        label: 'HABITS DONE',
        value: formatNumber(records.totalCompletions),
        hint: `${formatNumber(records.daysTracked)} days tracked`,
        iconName: 'checkCircle',
      }),
      statTile({
        label: 'BEST STREAK',
        value: formatNumber(records.longestStreak),
        hint: `current ${progress.streak.current}`,
        iconName: 'flame',
      }),
    ),
  );

  /* ---------------------------------------------------------------- */
  /* Weekly view                                                      */
  /* ---------------------------------------------------------------- */

  const weekHost = h('div', { class: 'week-host' });
  renderWeek();
  page.appendChild(sectionHeader('WEEKLY VIEW'));
  page.appendChild(weekHost);

  /* ---------------------------------------------------------------- */
  /* Charts                                                           */
  /* ---------------------------------------------------------------- */

  const chartHost = h('div', { class: 'chart-host' });
  const rangeHost = h('div', { class: 'filter-row' });
  const renderRange = (): void => {
    rangeHost.replaceChildren(
      segmented<ChartRange>(
        [
          { value: '7', label: 'Last 7 days' },
          { value: '30', label: 'Last 30 days' },
        ],
        chartRange,
        (value) => {
          chartRange = value;
          renderRange();
          renderCharts();
        },
        'Chart range',
      ),
    );
  };
  renderRange();
  renderCharts();

  page.appendChild(sectionHeader('TRENDS'));
  page.appendChild(rangeHost);
  page.appendChild(chartHost);

  /* ---------------------------------------------------------------- */
  /* Category performance                                             */
  /* ---------------------------------------------------------------- */

  const categoryRows = engine
    .categoryPerformance(addDays(today, -29), today)
    .filter((row) => row.scheduled > 0);

  if (categoryRows.length > 0) {
    page.appendChild(sectionHeader('CATEGORY PERFORMANCE'));
    page.appendChild(
      card(
        null,
        barList(
          categoryRows.map((row) => ({
            label: `${row.category.icon} ${row.category.name}`,
            value: row.rate,
            color: row.category.color,
            meta: `${formatPercent(row.rate)}`,
          })),
        ),
      ),
    );
  }

  /* ---------------------------------------------------------------- */
  /* Best / weakest habits                                            */
  /* ---------------------------------------------------------------- */

  const performance = engine
    .habitPerformance(addDays(today, -29), today)
    .filter((row) => row.scheduled >= 3);

  if (performance.length > 0) {
    const best = performance.slice(0, 3);
    const weakest = [...performance].reverse().slice(0, 3);

    page.appendChild(sectionHeader('MOST CONSISTENT'));
    page.appendChild(
      card(
        null,
        barList(
          best.map((row) => ({
            label: `${row.habit.icon} ${row.habit.name}`,
            value: row.rate,
            color: categories.byId(row.habit.categoryId)?.color,
            meta: formatPercent(row.rate),
            onClick: () => openHabitDetails(row.habit, today),
          })),
        ),
      ),
    );

    if (weakest[0] && weakest[0].rate < 0.9) {
      page.appendChild(sectionHeader('NEEDS ATTENTION'));
      page.appendChild(
        card(
          null,
          barList(
            weakest
              .filter((row) => row.rate < 0.9)
              .map((row) => ({
                label: `${row.habit.icon} ${row.habit.name}`,
                value: row.rate,
                color: 'var(--danger)',
                meta: formatPercent(row.rate),
                onClick: () => openHabitDetails(row.habit, today),
              })),
          ),
        ),
      );
    }
  }

  /* ---------------------------------------------------------------- */
  /* Personal records                                                 */
  /* ---------------------------------------------------------------- */

  page.appendChild(sectionHeader('PERSONAL RECORDS'));
  page.appendChild(
    h(
      'div',
      { class: 'stat-grid stat-grid--2' },
      statTile({
        label: 'LONGEST STREAK',
        value: `${records.longestStreak}`,
        hint: records.longestStreak === 1 ? 'day' : 'days',
        iconName: 'flame',
      }),
      statTile({
        label: 'MOST XP / DAY',
        value: formatNumber(records.mostXpInOneDay.value),
        hint: records.mostXpInOneDay.date
          ? formatMedium(records.mostXpInOneDay.date)
          : 'no data yet',
        iconName: 'bolt',
      }),
      statTile({
        label: 'PERFECT WEEK',
        value: `${records.mostPerfectDaysInWeek.value}/7`,
        hint: records.mostPerfectDaysInWeek.weekStart
          ? `week of ${formatShort(records.mostPerfectDaysInWeek.weekStart)}`
          : 'no data yet',
        iconName: 'star',
      }),
      statTile({
        label: 'BEST MONTH',
        value: records.bestMonth.month ? formatPercent(records.bestMonth.rate) : '—',
        hint: records.bestMonth.month
          ? formatMonthYear(`${records.bestMonth.month}-01`)
          : 'needs 5+ logged habits',
        iconName: 'trophy',
      }),
      statTile({
        label: 'DISCIPLINE',
        value: `${records.highestDisciplineScore}`,
        hint: 'current score',
        iconName: 'shield',
      }),
      statTile({
        label: 'DAYS TRACKED',
        value: formatNumber(records.daysTracked),
        hint: 'days with activity',
        iconName: 'calendar',
      }),
    ),
  );

  /* ---------------------------------------------------------------- */
  /* Heatmap                                                          */
  /* ---------------------------------------------------------------- */

  page.appendChild(sectionHeader('YEAR'));
  page.appendChild(buildHeatmap());

  /* ---------------------------------------------------------------- */
  /* Goals teaser                                                     */
  /* ---------------------------------------------------------------- */

  const activeGoals = goals.byStatus('active');
  page.appendChild(
    sectionHeader(
      'GOALS',
      textButton('Open goals', () => navigate('goals'), { iconName: 'arrowRight' }),
    ),
  );
  page.appendChild(
    activeGoals.length === 0
      ? card(
          null,
          h('p', {
            class: 'muted-text',
            text: 'No active goals. Habits build the system; goals give it a direction.',
          }),
        )
      : card(
          null,
          barList(
            activeGoals.slice(0, 4).map((goal) => ({
              label: goal.title,
              value: goals.progressOf(goal) / 100,
              color: categories.byId(goal.categoryId)?.color,
              meta: `${goals.progressOf(goal)}%`,
              onClick: () => navigate('goals'),
            })),
          ),
        ),
  );

  return page;

  /* ---------------------------------------------------------------- */
  /* Builders                                                         */
  /* ---------------------------------------------------------------- */

  function renderWeek(): void {
    const anchor = addDays(today, weekOffset * 7);
    const start = startOfWeek(anchor, settings.weekStart);
    const end = endOfWeek(anchor, settings.weekStart);
    const days = rangeKeys(start, end);
    const summary = engine.weekSummary(anchor);
    const scheduledHabits = habits.all.filter((habit) =>
      days.some((day) => day <= today && engine.isScheduled(habit, day)),
    );

    const header = h(
      'div',
      { class: 'week-nav' },
      h(
        'button',
        {
          class: 'icon-btn',
          attrs: { type: 'button', 'aria-label': 'Previous week' },
          on: {
            click: () => {
              weekOffset -= 1;
              renderWeek();
            },
          },
        },
        icon('chevronLeft', { size: 18 }),
      ),
      h(
        'div',
        { class: 'week-nav__label' },
        h('p', {
          class: 'week-nav__title',
          text:
            weekOffset === 0
              ? 'This week'
              : `${formatShort(start)} – ${formatShort(end)}`,
        }),
        h('p', {
          class: 'week-nav__sub',
          text: `${formatShort(start)} – ${formatShort(end)}`,
        }),
      ),
      h(
        'button',
        {
          class: 'icon-btn',
          attrs: {
            type: 'button',
            'aria-label': 'Next week',
            disabled: weekOffset >= 0,
          },
          on: {
            click: () => {
              if (weekOffset >= 0) return;
              weekOffset += 1;
              renderWeek();
            },
          },
        },
        icon('chevronRight', { size: 18 }),
      ),
    );

    const summaryRow = h(
      'div',
      { class: 'stat-grid stat-grid--4' },
      statTile({ label: 'SCORE', value: String(summary.score) }),
      statTile({ label: 'PERFECT', value: String(summary.perfectDays) }),
      statTile({ label: 'XP', value: formatNumber(summary.xp) }),
      statTile({
        label: 'BEST CAT.',
        value: summary.bestCategory ? summary.bestCategory.category.icon : '—',
        hint: summary.bestCategory ? summary.bestCategory.category.name : 'no data',
      }),
    );

    const legend = h(
      'div',
      { class: 'week-grid__legend' },
      h('span', { class: 'week-grid__name' }),
      ...days.map((day) =>
        h('span', {
          class: `week-grid__weekday${day === today ? ' is-today' : ''}`,
          text: weekdayLetter(weekdayOf(day)),
        }),
      ),
    );

    const rows = scheduledHabits.map((habit) => {
      const accent = categories.byId(habit.categoryId)?.color ?? 'var(--accent)';
      return h(
        'div',
        { class: 'week-grid__row' },
        h(
          'button',
          {
            class: 'week-grid__name',
            attrs: { type: 'button', title: habit.name },
            on: { click: () => openHabitDetails(habit, today) },
          },
          h('span', { class: 'week-grid__emoji', text: habit.icon }),
          h('span', { class: 'week-grid__label', text: habit.name }),
        ),
        ...days.map((day) => {
          if (!engine.isScheduled(habit, day)) {
            return h('span', {
              class: 'week-dot week-dot--off',
              aria: { label: `${habit.name} not scheduled` },
            });
          }
          if (day > today) {
            return h('span', {
              class: 'week-dot week-dot--future',
              aria: { label: `${habit.name} upcoming` },
            });
          }
          const done = engine.isDone(habit.id, day);
          return h('span', {
            class: `week-dot ${done ? 'week-dot--done' : 'week-dot--miss'}`,
            style: done ? { background: accent, borderColor: accent } : {},
            attrs: {
              title: `${habit.name} · ${formatShort(day)} · ${done ? 'done' : 'missed'}`,
            },
          });
        }),
      );
    });

    const grid = h(
      'div',
      { class: 'week-grid' },
      legend,
      ...(rows.length > 0
        ? rows
        : [h('p', { class: 'muted-text', text: 'No habits were scheduled this week.' })]),
    );

    const wrapper = card('week-card', header, summaryRow, grid);

    // Swipe between weeks.
    let startX = 0;
    let startY = 0;
    wrapper.addEventListener(
      'touchstart',
      (event) => {
        const touch = event.touches[0];
        if (!touch) return;
        startX = touch.clientX;
        startY = touch.clientY;
      },
      { passive: true },
    );
    wrapper.addEventListener(
      'touchend',
      (event) => {
        const touch = event.changedTouches[0];
        if (!touch) return;
        const dx = touch.clientX - startX;
        const dy = touch.clientY - startY;
        if (Math.abs(dx) < 56 || Math.abs(dy) > Math.abs(dx)) return;
        if (dx > 0) {
          weekOffset -= 1;
          renderWeek();
        } else if (weekOffset < 0) {
          weekOffset += 1;
          renderWeek();
        }
      },
      { passive: true },
    );

    weekHost.replaceChildren(wrapper);
  }

  function renderCharts(): void {
    const count = chartRange === '7' ? 7 : 30;
    const days = lastNDays(today, count);

    const completion =
      chartRange === '7'
        ? barChart({
            ariaLabel: 'Completion rate for the last 7 days',
            data: days.map((day) => {
              const dayProgress = progress.dayProgress(day);
              return {
                label: weekdayLetter(weekdayOf(day)),
                value: Math.round(dayProgress.rate * 100),
                highlight: day === today,
              };
            }),
            max: 100,
            valueLabel: (datum) => `${datum.value}%`,
          })
        : lineChart({
            ariaLabel: 'Completion trend for the last 30 days',
            data: days.map((day) => ({
              label: formatShort(day),
              value: Math.round(progress.dayProgress(day).rate * 100),
            })),
            max: 100,
          });

    const xp =
      chartRange === '7'
        ? barChart({
            ariaLabel: 'XP earned in the last 7 days',
            data: days.map((day) => ({
              label: weekdayLetter(weekdayOf(day)),
              value: engine.xpOn(day),
              highlight: day === today,
            })),
          })
        : lineChart({
            ariaLabel: 'XP earned in the last 30 days',
            data: days.map((day) => ({
              label: formatShort(day),
              value: engine.xpOn(day),
            })),
          });

    const lifeScore = lineChart({
      ariaLabel: 'Life Score trend',
      data: days.map((day) => ({
        label: formatShort(day),
        value: progress.dayProgress(day).lifeScore,
      })),
      max: 100,
    });

    chartHost.replaceChildren(
      card(
        'chart-card',
        h(
          'div',
          { class: 'chart-card__head' },
          h('p', { class: 'chart-card__title', text: 'COMPLETION' }),
          pill(formatPercent(engine.completionRate(days))),
        ),
        h('div', { class: 'chart-card__body' }, completion),
      ),
      card(
        'chart-card',
        h(
          'div',
          { class: 'chart-card__head' },
          h('p', { class: 'chart-card__title', text: 'XP EARNED' }),
          pill(
            `${formatNumber(days.reduce((total, day) => total + engine.xpOn(day), 0))} XP`,
          ),
        ),
        h('div', { class: 'chart-card__body' }, xp),
      ),
      card(
        'chart-card',
        h(
          'div',
          { class: 'chart-card__head' },
          h('p', { class: 'chart-card__title', text: 'LIFE SCORE' }),
          pill(String(progress.lifeScore)),
        ),
        h('div', { class: 'chart-card__body' }, lifeScore),
      ),
    );
  }

  function buildHeatmap(): HTMLElement {
    const rangeStart = startOfWeek(addDays(today, -363), settings.weekStart);
    const rangeEnd = endOfWeek(today, settings.weekStart);
    const cells = rangeKeys(rangeStart, rangeEnd).map((date) => ({
      date,
      value: date > today ? 0 : progress.dayProgress(date).rate,
      future: date > today,
    }));

    const rowLabels = Array.from({ length: 7 }, (_unused, row) => {
      const weekday = (settings.weekStart + row) % 7;
      return row % 2 === 1 ? weekdayLetter(weekday) : '';
    });

    let lastMonth = -1;
    const monthLabelFor = (date: LocalDate): string | null => {
      const month = fromKey(date).getMonth();
      if (month === lastMonth) return null;
      lastMonth = month;
      return monthShort(month);
    };

    const svgNode = heatmap({
      cells,
      rowLabels,
      monthLabelFor,
      onSelect: (date) => navigate('calendar', date),
    });

    const legend = h(
      'div',
      { class: 'heatmap__legend' },
      h('span', { class: 'heatmap__legend-label', text: 'Less' }),
      ...[0, 1, 2, 3, 4].map((level) =>
        h('span', { class: `heatmap__cell-sample heatmap__cell--l${level}` }),
      ),
      h('span', { class: 'heatmap__legend-label', text: 'More' }),
    );

    return card(
      'heatmap-card',
      h('div', { class: 'heatmap__scroll' }, svgNode),
      legend,
      h('p', {
        class: 'muted-text',
        text: 'Tap any day to open it in the calendar.',
      }),
      h('p', {
        class: 'muted-text',
        text: `Since ${formatMedium(rangeStart)} · month view in Calendar.`,
      }),
    );
  }
}

/** Exposed for the calendar page so both use one month-shift helper. */
export function shiftMonth(date: LocalDate, amount: number): LocalDate {
  return addMonths(date, amount);
}
