import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSessionTimeline } from '../core/timelineBuilder';
import { DEFAULT_SETTINGS, type Manifest, type VoiceCueEvent } from '../core/types';

const manifestPath = path.resolve(process.cwd(), 'public', 'manifest.json');
const manifest: Manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

describe('timelineBuilder & properties', () => {
  it('is deterministic for identical seed and settings', () => {
    const settings = { ...DEFAULT_SETTINGS, seed: 'alpha-123' };
    const t1 = buildSessionTimeline(manifest, settings);
    const t2 = buildSessionTimeline(manifest, settings);
    expect(t1.phases.map((p) => p.events.map((e) => e.id))).toEqual(
      t2.phases.map((p) => p.events.map((e) => e.id)),
    );
  });

  it('always includes all 4 safety phrases in intro', () => {
    const tl = buildSessionTimeline(manifest, { ...DEFAULT_SETTINGS, seed: 'safe-1' });
    const intro = tl.phases[0];
    expect(intro.phase).toBe('intro');
    const safetyMeanings = intro.events
      .filter((e): e is VoiceCueEvent => e.type === 'voice' && Boolean(e.isSafety))
      .map((e) => e.entry.meaning)
      .sort();
    expect(safetyMeanings).toEqual(['no_force', 'position', 'stop', 'water']);
  });

  it('handles rounds=1 with round_final', () => {
    const tl = buildSessionTimeline(manifest, {
      ...DEFAULT_SETTINGS,
      rounds: 1,
      cycles: 10,
      seed: 'one-round',
    });
    const ann = tl.phases.find((p) => p.phase === 'roundAnnounce');
    expect(ann).toBeDefined();
    const voice = ann!.events.find((e): e is VoiceCueEvent => e.type === 'voice');
    expect(voice?.entry.meaning).toBe('round_final');
  });

  it('always speaks an inhale anchor on cycle 1 across all tempos', () => {
    for (const tempo of ['fast', 'medium', 'slow'] as const) {
      const tl = buildSessionTimeline(manifest, {
        ...DEFAULT_SETTINGS,
        rounds: 3,
        cycles: 20,
        tempo,
        skipIntro: true,
        seed: `anchor-${tempo}`,
      });
      const breathingPhases = tl.phases.filter((p) => p.phase === 'breathing');
      expect(breathingPhases.length).toBe(3);
      for (const bp of breathingPhases) {
        const voices = bp.events.filter((e): e is VoiceCueEvent => e.type === 'voice');
        expect(voices[0]?.entry.id).toBe('breath__anchors__in__v02');
        expect(voices[0]?.atSec).toBe(0);
        expect(voices[1]?.entry.id).toBe('breath__anchors__out__v02');
      }
    }
  });

  it('places retention warnings and recovery countdown in clean order without drops', () => {
    for (const sec of [30, 45, 60, 90, 120]) {
      const tl = buildSessionTimeline(manifest, {
        ...DEFAULT_SETTINGS,
        rounds: 1,
        cycles: 10,
        retentionMode: 'timer',
        retentionSharedSec: sec,
        skipIntro: true,
        seed: `ret-order-${sec}`,
      });
      const ret = tl.phases.find((p) => p.phase === 'retention')!;
      const meanings = ret.events
        .filter((e): e is VoiceCueEvent => e.type === 'voice')
        .map((e) => e.entry.meaning);
      expect(meanings).toContain('left_10s');
      expect(meanings).toContain('to_recovery');
      expect(meanings).toContain('num_05');
      expect(meanings).toContain('num_01');
      if (sec >= 60) expect(meanings).toContain('left_30s');
      if (sec >= 120) expect(meanings).toContain('left_60s');
      // Verify exact sequence: left_10s before to_recovery before num_05
      const i10 = meanings.indexOf('left_10s');
      const iRec = meanings.indexOf('to_recovery');
      const i5 = meanings.indexOf('num_05');
      expect(i10).toBeLessThan(iRec);
      expect(iRec).toBeLessThan(i5);
    }
  });

  it('schedules gentle periodic reminders in manual retention mode', () => {
    const tl = buildSessionTimeline(manifest, {
      ...DEFAULT_SETTINGS,
      rounds: 1,
      cycles: 10,
      retentionMode: 'manual',
      skipIntro: true,
      seed: 'manual-rem-1',
    });
    const ret = tl.phases.find((p) => p.phase === 'retention')!;
    const reminders = ret.events.filter(
      (e): e is VoiceCueEvent =>
        e.type === 'voice' && (e.entry.meaning === 'manual' || e.entry.meaning === 'permission'),
    );
    expect(reminders.length).toBeGreaterThanOrEqual(5);
  });

  it('property: never overlaps voice events across randomized settings', () => {
    const configs = [
      { rounds: 1, cycles: 10, tempo: 'fast' as const, retentionMode: 'timer' as const, retentionSharedSec: 15 },
      { rounds: 3, cycles: 11, tempo: 'medium' as const, retentionMode: 'ladder' as const, retentionLadderSec: [30, 60, 90] },
      { rounds: 2, cycles: 30, tempo: 'slow' as const, retentionMode: 'manual' as const },
      { rounds: 11, cycles: 20, tempo: 'medium' as const, retentionMode: 'timer' as const, retentionSharedSec: 60 },
    ];

    for (let i = 0; i < configs.length; i++) {
      const tl = buildSessionTimeline(manifest, {
        ...DEFAULT_SETTINGS,
        ...configs[i],
        seed: `prop-${i}`,
      });
      for (const phase of tl.phases) {
        const voices = phase.events
          .filter((e): e is VoiceCueEvent => e.type === 'voice')
          .sort((a, b) => a.atSec - b.atSec);
        for (let j = 1; j < voices.length; j++) {
          const prevEnd = voices[j - 1].atSec + voices[j - 1].durationSec;
          const curStart = voices[j].atSec;
          expect(curStart + 0.01).toBeGreaterThanOrEqual(prevEnd);
        }
      }
    }
  });
});
