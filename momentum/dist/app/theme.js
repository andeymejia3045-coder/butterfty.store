/**
 * Theme + motion application.
 *
 * The chosen theme is mirrored into `localStorage` (a tiny preference, exactly
 * what localStorage is for) so the very first paint after a cold start already
 * has the right background and no flash occurs while IndexedDB opens.
 */
import { store } from '../state/store.js';
const THEME_KEY = 'momentum.theme';
const MOTION_KEY = 'momentum.motion';
const THEME_COLOR = {
    dark: '#0A0B0D',
    light: '#F5F6F8',
};
function readStored(key, allowed, fallback) {
    try {
        const value = window.localStorage.getItem(key);
        if (value && allowed.includes(value))
            return value;
    }
    catch {
        /* Storage can be blocked; the default is fine. */
    }
    return fallback;
}
function write(key, value) {
    try {
        window.localStorage.setItem(key, value);
    }
    catch {
        /* Preferences are non-critical. */
    }
}
export function storedTheme() {
    return readStored(THEME_KEY, ['dark', 'light', 'system'], 'dark');
}
export function storedMotion() {
    return readStored(MOTION_KEY, ['system', 'reduced', 'full'], 'system');
}
function resolve(theme) {
    if (theme === 'system') {
        return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    return theme;
}
export function applyTheme(theme, motion) {
    const resolved = resolve(theme);
    const root = document.documentElement;
    root.dataset['theme'] = resolved;
    root.style.colorScheme = resolved;
    write(THEME_KEY, theme);
    const motionMode = motion ?? store.getState().data.settings.motion;
    root.dataset['motion'] = motionMode;
    write(MOTION_KEY, motionMode);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta)
        meta.content = THEME_COLOR[resolved];
}
/** Re-applies the theme when the OS switches while "System" is selected. */
export function watchSystemTheme() {
    const query = window.matchMedia('(prefers-color-scheme: light)');
    const handler = () => {
        const theme = store.getState().data.settings.theme;
        if (theme === 'system')
            applyTheme('system');
    };
    if (typeof query.addEventListener === 'function') {
        query.addEventListener('change', handler);
    }
}
//# sourceMappingURL=theme.js.map