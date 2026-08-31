/** IndexedDB schema definition and versioning. */

export const DB_NAME = 'momentum';

/**
 * Bump this when the object stores change and add a matching branch in
 * `applyMigrations`. Existing data is never dropped by a migration.
 */
export const DB_VERSION = 1;

export const STORES = {
  categories: 'categories',
  habits: 'habits',
  completions: 'completions',
  dailyEntries: 'dailyEntries',
  goals: 'goals',
  xpEvents: 'xpEvents',
  meta: 'meta',
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

export const ALL_STORES: StoreName[] = [
  STORES.categories,
  STORES.habits,
  STORES.completions,
  STORES.dailyEntries,
  STORES.goals,
  STORES.xpEvents,
  STORES.meta,
];

/** Keys used inside the `meta` store (singleton rows). */
export const META_KEYS = {
  profile: 'profile',
  settings: 'settings',
} as const;

/**
 * Creates / upgrades object stores. Runs inside a `versionchange`
 * transaction, so it must stay synchronous.
 */
export function applyMigrations(db: IDBDatabase, oldVersion: number): void {
  if (oldVersion < 1) {
    db.createObjectStore(STORES.categories, { keyPath: 'id' });
    db.createObjectStore(STORES.habits, { keyPath: 'id' });

    const completions = db.createObjectStore(STORES.completions, { keyPath: 'id' });
    completions.createIndex('by_date', 'date', { unique: false });
    completions.createIndex('by_habit', 'habitId', { unique: false });

    db.createObjectStore(STORES.dailyEntries, { keyPath: 'date' });
    db.createObjectStore(STORES.goals, { keyPath: 'id' });

    const xpEvents = db.createObjectStore(STORES.xpEvents, { keyPath: 'id' });
    xpEvents.createIndex('by_date', 'date', { unique: false });

    db.createObjectStore(STORES.meta, { keyPath: 'id' });
  }
}
