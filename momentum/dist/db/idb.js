/**
 * Minimal promise wrapper around IndexedDB.
 *
 * Nothing outside `src/db` touches IndexedDB directly. If the browser refuses
 * to open a database (private mode, disabled storage, corrupted profile) the
 * adapter degrades to an in-memory store so the UI keeps working instead of
 * showing a white screen — the app surfaces a discreet warning in that case.
 */
import { ALL_STORES, DB_NAME, DB_VERSION, applyMigrations } from './schema.js';
const memoryStores = new Map();
/** Reads the primary key out of a record without weakening public types. */
function primaryKeyOf(store, value) {
    const key = value[keyPathFor(store)];
    return typeof key === 'string' || typeof key === 'number' ? key : null;
}
let database = null;
let status = { mode: 'indexeddb', reason: null };
let openPromise = null;
export function storageStatus() {
    return status;
}
function memoryStore(name) {
    const existing = memoryStores.get(name);
    if (existing)
        return existing;
    const created = new Map();
    memoryStores.set(name, created);
    return created;
}
function fallbackToMemory(reason) {
    if (status.mode !== 'memory') {
        status = { mode: 'memory', reason };
    }
    return null;
}
function keyPathFor(name) {
    return name === 'dailyEntries' ? 'date' : 'id';
}
/** Opens (and migrates) the database once. Resolves null when unavailable. */
export function openDatabase() {
    if (database)
        return Promise.resolve(database);
    if (openPromise)
        return openPromise;
    openPromise = new Promise((resolve) => {
        if (typeof indexedDB === 'undefined') {
            resolve(fallbackToMemory('IndexedDB is not available in this browser.'));
            return;
        }
        let request;
        try {
            request = indexedDB.open(DB_NAME, DB_VERSION);
        }
        catch (error) {
            resolve(fallbackToMemory(error instanceof Error ? error.message : 'IndexedDB could not be opened.'));
            return;
        }
        request.onupgradeneeded = (event) => {
            const db = request.result;
            try {
                applyMigrations(db, event.oldVersion);
            }
            catch (error) {
                // Surface the failure through onerror rather than throwing here.
                request.transaction?.abort();
                fallbackToMemory(error instanceof Error ? error.message : 'Database migration failed.');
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
            resolve(fallbackToMemory(request.error?.message ?? 'Local storage was blocked by the browser.'));
        };
        request.onblocked = () => {
            resolve(fallbackToMemory('Another tab is upgrading the database.'));
        };
    });
    return openPromise;
}
function runTransaction(stores, mode, work) {
    return openDatabase().then((db) => {
        if (!db)
            return Promise.reject(new Error('memory'));
        return new Promise((resolve, reject) => {
            let tx;
            try {
                tx = db.transaction(stores, mode);
            }
            catch (error) {
                reject(error instanceof Error ? error : new Error('Transaction failed'));
                return;
            }
            let result;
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
            Promise.resolve(work(tx)).then((value) => {
                result = value;
            }, (error) => {
                if (!settled) {
                    settled = true;
                    reject(error instanceof Error ? error : new Error('Transaction failed'));
                }
                try {
                    tx.abort();
                }
                catch {
                    /* already finished */
                }
            });
        });
    });
}
function wrapRequest(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('Request failed'));
    });
}
/* ------------------------------------------------------------------ */
/* Public API                                                         */
/* ------------------------------------------------------------------ */
export async function getAll(store) {
    try {
        return await runTransaction([store], 'readonly', (tx) => wrapRequest(tx.objectStore(store).getAll()));
    }
    catch {
        return [...memoryStore(store).values()];
    }
}
export async function get(store, key) {
    try {
        const value = await runTransaction([store], 'readonly', (tx) => wrapRequest(tx.objectStore(store).get(key)));
        return value ?? null;
    }
    catch {
        return memoryStore(store).get(key) ?? null;
    }
}
export async function put(store, value) {
    try {
        await runTransaction([store], 'readwrite', (tx) => wrapRequest(tx.objectStore(store).put(value)));
    }
    catch {
        const key = primaryKeyOf(store, value);
        if (key !== null)
            memoryStore(store).set(key, value);
    }
}
export async function putMany(store, values) {
    if (values.length === 0)
        return;
    try {
        await runTransaction([store], 'readwrite', (tx) => {
            const objectStore = tx.objectStore(store);
            for (const value of values)
                objectStore.put(value);
            return true;
        });
    }
    catch {
        const map = memoryStore(store);
        for (const value of values) {
            const key = primaryKeyOf(store, value);
            if (key !== null)
                map.set(key, value);
        }
    }
}
export async function remove(store, key) {
    try {
        await runTransaction([store], 'readwrite', (tx) => wrapRequest(tx.objectStore(store).delete(key)));
    }
    catch {
        memoryStore(store).delete(key);
    }
}
export async function removeMany(store, keys) {
    if (keys.length === 0)
        return;
    try {
        await runTransaction([store], 'readwrite', (tx) => {
            const objectStore = tx.objectStore(store);
            for (const key of keys)
                objectStore.delete(key);
            return true;
        });
    }
    catch {
        const map = memoryStore(store);
        for (const key of keys)
            map.delete(key);
    }
}
export async function clearStore(store) {
    try {
        await runTransaction([store], 'readwrite', (tx) => wrapRequest(tx.objectStore(store).clear()));
    }
    catch {
        memoryStore(store).clear();
    }
}
export async function clearAll() {
    for (const store of ALL_STORES) {
        await clearStore(store);
    }
}
/** Query a store through one of its indexes. */
export async function getAllByIndex(store, indexName, value) {
    try {
        return await runTransaction([store], 'readonly', (tx) => wrapRequest(tx.objectStore(store).index(indexName).getAll(value)));
    }
    catch {
        return [];
    }
}
//# sourceMappingURL=idb.js.map