/**
 * Deterministic PRNG (mulberry32) with FNV-1a string hashing and independent substreams.
 * Zero Math.random() inside src/core.
 */

export interface PRNG {
  next(): number; // [0, 1)
  range(min: number, max: number): number;
  int(minInclusive: number, maxInclusive: number): number;
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  fork(label: string): PRNG;
}

export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createPRNG(seed: string | number): PRNG {
  let state = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
  if (state === 0) state = 0x9e3779b9;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const range = (min: number, max: number): number => min + (max - min) * next();

  const int = (minInclusive: number, maxInclusive: number): number => {
    if (maxInclusive <= minInclusive) return minInclusive;
    return minInclusive + Math.floor(next() * (maxInclusive - minInclusive + 1));
  };

  const chance = (probability: number): boolean => next() < probability;

  const pick = <T,>(items: readonly T[]): T => {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty array');
    }
    return items[Math.floor(next() * items.length)];
  };

  const shuffle = <T,>(items: readonly T[]): T[] => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const fork = (label: string): PRNG => {
    const base = typeof seed === 'number' ? String(seed) : seed;
    return createPRNG(`${base}::${label}`);
  };

  return { next, range, int, chance, pick, shuffle, fork };
}

/**
 * Generates a fresh random seed using Web Crypto (safe fallback to timestamp hash if unavailable).
 */
export function generateSeed(): string {
  const bytes = new Uint8Array(4);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    let t = Date.now() >>> 0;
    for (let i = 0; i < 4; i++) {
      bytes[i] = t & 0xff;
      t >>>= 8;
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Deck-style picker: cycles through all items without repeats until exhausted,
 * and avoids repeating the last emitted item across reshuffles when items.length > 1.
 */
export class Deck<T> {
  private readonly items: readonly T[];
  private readonly prng: PRNG;
  private readonly getKey: (item: T) => string;
  private queue: T[] = [];
  private lastKey: string | null = null;

  constructor(items: readonly T[], prng: PRNG, getKey: (item: T) => string = (x) => String(x)) {
    this.items = [...items];
    this.prng = prng;
    this.getKey = getKey;
  }

  draw(): T | null {
    if (this.items.length === 0) return null;
    if (this.queue.length === 0) {
      this.queue = this.prng.shuffle(this.items);
      if (this.queue.length > 1 && this.lastKey !== null && this.getKey(this.queue[0]) === this.lastKey) {
        // Swap first element with another so we never repeat immediately across reshuffle
        const swapIdx = 1 + Math.floor(this.prng.next() * (this.queue.length - 1));
        [this.queue[0], this.queue[swapIdx]] = [this.queue[swapIdx], this.queue[0]];
      }
    }
    const item = this.queue.shift()!;
    this.lastKey = this.getKey(item);
    return item;
  }
}
