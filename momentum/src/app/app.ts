/**
 * Application shell: mounting, routing, re-render policy and error handling.
 *
 * Re-render policy — the current page is rebuilt whenever the store changes.
 * Pages are cheap to build (plain DOM, no framework), and two safeguards make
 * it invisible to the user:
 *   1. scroll position is preserved per route;
 *   2. the focused control is restored via its `data-focus-key`, including the
 *      caret position, so typing in a search box is never interrupted.
 * Open sheets live outside the page container and are therefore untouched.
 */

import { clear, h } from '../utils/dom.js';
import { store } from '../state/store.js';
import type { StoreState } from '../state/store.js';
import type { Route } from './router.js';
import { currentRoute, navigate, onRouteChange } from './router.js';
import { applyTheme, storedMotion, storedTheme, watchSystemTheme } from './theme.js';
import { bottomNav } from '../components/nav.js';
import { showToast } from '../components/toast.js';
import { skeleton } from '../components/ui.js';
import { icon } from '../lib/icons.js';
import { renderToday } from '../pages/today.js';
import { renderHabits } from '../pages/habits.js';
import { renderProgress } from '../pages/progress.js';
import { renderCalendar } from '../pages/calendar.js';
import { renderGoals } from '../pages/goals.js';
import { renderProfile } from '../pages/profile.js';
import { renderSettings } from '../pages/settings.js';
import { renderOnboarding } from '../pages/onboarding.js';

interface FocusSnapshot {
  key: string;
  start: number | null;
  end: number | null;
}

const scrollPositions = new Map<string, number>();
let warnedAboutStorage = false;

export function mountApp(root: HTMLElement): void {
  applyTheme(storedTheme(), storedMotion());

  const view = h('main', { class: 'view', attrs: { id: 'view', tabindex: '-1' } });
  const navHost = h('div', { class: 'nav-host' });
  const shell = h('div', { class: 'app' }, view, navHost);
  clear(root);
  root.appendChild(shell);

  let lastRouteKey = '';

  const render = (): void => {
    const state = store.getState();
    const route = currentRoute();
    const routeKey = `${route.name}:${route.param ?? ''}`;

    const focusSnapshot = captureFocus();
    if (routeKey === lastRouteKey) {
      scrollPositions.set(routeKey, window.scrollY);
    }

    try {
      renderInto(view, navHost, state, route);
    } catch (error) {
      renderCrash(view, error);
      navHost.replaceChildren();
    }

    if (routeKey !== lastRouteKey) {
      lastRouteKey = routeKey;
      window.scrollTo({ top: scrollPositions.get(routeKey) ?? 0, behavior: 'auto' });
    } else {
      window.scrollTo({
        top: scrollPositions.get(routeKey) ?? window.scrollY,
        behavior: 'auto',
      });
    }
    restoreFocus(focusSnapshot);

    if (state.storageWarning && !warnedAboutStorage) {
      warnedAboutStorage = true;
      showToast({ text: state.storageWarning, tone: 'warning', duration: 8000 });
    }
  };

  store.subscribe(render);
  onRouteChange(render);
  render();

  void store.init().then(() => {
    applyTheme(store.getState().data.settings.theme);
  });

  watchSystemTheme();
  watchMidnight();
  watchVisibility();
  installGlobalErrorHandlers();
}

function renderInto(
  view: HTMLElement,
  navHost: HTMLElement,
  state: StoreState,
  route: Route,
): void {
  if (state.status === 'loading') {
    view.replaceChildren(
      h(
        'div',
        { class: 'page page--loading' },
        h('div', { class: 'loading-mark' }, icon('flame', { size: 26, filled: true })),
        skeleton(4),
      ),
    );
    navHost.replaceChildren();
    return;
  }

  if (state.status === 'error') {
    view.replaceChildren(errorScreen(state.error ?? 'Unknown error'));
    navHost.replaceChildren();
    return;
  }

  if (!state.data.profile.onboarded) {
    view.replaceChildren(
      renderOnboarding(() => {
        navigate('today');
      }),
    );
    navHost.replaceChildren();
    return;
  }

  view.replaceChildren(pageFor(route));
  navHost.replaceChildren(bottomNav(route.name));
}

function pageFor(route: Route): HTMLElement {
  switch (route.name) {
    case 'today':
      return renderToday();
    case 'habits':
      return renderHabits();
    case 'progress':
      return renderProgress();
    case 'calendar':
      return renderCalendar(route.param);
    case 'goals':
      return renderGoals();
    case 'profile':
      return renderProfile();
    case 'settings':
      return renderSettings();
    default:
      return renderToday();
  }
}

/* ------------------------------------------------------------------ */
/* Focus preservation                                                 */
/* ------------------------------------------------------------------ */

function captureFocus(): FocusSnapshot | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement)) {
    return null;
  }
  const key = active.dataset['focusKey'];
  if (!key) return null;
  return {
    key,
    start: active.selectionStart,
    end: active.selectionEnd,
  };
}

function restoreFocus(snapshot: FocusSnapshot | null): void {
  if (!snapshot) return;
  const target = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    `[data-focus-key="${snapshot.key}"]`,
  );
  if (!target) return;
  target.focus();
  if (snapshot.start !== null && snapshot.end !== null) {
    try {
      target.setSelectionRange(snapshot.start, snapshot.end);
    } catch {
      /* Some input types do not support selection ranges. */
    }
  }
}

/* ------------------------------------------------------------------ */
/* Error handling                                                     */
/* ------------------------------------------------------------------ */

function errorScreen(message: string): HTMLElement {
  return h(
    'div',
    { class: 'page page--error' },
    h('div', { class: 'error-card' }, icon('alert', { size: 28 })),
    h('h1', { class: 'error-title', text: 'Momentum could not load your data.' }),
    h('p', { class: 'error-text', text: message }),
    h('p', {
      class: 'error-text',
      text: 'Your data has not been deleted. Reloading usually fixes this. If the browser is in private mode, storage may be blocked.',
    }),
    h(
      'button',
      {
        class: 'btn btn--primary',
        attrs: { type: 'button' },
        on: { click: () => window.location.reload() },
      },
      'Reload',
    ),
  );
}

function renderCrash(view: HTMLElement, error: unknown): void {
  const message =
    error instanceof Error ? error.message : 'An unexpected error occurred.';
  // eslint-disable-next-line no-console
  console.error('[momentum] render failed', error);
  view.replaceChildren(
    h(
      'div',
      { class: 'page page--error' },
      h('div', { class: 'error-card' }, icon('alert', { size: 28 })),
      h('h1', { class: 'error-title', text: 'Something went wrong on this screen.' }),
      h('p', { class: 'error-text', text: message }),
      h(
        'div',
        { class: 'dialog__actions' },
        h(
          'button',
          {
            class: 'btn btn--ghost',
            attrs: { type: 'button' },
            on: {
              click: () => {
                window.location.hash = '#/today';
                window.location.reload();
              },
            },
          },
          'Back to Today',
        ),
        h(
          'button',
          {
            class: 'btn btn--primary',
            attrs: { type: 'button' },
            on: { click: () => window.location.reload() },
          },
          'Reload',
        ),
      ),
    ),
  );
}

function installGlobalErrorHandlers(): void {
  window.addEventListener('error', (event) => {
    if (event.error instanceof Error) {
      showToast({ text: `Unexpected error: ${event.error.message}`, tone: 'danger' });
    }
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message = reason instanceof Error ? reason.message : String(reason);
    showToast({ text: `Something failed in the background: ${message}`, tone: 'danger' });
  });
}

/* ------------------------------------------------------------------ */
/* Day rollover                                                       */
/* ------------------------------------------------------------------ */

function watchMidnight(): void {
  // Cheap poll: one comparison a minute is far more reliable than a timeout
  // that has to survive sleep, timezone changes and DST.
  window.setInterval(() => {
    store.refreshToday();
  }, 60_000);
}

function watchVisibility(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') store.refreshToday();
  });
}
