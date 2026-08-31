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
];
const DEFAULT_ROUTE = { name: 'today', param: null };
function isRouteName(value) {
    return ROUTES.includes(value);
}
export function parseHash(hash) {
    const cleaned = hash.replace(/^#\/?/, '').trim();
    if (cleaned === '')
        return DEFAULT_ROUTE;
    const [name = '', param = ''] = cleaned.split('/');
    if (!isRouteName(name))
        return DEFAULT_ROUTE;
    return { name, param: param === '' ? null : decodeURIComponent(param) };
}
export function currentRoute() {
    return parseHash(window.location.hash);
}
export function hrefFor(name, param) {
    return param ? `#/${name}/${encodeURIComponent(param)}` : `#/${name}`;
}
export function navigate(name, param) {
    const next = hrefFor(name, param ?? null);
    if (window.location.hash === next)
        return;
    window.location.hash = next;
}
export function onRouteChange(listener) {
    const handler = () => listener(currentRoute());
    window.addEventListener('hashchange', handler);
    return () => window.removeEventListener('hashchange', handler);
}
//# sourceMappingURL=router.js.map