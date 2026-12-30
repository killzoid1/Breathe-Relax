import { getPentatonicMidiScale, isNoteInKey } from '../core/notes';
import type { PRNG } from '../core/prng';
import type { ActivePhase, InstrumentEntry } from '../core/types';

export interface MelodyNoteEvent {
  atOffsetSec: number; // offset within motif
  midi: number;
  instrumentEntry: InstrumentEntry | null; // null = synth pluck fallback
  velocity: number;
  pan: number;
}

export interface MelodyMotif {
  notes: MelodyNoteEvent[];
  nextPauseSec: number;
}

/**
 * Deterministic procedural motif generator (2-5 notes, stepwise motion bias,
 * pentatonic filtering matching selected pad key, phase-aware density).
 */
export class MelodyGenerator {
  private readonly prng: PRNG;
  private readonly compatibleSamples: InstrumentEntry[];
  private readonly availableMidi: number[];
  private lastMidi: number | null = null;
  private lastSampleId: string | null = null;

  constructor(prng: PRNG, allInstruments: readonly InstrumentEntry[], padKey: string) {
    this.prng = prng;
    this.compatibleSamples = allInstruments.filter((inst) => isNoteInKey(inst.note, padKey));

    if (this.compatibleSamples.length > 0) {
      const midiSet = new Set(this.compatibleSamples.map((s) => s.midi));
      this.availableMidi = [...midiSet].sort((a, b) => a - b);
    } else {
      this.availableMidi = getPentatonicMidiScale(padKey, 3);
    }
  }

  get hasRecordedSamples(): boolean {
    return this.compatibleSamples.length > 0;
  }

  generateMotif(phase: ActivePhase): MelodyMotif {
    // Phase-aware density & pause
    let noteCount = 3;
    let pauseRange: [number, number] = [4.5, 9.0];
    let stepSpacing: [number, number] = [0.65, 1.4];
    let baseVelocity = 0.24;
    let ascendingBias = false;

    switch (phase) {
      case 'breathing':
        noteCount = this.prng.int(2, 4);
        pauseRange = [3.5, 7.5];
        stepSpacing = [0.6, 1.25];
        baseVelocity = 0.22;
        break;
      case 'retention':
        noteCount = this.prng.int(1, 3);
        pauseRange = [8.0, 14.0];
        stepSpacing = [1.2, 2.4];
        baseVelocity = 0.16;
        break;
      case 'recoveryInhale':
      case 'recoveryHold':
        noteCount = this.prng.int(3, 5);
        pauseRange = [4.0, 7.0];
        stepSpacing = [0.55, 1.0];
        baseVelocity = 0.25;
        ascendingBias = true;
        break;
      case 'outro':
        noteCount = this.prng.int(1, 2);
        pauseRange = [9.0, 15.0];
        stepSpacing = [1.4, 2.6];
        baseVelocity = 0.14;
        break;
      default:
        noteCount = this.prng.int(2, 3);
        pauseRange = [5.0, 9.5];
        break;
    }

    const scaleLen = this.availableMidi.length;
    if (scaleLen === 0) {
      return { notes: [], nextPauseSec: this.prng.range(pauseRange[0], pauseRange[1]) };
    }

    // Choose starting scale degree (avoid immediate repeat of last note when possible)
    let idx = ascendingBias
      ? this.prng.int(0, Math.max(0, Math.floor(scaleLen / 2)))
      : this.prng.int(0, scaleLen - 1);

    if (scaleLen > 1 && this.lastMidi !== null && this.availableMidi[idx] === this.lastMidi) {
      idx = (idx + 1) % scaleLen;
    }

    const notes: MelodyNoteEvent[] = [];
    let offset = 0;

    for (let i = 0; i < noteCount; i++) {
      const midi = this.availableMidi[idx];
      let sample: InstrumentEntry | null = null;
      if (this.compatibleSamples.length > 0) {
        let candidates = this.compatibleSamples.filter((s) => s.midi === midi);
        if (candidates.length > 1 && this.lastSampleId) {
          const withoutLast = candidates.filter((s) => s.id !== this.lastSampleId);
          if (withoutLast.length > 0) candidates = withoutLast;
        }
        sample = candidates.length > 0 ? this.prng.pick(candidates) : null;
        if (sample) this.lastSampleId = sample.id;
      }

      notes.push({
        atOffsetSec: offset,
        midi,
        instrumentEntry: sample,
        velocity: Math.max(0.08, Math.min(0.45, baseVelocity + this.prng.range(-0.05, 0.05))),
        pan: this.prng.range(-0.35, 0.35),
      });
      this.lastMidi = midi;

      offset += this.prng.range(stepSpacing[0], stepSpacing[1]);

      // Stepwise motion bias: mostly -1 or +1, occasionally leap
      if (ascendingBias) {
        idx = Math.min(scaleLen - 1, idx + (this.prng.chance(0.75) ? 1 : 2));
      } else {
        const step = this.prng.chance(0.75)
          ? this.prng.chance(0.5)
            ? 1
            : -1
          : this.prng.chance(0.5)
            ? 2
            : -2;
        idx = Math.max(0, Math.min(scaleLen - 1, idx + step));
      }
    }

    return {
      notes,
      nextPauseSec: this.prng.range(pauseRange[0], pauseRange[1]),
    };
  }
}
