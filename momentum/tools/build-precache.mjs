/**
 * Generates `precache-manifest.js`, which the service worker imports.
 *
 * Why this exists: the app is served as native ES modules, and on a user's very
 * first visit the service worker is not yet controlling the page, so the module
 * requests never pass through its fetch handler. Without an explicit list, the
 * worker would only have the entry module cached and true offline support would
 * depend on the browser's HTTP cache. Listing every emitted module makes the
 * first offline launch deterministic.
 *
 * The manifest also carries a content hash used as the cache name, so every
 * build automatically invalidates the previous cache.
 *
 * Usage: node tools/build-precache.mjs
 */

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Shell files that are not emitted by tsc but must still work offline. */
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/tokens.css',
  './styles/components.css',
  './styles/pages.css',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
];

/** Included in the cache list but excluded from the hash (it is the output). */
const SELF_ASSET = './precache-manifest.js';

function walk(directory) {
  const out = [];
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (entry.endsWith('.js')) out.push(full);
  }
  return out;
}

const distDir = join(ROOT, 'dist');
const modules = walk(distDir)
  .map((file) => `./${relative(ROOT, file).split('\\').join('/')}`)
  .sort();

if (modules.length === 0) {
  console.error('No modules found in dist/. Run `npm run build` first.');
  process.exit(1);
}

const hash = createHash('sha256');
for (const asset of [...STATIC_ASSETS.filter((a) => a !== './'), ...modules]) {
  try {
    hash.update(readFileSync(join(ROOT, asset)));
  } catch {
    console.warn(`[precache] missing asset skipped: ${asset}`);
  }
}
const build = hash.digest('hex').slice(0, 12);

const assets = [...STATIC_ASSETS, SELF_ASSET, ...modules];

const contents = `/* GENERATED FILE — do not edit. Run: npm run precache */
self.__MOMENTUM_BUILD = ${JSON.stringify(build)};
self.__MOMENTUM_PRECACHE = ${JSON.stringify(assets, null, 2)};
`;

writeFileSync(join(ROOT, 'precache-manifest.js'), contents, 'utf8');
console.log(
  `wrote precache-manifest.js — build ${build}, ${assets.length} assets (${modules.length} modules)`,
);
