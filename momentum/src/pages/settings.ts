/**
 * SETTINGS — appearance, rules of the game, feedback channels and the backup
 * tools. Export/Import is the most important part of this screen: the data is
 * local, so the JSON file is the only real safety net.
 */

import type { MotionMode, Theme, WeekStart } from '../types/index.js';
import { h } from '../utils/dom.js';
import { formatPercent } from '../utils/format.js';
import { backupFileName } from '../db/backup.js';
import { storageStatus } from '../db/repository.js';
import { store } from '../state/store.js';
import { useSettings } from '../hooks/index.js';
import { navigate } from '../app/router.js';
import { confirmAction } from '../components/sheet.js';
import { showError, showToast } from '../components/toast.js';
import {
  card,
  divider,
  iconButton,
  rowLink,
  sectionHeader,
  segmented,
  toggleRow,
} from '../components/ui.js';
import { applyTheme } from '../app/theme.js';

export function renderSettings(): HTMLElement {
  const { settings, update } = useSettings();
  const page = h('div', { class: 'page page--settings' });

  page.appendChild(
    h(
      'header',
      { class: 'page-head' },
      h(
        'div',
        { class: 'page-head__text' },
        h('p', { class: 'page-head__kicker', text: 'CONTROL' }),
        h('h1', { class: 'page-head__title', text: 'Settings' }),
      ),
      h(
        'div',
        { class: 'page-head__actions' },
        iconButton('user', 'Profile', () => navigate('profile')),
      ),
    ),
  );

  /* Appearance ------------------------------------------------------- */
  page.appendChild(sectionHeader('APPEARANCE'));
  page.appendChild(
    card(
      'settings-card',
      h(
        'div',
        { class: 'field' },
        h('span', { class: 'field__label', text: 'Theme' }),
        segmented<Theme>(
          [
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
            { value: 'system', label: 'System' },
          ],
          settings.theme,
          (value) => {
            void update({ theme: value }).then(() => applyTheme(value));
          },
          'Theme',
        ),
      ),
      h(
        'div',
        { class: 'field' },
        h('span', { class: 'field__label', text: 'Motion' }),
        segmented<MotionMode>(
          [
            { value: 'system', label: 'System' },
            { value: 'full', label: 'Full' },
            { value: 'reduced', label: 'Reduced' },
          ],
          settings.motion,
          (value) => {
            void update({ motion: value }).then(() => applyTheme(settings.theme));
          },
          'Motion',
        ),
        h('p', {
          class: 'field__hint',
          text: 'Reduced skips animations and the Perfect Day celebration.',
        }),
      ),
    ),
  );

  /* Rules ----------------------------------------------------------- */
  page.appendChild(sectionHeader('RULES'));

  const thresholdLabel = h('span', {
    class: 'range__value',
    text: formatPercent(settings.successThreshold),
  });

  page.appendChild(
    card(
      'settings-card',
      h(
        'div',
        { class: 'field' },
        h('span', { class: 'field__label', text: 'Week starts on' }),
        segmented<'1' | '0'>(
          [
            { value: '1', label: 'Monday' },
            { value: '0', label: 'Sunday' },
          ],
          settings.weekStart === 1 ? '1' : '0',
          (value) => {
            const weekStart: WeekStart = value === '1' ? 1 : 0;
            void update({ weekStart });
          },
          'Week start',
        ),
      ),
      h(
        'div',
        { class: 'field' },
        h(
          'div',
          { class: 'field__label-row' },
          h('label', {
            class: 'field__label',
            text: 'Successful Day threshold',
            attrs: { for: 'threshold-range' },
          }),
          thresholdLabel,
        ),
        h('input', {
          class: 'range',
          attrs: {
            type: 'range',
            min: '50',
            max: '100',
            step: '5',
            id: 'threshold-range',
          },
          props: { value: String(Math.round(settings.successThreshold * 100)) },
          on: {
            input: (event) => {
              const parsed = Number((event.currentTarget as HTMLInputElement).value);
              thresholdLabel.textContent = `${Math.round(parsed)}%`;
            },
            change: (event) => {
              const parsed = Number((event.currentTarget as HTMLInputElement).value);
              void update({ successThreshold: parsed / 100 });
            },
          },
        }),
        h('p', {
          class: 'field__hint',
          text: 'A day counts for the streak when at least this share of scheduled habits is done.',
        }),
      ),
      h(
        'div',
        { class: 'field' },
        h('label', {
          class: 'field__label',
          text: 'Default reminder time for new habits',
          attrs: { for: 'default-reminder' },
        }),
        h('input', {
          class: 'input',
          attrs: { type: 'time', id: 'default-reminder' },
          props: { value: settings.defaultReminder ?? '' },
          on: {
            change: (event) => {
              const value = (event.currentTarget as HTMLInputElement).value;
              void update({ defaultReminder: value === '' ? null : value });
            },
          },
        }),
        h('p', {
          class: 'field__hint',
          text: 'Reminder times are stored with each habit and shown in its details. Momentum does not send push notifications — nothing leaves the device.',
        }),
      ),
    ),
  );

  /* Feedback --------------------------------------------------------- */
  page.appendChild(sectionHeader('FEEDBACK'));
  page.appendChild(
    card(
      'settings-card',
      toggleRow({
        label: 'Sound',
        description: 'Short blip when a habit is completed.',
        checked: settings.sound,
        onChange: (checked) => {
          void update({ sound: checked });
        },
      }),
      divider(),
      toggleRow({
        label: 'Haptic feedback',
        description: 'Very short vibration, when the device supports it.',
        checked: settings.haptics,
        onChange: (checked) => {
          void update({ haptics: checked });
        },
      }),
    ),
  );

  /* Data ------------------------------------------------------------- */
  page.appendChild(sectionHeader('DATA'));

  const fileInput = h('input', {
    attrs: { type: 'file', accept: 'application/json,.json' },
    style: { display: 'none' },
    on: {
      change: (event) => {
        const input = event.currentTarget as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        if (file) void importFile(file);
      },
    },
  });

  page.appendChild(
    h(
      'div',
      { class: 'action-stack' },
      rowLink({
        label: 'Export data',
        description: 'Download a full JSON backup of everything.',
        iconName: 'download',
        onClick: exportData,
      }),
      rowLink({
        label: 'Import data',
        description: 'Restore a backup. Validated before it replaces anything.',
        iconName: 'upload',
        onClick: () => fileInput.click(),
      }),
      rowLink({
        label: 'Reset application',
        description: 'Delete all habits, history, goals and journal entries.',
        iconName: 'trash',
        tone: 'danger',
        onClick: resetApp,
      }),
      fileInput,
    ),
  );

  const status = storageStatus();
  page.appendChild(
    h(
      'div',
      { class: 'about' },
      h('p', { class: 'about__line', text: 'Momentum 1.0.0 — personal build' }),
      h('p', {
        class: 'about__line',
        text:
          status.mode === 'indexeddb'
            ? 'Storage: IndexedDB on this device.'
            : `Storage: temporary memory (${status.reason ?? 'unknown'}). Export a backup.`,
      }),
      h('p', {
        class: 'about__line',
        text: 'No accounts, no servers, no analytics. Works offline once installed.',
      }),
    ),
  );

  return page;

  /* ---------------------------------------------------------------- */

  function exportData(): void {
    try {
      const json = store.exportJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      // The anchor is positioned off-screen rather than `display: none`:
      // hidden elements are not reliably actionable for programmatic downloads.
      const anchor = h('a', {
        attrs: { href: url, download: backupFileName(), rel: 'noopener' },
        style: {
          position: 'fixed',
          left: '-9999px',
          top: '0',
          width: '1px',
          height: '1px',
          opacity: '0',
        },
      });
      document.body.appendChild(anchor);
      anchor.click();
      window.setTimeout(() => anchor.remove(), 0);
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast({ text: 'Backup downloaded.', tone: 'success' });
    } catch (error) {
      showError(
        error instanceof Error ? error.message : 'The backup could not be created.',
      );
    }
  }

  async function importFile(file: File): Promise<void> {
    let raw: string;
    try {
      raw = await file.text();
    } catch {
      showError('That file could not be read.');
      return;
    }

    const confirmed = await confirmAction({
      title: 'Replace all data?',
      message: `Importing "${file.name}" will replace every habit, completion, goal and journal entry currently on this device. Export a backup first if you are unsure.`,
      confirmLabel: 'Validate and import',
      danger: true,
    });
    if (!confirmed) return;

    const result = await store.importJson(raw);
    if (!result.ok) {
      showError(result.errors[0] ?? 'That backup file is not valid.');
      return;
    }
    applyTheme(store.getState().data.settings.theme);
    const summary = result.summary;
    const unit = (count: number, one: string, many: string): string =>
      `${count} ${count === 1 ? one : many}`;
    showToast({
      text: `Imported ${unit(summary.habits, 'habit', 'habits')}, ${unit(
        summary.completions,
        'logged day',
        'logged days',
      )}, ${unit(summary.goals, 'goal', 'goals')}.`,
      tone: 'success',
      duration: 6000,
    });
    if (result.warnings.length > 0) {
      window.setTimeout(() => {
        showToast({ text: result.warnings[0] ?? '', tone: 'warning', duration: 6000 });
      }, 1200);
    }
    navigate('today');
  }

  async function resetApp(): Promise<void> {
    const confirmed = await confirmAction({
      title: 'Reset application?',
      message:
        'Every habit, completion, goal, journal entry and XP event will be deleted from this device. This cannot be undone.',
      confirmLabel: 'Delete everything',
      danger: true,
    });
    if (!confirmed) return;

    const second = await confirmAction({
      title: 'Are you sure?',
      message: 'Last check. Consider exporting a backup instead.',
      confirmLabel: 'Yes, reset',
      danger: true,
    });
    if (!second) return;

    await store.resetApplication();
    showToast({ text: 'Application reset.', tone: 'warning' });
    navigate('today');
  }
}
