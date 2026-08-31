/**
 * CALENDAR — month grid where each cell's intensity is that day's completion
 * rate. Tapping a day opens the full day detail.
 */

import type { LocalDate } from '../types/index.js';
import { h } from '../utils/dom.js';
import {
  addMonths,
  endOfMonth,
  endOfWeek,
  formatMonthYear,
  fromKey,
  isValidKey,
  monthKey,
  rangeKeys,
  startOfMonth,
  startOfWeek,
  weekdayLetter,
} from '../utils/date.js';
import { formatNumber, formatPercent } from '../utils/format.js';
import { heatLevel } from '../lib/charts.js';
import { icon } from '../lib/icons.js';
import { useHabits, useProgress, useSettings } from '../hooks/index.js';
import { openDayDetail } from '../components/dayDetail.js';
import { openHabitForm } from '../components/habitForm.js';
import { MOOD_GLYPH } from '../components/journalSheet.js';
import {
  card,
  emptyState,
  iconButton,
  sectionHeader,
  statTile,
} from '../components/ui.js';
import { navigate } from '../app/router.js';

/** Module scope so the month survives re-renders. */
let anchor: LocalDate | null = null;

export function renderCalendar(param: string | null): HTMLElement {
  const progress = useProgress();
  const habits = useHabits();
  const { settings } = useSettings();
  const today = progress.today;

  if (param && isValidKey(param)) {
    anchor = param;
  }
  if (anchor === null || !isValidKey(anchor)) anchor = today;
  const month = anchor;

  const page = h('div', { class: 'page page--calendar' });

  page.appendChild(
    h(
      'header',
      { class: 'page-head' },
      h(
        'div',
        { class: 'page-head__text' },
        h('p', { class: 'page-head__kicker', text: 'HISTORY' }),
        h('h1', { class: 'page-head__title', text: 'Calendar' }),
      ),
      h(
        'div',
        { class: 'page-head__actions' },
        iconButton('chart', 'Progress', () => navigate('progress')),
        iconButton('sun', 'Today', () => {
          anchor = today;
          navigate('calendar');
          rerenderInPlace();
        }),
      ),
    ),
  );

  if (habits.all.length === 0) {
    page.appendChild(
      emptyState({
        iconName: 'calendar',
        title: 'Nothing to show yet.',
        message: 'Once you have habits, every day you log appears here.',
        actionLabel: 'Create your first habit',
        onAction: () => openHabitForm(),
      }),
    );
    return page;
  }

  const gridHost = h('div', { class: 'calendar-host' });
  page.appendChild(gridHost);
  renderMonth();

  /* Month summary ---------------------------------------------------- */
  const monthDays = rangeKeys(startOfMonth(month), endOfMonth(month)).filter(
    (day) => day <= today,
  );
  let perfect = 0;
  let successful = 0;
  let xp = 0;
  let scoreSum = 0;
  let scored = 0;
  for (const day of monthDays) {
    const dayProgress = progress.dayProgress(day);
    xp += dayProgress.xp;
    if (dayProgress.scheduled > 0) {
      scoreSum += dayProgress.lifeScore;
      scored += 1;
      if (dayProgress.perfect) perfect += 1;
      if (dayProgress.successful) successful += 1;
    }
  }

  page.appendChild(sectionHeader(formatMonthYear(month).toUpperCase()));
  page.appendChild(
    h(
      'div',
      { class: 'stat-grid stat-grid--2' },
      statTile({
        label: 'AVG SCORE',
        value: scored > 0 ? String(Math.round(scoreSum / scored)) : '—',
        hint: `${scored} active ${scored === 1 ? 'day' : 'days'}`,
        iconName: 'chart',
      }),
      statTile({
        label: 'COMPLETION',
        value: formatPercent(progress.engine.completionRate(monthDays)),
        hint: `${successful} successful`,
        iconName: 'checkCircle',
      }),
      statTile({
        label: 'PERFECT DAYS',
        value: String(perfect),
        iconName: 'star',
      }),
      statTile({ label: 'XP', value: formatNumber(xp), iconName: 'bolt' }),
    ),
  );

  page.appendChild(
    h(
      'div',
      { class: 'calendar-legend' },
      h('span', { class: 'calendar-legend__label', text: 'Missed' }),
      ...[0, 1, 2, 3, 4].map((level) =>
        h('span', { class: `calendar-legend__cell heatmap__cell--l${level}` }),
      ),
      h('span', { class: 'calendar-legend__label', text: 'Perfect' }),
    ),
  );

  return page;

  function rerenderInPlace(): void {
    renderMonth();
  }

  function renderMonth(): void {
    const currentMonth = anchor ?? today;
    const gridStart = startOfWeek(startOfMonth(currentMonth), settings.weekStart);
    const gridEnd = endOfWeek(endOfMonth(currentMonth), settings.weekStart);
    const days = rangeKeys(gridStart, gridEnd);
    const activeMonth = monthKey(currentMonth);

    const header = h(
      'div',
      { class: 'week-nav' },
      h(
        'button',
        {
          class: 'icon-btn',
          attrs: { type: 'button', 'aria-label': 'Previous month' },
          on: {
            click: () => {
              anchor = addMonths(currentMonth, -1);
              renderMonth();
            },
          },
        },
        icon('chevronLeft', { size: 18 }),
      ),
      h('p', { class: 'week-nav__title', text: formatMonthYear(currentMonth) }),
      h(
        'button',
        {
          class: 'icon-btn',
          attrs: {
            type: 'button',
            'aria-label': 'Next month',
            disabled: monthKey(currentMonth) >= monthKey(today),
          },
          on: {
            click: () => {
              if (monthKey(currentMonth) >= monthKey(today)) return;
              anchor = addMonths(currentMonth, 1);
              renderMonth();
            },
          },
        },
        icon('chevronRight', { size: 18 }),
      ),
    );

    const weekdayRow = h(
      'div',
      { class: 'calendar__weekdays' },
      ...Array.from({ length: 7 }, (_unused, index) =>
        h('span', {
          class: 'calendar__weekday',
          text: weekdayLetter((settings.weekStart + index) % 7),
        }),
      ),
    );

    const grid = h('div', { class: 'calendar__grid' });
    for (const day of days) {
      const inMonth = monthKey(day) === activeMonth;
      const future = day > today;
      const dayProgress = progress.dayProgress(day);
      const level =
        future || dayProgress.scheduled === 0 ? -1 : heatLevel(dayProgress.rate);
      const entry = progress.engine.entry(day);
      const classes = [
        'calendar__day',
        `heatmap__cell--l${level < 0 ? 'x' : level}`,
        inMonth ? '' : 'is-outside',
        day === today ? 'is-today' : '',
        future ? 'is-future' : '',
      ]
        .filter(Boolean)
        .join(' ');

      grid.appendChild(
        h(
          'button',
          {
            class: classes,
            attrs: {
              type: 'button',
              disabled: future && dayProgress.scheduled === 0,
              'aria-label': `${day}: ${dayProgress.completed} of ${dayProgress.scheduled} habits`,
            },
            on: { click: () => openDayDetail(day) },
          },
          h('span', { class: 'calendar__daynum', text: String(fromKey(day).getDate()) }),
          dayProgress.perfect
            ? h('span', { class: 'calendar__mark', text: '★' })
            : entry?.mood
              ? h('span', { class: 'calendar__mood', text: MOOD_GLYPH[entry.mood] })
              : null,
        ),
      );
    }

    gridHost.replaceChildren(card('calendar-card', header, weekdayRow, grid));
  }
}
