import { describe, expect, it } from 'vitest';
import { getPentatonicMidiScale, isNoteInKey, parseNote, parsePadKey } from '../core/notes';

describe('notes and pentatonic compatibility', () => {
  it('parses sharps encoded with s', () => {
    const cs4 = parseNote('cs4');
    expect(cs4).not.toBeNull();
    expect(cs4!.midi).toBe(61);
    expect(parseNote('fs3')!.midi).toBe(54);
  });

  it('validates D minor pentatonic notes', () => {
    for (const n of ['d3', 'f3', 'g3', 'a3', 'c4']) {
      expect(isNoteInKey(n, 'dmin')).toBe(true);
    }
    expect(isNoteInKey('ds3', 'dmin')).toBe(false);
    expect(isNoteInKey('fs3', 'dmin')).toBe(false);
  });

  it('treats bare key without min/maj as major', () => {
    expect(parsePadKey('c').mode).toBe('major');
    expect(isNoteInKey('e4', 'c')).toBe(true);
    expect(isNoteInKey('ds4', 'c')).toBe(false);
  });

  it('builds synthetic pentatonic scale with 10 notes over two octaves', () => {
    const scale = getPentatonicMidiScale('dmin', 3);
    expect(scale.length).toBe(10);
    expect(scale[0]).toBe(50); // D3
  });
});
