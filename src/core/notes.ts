/**
 * Note parser and pentatonic scale compatibility checker.
 * Convention from contract: sharp is encoded as `s` (e.g., `cs4` = C#4, `fs3` = F#3).
 */

const PITCH_TO_SEMITONE: Record<string, number> = {
  c: 0,
  cs: 1,
  d: 2,
  ds: 3,
  e: 4,
  f: 5,
  fs: 6,
  g: 7,
  gs: 8,
  a: 9,
  as: 10,
  b: 11,
};

const MINOR_PENTATONIC = [0, 3, 5, 7, 10];
const MAJOR_PENTATONIC = [0, 2, 4, 7, 9];

export interface ParsedNote {
  pitchClass: number; // 0..11
  octave: number;
  midi: number;
  frequencyHz: number;
}

export function parseNote(noteStr: string): ParsedNote | null {
  const m = /^([a-g]s?)(\d)$/i.exec(noteStr.trim());
  if (!m) return null;
  const pitch = m[1].toLowerCase();
  const octave = Number(m[2]);
  if (!(pitch in PITCH_TO_SEMITONE)) return null;
  const pitchClass = PITCH_TO_SEMITONE[pitch];
  const midi = (octave + 1) * 12 + pitchClass;
  const frequencyHz = 440 * Math.pow(2, (midi - 69) / 12);
  return { pitchClass, octave, midi, frequencyHz };
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface ParsedKey {
  rootPitchClass: number;
  mode: 'minor' | 'major';
  pitchClasses: number[];
}

/**
 * Parses pad key names like `dmin`, `amin`, `cmaj`, `fsmin`, or bare `d` (bare = major).
 */
export function parsePadKey(keyStr: string): ParsedKey {
  const lower = keyStr.trim().toLowerCase();
  const m = /^([a-g]s?)(min|maj)?$/i.exec(lower);
  if (!m) {
    // Fallback to D minor (default contract key)
    return {
      rootPitchClass: 2,
      mode: 'minor',
      pitchClasses: MINOR_PENTATONIC.map((i) => (2 + i) % 12),
    };
  }
  const rootName = m[1].toLowerCase();
  const modeToken = m[2]?.toLowerCase();
  const root = PITCH_TO_SEMITONE[rootName] ?? 2;
  const mode: 'minor' | 'major' = modeToken === 'min' ? 'minor' : 'major';
  const intervals = mode === 'minor' ? MINOR_PENTATONIC : MAJOR_PENTATONIC;
  return {
    rootPitchClass: root,
    mode,
    pitchClasses: intervals.map((i) => (root + i) % 12),
  };
}

export function isNoteInKey(noteStr: string, keyStr: string): boolean {
  const note = parseNote(noteStr);
  if (!note) return false;
  const key = parsePadKey(keyStr);
  return key.pitchClasses.includes(note.pitchClass);
}

/**
 * Returns synthetic pentatonic MIDI notes around octave 3-4 for fallback pluck melody.
 */
export function getPentatonicMidiScale(keyStr: string, baseOctave = 3): number[] {
  const key = parsePadKey(keyStr);
  const intervals = key.mode === 'minor' ? MINOR_PENTATONIC : MAJOR_PENTATONIC;
  const rootMidi = (baseOctave + 1) * 12 + key.rootPitchClass;
  const notes: number[] = [];
  for (const octOffset of [0, 12]) {
    for (const iv of intervals) {
      notes.push(rootMidi + octOffset + iv);
    }
  }
  return notes;
}
