/**
 * Theme + motion application.
 *
 * The chosen theme is mirrored into `localStorage` (a tiny preference, exactly
 * what localStorage is for) so the very first paint after a cold start already
 * has the right background and no flash occurs while IndexedDB opens.
 */

import type { MotionMode, Theme } from '../types/index.js';
import { store } from '../state/store.js';

const THEME_KEY = 'momentum.theme';
const MOTION_KEY = 'momentum.motion';

const THEME_COLOR: Record<'dark' | 'light', string> = {
  dark: '#0A0B0D',
  light: '#F5F6F8',
};

function readStored<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  try {
    const value = window.localStorage.getItem(key);
    if (value && (allowed as readonly string[]).includes(value)) return value as T;
  } catch {
    /* Storage can be blocked; the default is fine. */
  }
  return fallback;
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* Preferences are non-critical. */
  }
}

export function storedTheme(): Theme {
  return readStored<Theme>(THEME_KEY, ['dark', 'light', 'system'], 'dark');
}

export function storedMotion(): MotionMode {
  return readStored<MotionMode>(MOTION_KEY, ['system', 'reduced', 'full'], 'system');
}

function resolve(theme: Theme): 'dark' | 'light' {
  if (theme === 'system') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return theme;
}

export function applyTheme(theme: Theme, motion?: MotionMode): void {
  const resolved = resolve(theme);
  const root = document.documentElement;
  root.dataset['theme'] = resolved;
  root.style.colorScheme = resolved;
  write(THEME_KEY, theme);

  const motionMode = motion ?? store.getState().data.settings.motion;
  root.dataset['motion'] = motionMode;
  write(MOTION_KEY, motionMode);

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = THEME_COLOR[resolved];
}

/** Re-applies the theme when the OS switches while "System" is selected. */
export function watchSystemTheme(): void {
  const query = window.matchMedia('(prefers-color-scheme: light)');
  const handler = (): void => {
    const theme = store.getState().data.settings.theme;
    if (theme === 'system') applyTheme('system');
  };
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', handler);
  }
}
