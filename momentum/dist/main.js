/** Entry point: mount the app and register the service worker. */
import { mountApp } from './app/app.js';
const root = document.getElementById('app');
if (root) {
    mountApp(root);
}
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        // The service worker sits next to index.html, so a relative URL keeps the
        // app working from any sub-path (GitHub Pages, a folder, localhost).
        const scope = new URL('.', window.location.href);
        navigator.serviceWorker
            .register(new URL('sw.js', scope), { scope: scope.pathname })
            .catch((error) => {
            // Offline support is an enhancement; the app works without it.
            console.warn('[momentum] service worker registration failed', error);
        });
    });
}
//# sourceMappingURL=main.js.map