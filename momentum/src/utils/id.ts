/** Unique identifiers. Never derived from array indexes. */

let counter = 0;

/**
 * Collision-resistant id: time component (sortable) + counter + randomness.
 * Uses `crypto.randomUUID` when available, otherwise a robust fallback so the
 * same code works in Node (tests) and every browser.
 */
export function createId(prefix = 'id'): string {
  const cryptoRef: Crypto | undefined =
    typeof globalThis.crypto === 'undefined' ? undefined : globalThis.crypto;

  if (cryptoRef && typeof cryptoRef.randomUUID === 'function') {
    return `${prefix}_${cryptoRef.randomUUID()}`;
  }

  counter = (counter + 1) % 1_000_000;
  const time = Date.now().toString(36);
  const seq = counter.toString(36).padStart(4, '0');
  const rand = Math.floor(Math.random() * 0x7fff_ffff).toString(36);
  return `${prefix}_${time}${seq}${rand}`;
}

/** Deterministic key for a habit/day pair. */
export function completionId(habitId: string, date: string): string {
  return `${habitId}|${date}`;
}
