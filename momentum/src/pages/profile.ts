/**
 * PROFILE — not a social profile. Identity statement, level, rank ladder and
 * lifetime totals, plus entry points into the rest of the system.
 */

import { h } from '../utils/dom.js';
import { formatMedium, relativeDayLabel } from '../utils/date.js';
import { formatNumber } from '../utils/format.js';
import { allRanks, totalXpForLevel } from '../lib/calc/xp.js';
import { useHabits, useJournal, useProfile, useProgress } from '../hooks/index.js';
import { navigate } from '../app/router.js';
import { openCategoryManager } from '../components/categoryManager.js';
import { MOOD_GLYPH, MOOD_LABEL } from '../components/journalSheet.js';
import {
  card,
  divider,
  iconButton,
  progressBar,
  rowLink,
  sectionHeader,
  statTile,
} from '../components/ui.js';

export function renderProfile(): HTMLElement {
  const { profile, update } = useProfile();
  const progress = useProgress();
  const habits = useHabits();
  const journal = useJournal();

  const records = progress.records;
  const level = progress.level;
  const rank = progress.rank;

  const page = h('div', { class: 'page page--profile' });

  page.appendChild(
    h(
      'header',
      { class: 'page-head' },
      h(
        'div',
        { class: 'page-head__text' },
        h('p', { class: 'page-head__kicker', text: 'YOU' }),
        h('h1', { class: 'page-head__title', text: 'Profile' }),
      ),
      h(
        'div',
        { class: 'page-head__actions' },
        iconButton('sliders', 'Settings', () => navigate('settings')),
      ),
    ),
  );

  /* Identity card ---------------------------------------------------- */
  const nameInput = h('input', {
    class: 'input input--inline',
    attrs: {
      type: 'text',
      maxlength: '40',
      placeholder: 'Your name',
      'aria-label': 'Your name',
      autocomplete: 'off',
    },
    dataset: { focusKey: 'profile-name' },
    props: { value: profile.name },
    on: {
      change: (event) => {
        void update({ name: (event.currentTarget as HTMLInputElement).value.trim() });
      },
    },
  });

  const identityArea = h('textarea', {
    class: 'input input--area',
    attrs: {
      rows: '3',
      maxlength: '240',
      placeholder: 'I am disciplined, strong, financially free and reliable.',
      'aria-label': 'The person I am becoming',
    },
    dataset: { focusKey: 'profile-identity' },
    props: { value: profile.identity },
  });
  let identityTimer: number | null = null;
  const commitIdentity = (): void => {
    void update({ identity: identityArea.value.trim() });
  };
  identityArea.addEventListener('input', () => {
    if (identityTimer !== null) window.clearTimeout(identityTimer);
    identityTimer = window.setTimeout(commitIdentity, 700);
  });
  identityArea.addEventListener('blur', () => {
    if (identityTimer !== null) window.clearTimeout(identityTimer);
    commitIdentity();
  });

  const initials =
    profile.name.trim() === ''
      ? 'M'
      : profile.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part.charAt(0).toUpperCase())
          .join('');

  page.appendChild(
    card(
      'profile-card',
      h(
        'div',
        { class: 'profile-card__head' },
        h('div', {
          class: 'profile-card__avatar',
          text: initials,
          aria: { hidden: 'true' },
        }),
        h(
          'div',
          { class: 'profile-card__identity' },
          nameInput,
          h('p', {
            class: 'profile-card__rank',
            text: `LEVEL ${level.level} · ${rank.name.toUpperCase()}`,
          }),
        ),
      ),
      progressBar(level.progress, { height: 8 }),
      h('p', {
        class: 'profile-card__xp',
        text: `${formatNumber(level.xpInLevel)} / ${formatNumber(level.xpForNextLevel)} XP to level ${level.level + 1}`,
      }),
      divider(),
      h(
        'div',
        { class: 'field' },
        h('label', {
          class: 'field__label',
          text: 'The person I am becoming',
          attrs: { for: 'identity-statement' },
        }),
        Object.assign(identityArea, { id: 'identity-statement' }),
        h('p', { class: 'field__hint', text: 'Shown on Today, morning and evening.' }),
      ),
    ),
  );

  /* Lifetime stats --------------------------------------------------- */
  page.appendChild(sectionHeader('LIFETIME'));
  page.appendChild(
    h(
      'div',
      { class: 'stat-grid stat-grid--2' },
      statTile({
        label: 'TOTAL XP',
        value: formatNumber(level.totalXp),
        iconName: 'bolt',
      }),
      statTile({
        label: 'LEVEL',
        value: String(level.level),
        hint: rank.name,
        iconName: 'trophy',
      }),
      statTile({
        label: 'DAYS TRACKED',
        value: formatNumber(records.daysTracked),
        iconName: 'calendar',
      }),
      statTile({
        label: 'PERFECT DAYS',
        value: formatNumber(records.totalPerfectDays),
        iconName: 'star',
      }),
      statTile({
        label: 'BEST STREAK',
        value: formatNumber(records.longestStreak),
        hint: `current ${progress.streak.current}`,
        iconName: 'flame',
      }),
      statTile({
        label: 'HABITS',
        value: `${habits.active.length}`,
        hint: `${habits.archived.length} archived`,
        iconName: 'checkCircle',
      }),
    ),
  );

  /* Rank ladder ------------------------------------------------------ */
  page.appendChild(sectionHeader('RANKS'));
  page.appendChild(
    card(
      'rank-list',
      ...allRanks().map((entry) => {
        const unlocked = level.level >= entry.minLevel;
        return h(
          'div',
          {
            class: `rank-row${unlocked ? ' is-unlocked' : ''}${entry.name === rank.name ? ' is-current' : ''}`,
          },
          h('span', { class: 'rank-row__name', text: entry.name }),
          h('span', {
            class: 'rank-row__meta',
            text: unlocked
              ? `Level ${entry.minLevel} · unlocked`
              : `Level ${entry.minLevel} · ${formatNumber(totalXpForLevel(entry.minLevel))} XP`,
          }),
        );
      }),
    ),
  );

  /* Recent journal --------------------------------------------------- */
  const recent = journal.recent(5);
  if (recent.length > 0) {
    page.appendChild(sectionHeader('RECENT JOURNAL'));
    page.appendChild(
      card(
        'journal-list',
        ...recent.map((entry) =>
          h(
            'div',
            { class: 'journal-entry' },
            h(
              'div',
              { class: 'journal-entry__head' },
              h('span', {
                class: 'journal-entry__date',
                text: relativeDayLabel(entry.date, progress.today),
              }),
              entry.mood
                ? h('span', {
                    class: 'journal-entry__mood',
                    text: MOOD_GLYPH[entry.mood],
                    attrs: { title: MOOD_LABEL[entry.mood] },
                  })
                : null,
            ),
            entry.journal.trim() !== ''
              ? h('p', { class: 'journal-entry__text', text: entry.journal })
              : null,
            entry.learned.trim() !== ''
              ? h('p', {
                  class: 'journal-entry__learned',
                  text: `Learned: ${entry.learned}`,
                })
              : null,
          ),
        ),
      ),
    );
  }

  /* Navigation ------------------------------------------------------- */
  page.appendChild(sectionHeader('SYSTEM'));
  page.appendChild(
    h(
      'div',
      { class: 'action-stack' },
      rowLink({
        label: 'Habits',
        description: `${habits.active.length} active · ${habits.archived.length} archived`,
        iconName: 'list',
        onClick: () => navigate('habits'),
      }),
      rowLink({
        label: 'Goals',
        description: 'Long-term targets',
        iconName: 'target',
        onClick: () => navigate('goals'),
      }),
      rowLink({
        label: 'Categories',
        description: 'Names, colours and Life Score weights',
        iconName: 'grid',
        onClick: () => openCategoryManager(),
      }),
      rowLink({
        label: 'Settings & backup',
        description: 'Theme, thresholds, export and import',
        iconName: 'sliders',
        onClick: () => navigate('settings'),
      }),
    ),
  );

  page.appendChild(
    h('p', {
      class: 'privacy-note',
      text: `All data stays on this device. No accounts, no analytics, no network. Tracking since ${formatMedium(progress.engine.ctx.earliest)}.`,
    }),
  );

  return page;
}
