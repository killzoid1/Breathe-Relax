import { describe, expect, it } from 'vitest';
import { MelodyGenerator } from '../audio/melodyGenerator';
import { isNoteInKey } from '../core/notes';
import { createPRNG } from '../core/prng';
import type { InstrumentEntry } from '../core/types';

describe('MelodyGenerator', () => {
  it('generates deterministic motifs with synth fallback when instruments are empty', () => {
    const g1 = new MelodyGenerator(createPRNG('mel-seed'), [], 'dmin');
    const g2 = new MelodyGenerator(createPRNG('mel-seed'), [], 'dmin');
    expect(g1.hasRecordedSamples).toBe(false);
    expect(g1.generateMotif('breathing')).toEqual(g2.generateMotif('breathing'));
  });

  it('filters recorded instrument notes to match pad key', () => {
    const instruments: InstrumentEntry[] = [
      { id: '1', path: 'a', instrument: 'handpan', note: 'd3', midi: 50, variant: 1, durationSec: 2, sizeBytes: 100 },
      { id: '2', path: 'b', instrument: 'handpan', note: 'ds3', midi: 51, variant: 1, durationSec: 2, sizeBytes: 100 },
      { id: '3', path: 'c', instrument: 'handpan', note: 'f3', midi: 53, variant: 1, durationSec: 2, sizeBytes: 100 },
    ];
    const gen = new MelodyGenerator(createPRNG('filter-seed'), instruments, 'dmin');
    expect(gen.hasRecordedSamples).toBe(true);
    for (let i = 0; i < 10; i++) {
      const motif = gen.generateMotif('retention');
      for (const n of motif.notes) {
        expect(n.instrumentEntry).not.toBeNull();
        expect(isNoteInKey(n.instrumentEntry!.note, 'dmin')).toBe(true);
      }
    }
  });
});
