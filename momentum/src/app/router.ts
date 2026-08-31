/**
 * Hash router. Hash-based on purpose: the app is a static PWA that must work
 * from any sub-path and offline, and the browser back button keeps working
 * inside the installed app.
 */

export const ROUTES = [
  'today',
  'habits',
  'progress',
  'calendar',
  'goals',
  'profile',
  'settings',
] as const;

export type RouteName = (typeof ROUTES)[number];

export interface Route {
  name: RouteName;
  /** Optional path segment, e.g. a date on the calendar route. */
  param: string | null;
}

const DEFAULT_ROUTE: Route = { name: 'today', param: null };

function isRouteName(value: string): value is RouteName {
  return (ROUTES as readonly string[]).includes(value);
}

export function parseHash(hash: string): Route {
  const cleaned = hash.replace(/^#\/?/, '').trim();
  if (cleaned === '') return DEFAULT_ROUTE;
  const [name = '', param = ''] = cleaned.split('/');
  if (!isRouteName(name)) return DEFAULT_ROUTE;
  return { name, param: param === '' ? null : decodeURIComponent(param) };
}

export function currentRoute(): Route {
  return parseHash(window.location.hash);
}

export function hrefFor(name: RouteName, param?: string | null): string {
  return param ? `#/${name}/${encodeURIComponent(param)}` : `#/${name}`;
}

export function navigate(name: RouteName, param?: string | null): void {
  const next = hrefFor(name, param ?? null);
  if (window.location.hash === next) return;
  window.location.hash = next;
}

export function onRouteChange(listener: (route: Route) => void): () => void {
  const handler = (): void => listener(currentRoute());
  window.addEventListener('hashchange', handler);
  return () => window.removeEventListener('hashchange', handler);
}
