/**
 * Minimal promise wrapper around IndexedDB.
 *
 * Nothing outside `src/db` touches IndexedDB directly. If the browser refuses
 * to open a database (private mode, disabled storage, corrupted profile) the
 * adapter degrades to an in-memory store so the UI keeps working instead of
 * showing a white screen — the app surfaces a discreet warning in that case.
 */

import type { StoreName } from './schema.js';
import { ALL_STORES, DB_NAME, DB_VERSION, applyMigrations } from './schema.js';

export type StorageMode = 'indexeddb' | 'memory';

export interface StorageStatus {
  mode: StorageMode;
  /** Human-readable reason when the mode is "memory". */
  reason: string | null;
}

/** Row shape used only by the in-memory fallback. */
type Row = Record<string, unknown>;

const memoryStores = new Map<StoreName, Map<IDBValidKey, Row>>();

/** Reads the primary key out of a record without weakening public types. */
function primaryKeyOf(store: StoreName, value: object): IDBValidKey | null {
  const key = (value as Row)[keyPathFor(store)];
  return typeof key === 'string' || typeof key === 'number' ? key : null;
}

let database: IDBDatabase | null = null;
let status: StorageStatus = { mode: 'indexeddb', reason: null };
let openPromise: Promise<IDBDatabase | null> | null = null;

export function storageStatus(): StorageStatus {
  return status;
}

function memoryStore(name: StoreName): Map<IDBValidKey, Row> {
  const existing = memoryStores.get(name);
  if (existing) return existing;
  const created = new Map<IDBValidKey, Row>();
  memoryStores.set(name, created);
  return created;
}

function fallbackToMemory(reason: string): null {
  if (status.mode !== 'memory') {
    status = { mode: 'memory', reason };
  }
  return null;
}

function keyPathFor(name: StoreName): string {
  return name === 'dailyEntries' ? 'date' : 'id';
}

/** Opens (and migrates) the database once. Resolves null when unavailable. */
export function openDatabase(): Promise<IDBDatabase | null> {
  if (database) return Promise.resolve(database);
  if (openPromise) return openPromise;

  openPromise = new Promise<IDBDatabase | null>((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(fallbackToMemory('IndexedDB is not available in this browser.'));
      return;
    }

    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      resolve(
        fallbackToMemory(
          error instanceof Error ? error.message : 'IndexedDB could not be opened.',
        ),
      );
      return;
    }

    request.onupgradeneeded = (event) => {
      const db = request.result;
      try {
        applyMigrations(db, event.oldVersion);
      } catch (error) {
        // Surface the failure through onerror rather than throwing here.
        request.transaction?.abort();
        fallbackToMemory(
          error instanceof Error ? error.message : 'Database migration failed.',
        );
      }
    };

    request.onsuccess = () => {
      database = request.result;
      database.onversionchange = () => {
        database?.close();
        database = null;
        openPromise = null;
      };
      resolve(database);
    };

    request.onerror = () => {
      resolve(
        fallbackToMemory(
          request.error?.message ?? 'Local storage was blocked by the browser.',
        ),
      );
    };

    request.onblocked = () => {
      resolve(fallbackToMemory('Another tab is upgrading the database.'));
    };
  });

  return openPromise;
}

function runTransaction<T>(
  stores: StoreName[],
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  return openDatabase().then((db) => {
    if (!db) return Promise.reject(new Error('memory'));
    return new Promise<T>((resolve, reject) => {
      let tx: IDBTransaction;
      try {
        tx = db.transaction(stores, mode);
      } catch (error) {
        reject(error instanceof Error ? error : new Error('Transaction failed'));
        return;
      }
      let result: T;
      let settled = false;
      tx.oncomplete = () => {
        if (!settled) {
          settled = true;
          resolve(result);
        }
      };
      tx.onerror = () => {
        if (!settled) {
          settled = true;
          reject(tx.error ?? new Error('Transaction error'));
        }
      };
      tx.onabort = () => {
        if (!settled) {
          settled = true;
          reject(tx.error ?? new Error('Transaction aborted'));
        }
      };
      Promise.resolve(work(tx)).then(
        (value) => {
          result = value;
        },
        (error: unknown) => {
          if (!settled) {
            settled = true;
            reject(error instanceof Error ? error : new Error('Transaction failed'));
          }
          try {
            tx.abort();
          } catch {
            /* already finished */
          }
        },
      );
    });
  });
}

function wrapRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Request failed'));
  });
}

/* ------------------------------------------------------------------ */
/* Public API                                                         */
/* ------------------------------------------------------------------ */

export async function getAll<T>(store: StoreName): Promise<T[]> {
  try {
    return await runTransaction([store], 'readonly', (tx) =>
      wrapRequest<T[]>(tx.objectStore(store).getAll() as IDBRequest<T[]>),
    );
  } catch {
    return [...memoryStore(store).values()] as unknown as T[];
  }
}

export async function get<T>(store: StoreName, key: IDBValidKey): Promise<T | null> {
  try {
    const value = await runTransaction([store], 'readonly', (tx) =>
      wrapRequest<T | undefined>(
        tx.objectStore(store).get(key) as IDBRequest<T | undefined>,
      ),
    );
    return value ?? null;
  } catch {
    return (memoryStore(store).get(key) as T | undefined) ?? null;
  }
}

export async function put<T extends object>(store: StoreName, value: T): Promise<void> {
  try {
    await runTransaction([store], 'readwrite', (tx) =>
      wrapRequest(tx.objectStore(store).put(value)),
    );
  } catch {
    const key = primaryKeyOf(store, value);
    if (key !== null) memoryStore(store).set(key, value as Row);
  }
}

export async function putMany<T extends object>(
  store: StoreName,
  values: readonly T[],
): Promise<void> {
  if (values.length === 0) return;
  try {
    await runTransaction([store], 'readwrite', (tx) => {
      const objectStore = tx.objectStore(store);
      for (const value of values) objectStore.put(value);
      return true;
    });
  } catch {
    const map = memoryStore(store);
    for (const value of values) {
      const key = primaryKeyOf(store, value);
      if (key !== null) map.set(key, value as Row);
    }
  }
}

export async function remove(store: StoreName, key: IDBValidKey): Promise<void> {
  try {
    await runTransaction([store], 'readwrite', (tx) =>
      wrapRequest(tx.objectStore(store).delete(key)),
    );
  } catch {
    memoryStore(store).delete(key);
  }
}

export async function removeMany(store: StoreName, keys: IDBValidKey[]): Promise<void> {
  if (keys.length === 0) return;
  try {
    await runTransaction([store], 'readwrite', (tx) => {
      const objectStore = tx.objectStore(store);
      for (const key of keys) objectStore.delete(key);
      return true;
    });
  } catch {
    const map = memoryStore(store);
    for (const key of keys) map.delete(key);
  }
}

export async function clearStore(store: StoreName): Promise<void> {
  try {
    await runTransaction([store], 'readwrite', (tx) =>
      wrapRequest(tx.objectStore(store).clear()),
    );
  } catch {
    memoryStore(store).clear();
  }
}

export async function clearAll(): Promise<void> {
  for (const store of ALL_STORES) {
    await clearStore(store);
  }
}

/** Query a store through one of its indexes. */
export async function getAllByIndex<T>(
  store: StoreName,
  indexName: string,
  value: IDBValidKey,
): Promise<T[]> {
  try {
    return await runTransaction([store], 'readonly', (tx) =>
      wrapRequest<T[]>(
        tx.objectStore(store).index(indexName).getAll(value) as IDBRequest<T[]>,
      ),
    );
  } catch {
    return [];
  }
}
