import { describe, expect, it } from 'vitest';
import { createPRNG, Deck } from '../core/prng';

describe('PRNG & Deck', () => {
  it('produces identical sequence for identical seed', () => {
    const a = createPRNG('test-seed');
    const b = createPRNG('test-seed');
    const seqA = Array.from({ length: 10 }, () => a.next());
    const seqB = Array.from({ length: 10 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('produces different sequences for different seeds', () => {
    const a = createPRNG('seed-1');
    const b = createPRNG('seed-2');
    expect(a.next()).not.toBe(b.next());
  });

  it('keeps forked substreams independent', () => {
    const r1 = createPRNG('master');
    const v1 = r1.fork('voice');
    const r2 = createPRNG('master');
    const m2 = r2.fork('melody');
    m2.next();
    m2.next();
    const v2 = r2.fork('voice');
    expect(v1.next()).toBe(v2.next());
  });

  it('Deck avoids immediate repeat across reshuffle', () => {
    const deck = new Deck(['a', 'b', 'c'], createPRNG('deck-seed'));
    let prev: string | null = null;
    for (let i = 0; i < 30; i++) {
      const cur = deck.draw();
      expect(cur).not.toBeNull();
      if (prev !== null) {
        expect(cur).not.toBe(prev);
      }
      prev = cur;
    }
  });
});
