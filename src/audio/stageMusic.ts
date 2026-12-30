import { createPRNG, type PRNG } from '../core/prng';
import type { ActivePhase } from '../core/types';
import type { StoppableHandle } from './synthFallback';

/**
 * Stage-aware ambient & neoclassical synth engine adapted from the user's
 * "Almost in F" generator (zero external CDN requests, 100% offline Web Audio API).
 *
 * Distinct musical character per BreathForge stage:
 * - intro / roundAnnounce: distant velvet synth bloom (calm grounding)
 * - breathing:             warm handpan motifs + mellow poly-keys + soft Gu bass pulse
 * - retention:             deep stillness — sparse bowed strings/organ swells + rare celesta
 * - recoveryInhale/Hold:   golden felt piano ascending arpeggio + blooming strings
 * - recoveryExhale/Bridge: gentle descending piano sigh
 * - outro:                 tranquillity fade — sparse felt piano + celesta harmonics
 */

export interface ChordDef {
  name: string;
  bass: number;
  tones: number[];
}

export const STAGE_CHORDS: Record<'dm_aeolian' | 'f_major' | 'f_lydian', ChordDef[]> = {
  dm_aeolian: [
    { name: 'Dm9', bass: 38, tones: [50, 53, 57, 60, 64, 69, 72] },
    { name: 'Bbmaj7', bass: 46, tones: [46, 53, 57, 58, 62, 65, 69] },
    { name: 'Fmaj7', bass: 41, tones: [53, 57, 60, 64, 65, 69, 72] },
    { name: 'Cadd9', bass: 36, tones: [48, 55, 60, 62, 64, 67, 72] },
    { name: 'Gm9', bass: 43, tones: [43, 50, 53, 58, 62, 65, 69] },
  ],
  f_major: [
    { name: 'Fmaj9', bass: 41, tones: [53, 57, 60, 64, 67, 69, 72] },
    { name: 'Dm9', bass: 38, tones: [50, 53, 57, 60, 64, 65, 69] },
    { name: 'Bbmaj7', bass: 46, tones: [46, 53, 57, 58, 62, 65, 69] },
    { name: 'C6/9', bass: 36, tones: [48, 55, 57, 60, 62, 64, 67] },
    { name: 'Am7', bass: 45, tones: [45, 52, 55, 60, 64, 67, 72] },
  ],
  f_lydian: [
    { name: 'Fmaj7#11', bass: 41, tones: [53, 57, 60, 64, 67, 71, 72] },
    { name: 'G/F', bass: 41, tones: [53, 55, 59, 62, 67, 71, 74] },
    { name: 'Em7', bass: 40, tones: [52, 55, 59, 62, 64, 67, 71] },
    { name: 'Am9', bass: 45, tones: [45, 52, 55, 59, 60, 64, 69] },
    { name: 'Cmaj9', bass: 36, tones: [48, 55, 59, 62, 64, 67, 72] },
  ],
};

function midiToFreq(midi: number, detuneCents = 0): number {
  return 440 * Math.pow(2, (midi - 69 + detuneCents / 100) / 12);
}

const organicNoiseCache = new WeakMap<AudioContext, AudioBuffer>();

function getOrganicNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const existing = organicNoiseCache.get(ctx);
  if (existing) return existing;
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * 3.0);
  const buf = ctx.createBuffer(1, len, rate);
  const data = buf.getChannelData(0);
  const rng = createPRNG(7717);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = rng.next() * 2 - 1;
    last = (last + 0.04 * white) / 1.04; // warm brownian air texture
    data[i] = last * 2.6;
  }
  organicNoiseCache.set(ctx, buf);
  return buf;
}

const reverbImpulseCache = new WeakMap<AudioContext, AudioBuffer>();

export function getCathedralReverbImpulse(ctx: AudioContext): AudioBuffer {
  const existing = reverbImpulseCache.get(ctx);
  if (existing) return existing;
  const seconds = 4.2;
  const decay = 2.6;
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  const rng = createPRNG(9001);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const n = rng.next() * 2 - 1;
      lp = lp * 0.72 + n * 0.28; // warm dark tail
      const env = Math.pow(1 - i / length, decay);
      const attack = i < rate * 0.03 ? i / (rate * 0.03) : 1;
      data[i] = lp * env * attack * 0.85;
    }
  }
  reverbImpulseCache.set(ctx, impulse);
  return impulse;
}

export interface ReverbSpace {
  input: GainNode;
  dispose(): void;
}

/**
 * Abbey Road conditioned cathedral reverb bus (HP 240Hz, LP 2200Hz so tails stay clean & warm).
 */
export function createReverbSpace(ctx: AudioContext, destination: AudioNode, wetLevel = 0.58): ReverbSpace {
  const input = ctx.createGain();
  const dry = ctx.createGain();
  dry.gain.value = 0.72;

  const revHP = ctx.createBiquadFilter();
  revHP.type = 'highpass';
  revHP.frequency.value = 240;

  const revLP = ctx.createBiquadFilter();
  revLP.type = 'lowpass';
  revLP.frequency.value = 2200;

  const convolver = ctx.createConvolver();
  convolver.buffer = getCathedralReverbImpulse(ctx);

  const wet = ctx.createGain();
  wet.gain.value = wetLevel;

  input.connect(dry);
  dry.connect(destination);

  input.connect(revHP);
  revHP.connect(revLP);
  revLP.connect(convolver);
  convolver.connect(wet);
  wet.connect(destination);

  return {
    input,
    dispose() {
      try {
        input.disconnect();
        dry.disconnect();
        revHP.disconnect();
        revLP.disconnect();
        convolver.disconnect();
        wet.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

function makeStopHandle(
  ctx: AudioContext,
  gainNode: GainNode,
  nodes: AudioScheduledSourceNode[],
): StoppableHandle {
  return {
    stop(fadeSec = 0.25) {
      const now = ctx.currentTime;
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), now);
      gainNode.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      const end = now + fadeSec + 0.04;
      for (const n of nodes) {
        try {
          n.stop(end);
        } catch {
          // ignore already stopped
        }
      }
    },
  };
}

function connectWithPan(ctx: AudioContext, source: AudioNode, dest: AudioNode, pan: number) {
  if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.65, Math.min(0.65, pan));
    source.connect(panner);
    panner.connect(dest);
  } else {
    source.connect(dest);
  }
}

export function playFeltPiano(
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  midi: number,
  durationSec: number,
  velocity: number,
  detuneCents: number,
  pan = 0,
): StoppableHandle {
  const start = Math.max(ctx.currentTime, startTime);
  const freq = midiToFreq(midi, detuneCents);
  const gainNode = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.65;
  filter.frequency.setValueAtTime(Math.min(2400, Math.max(820, freq * (3.0 + velocity * 2.2))), start);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(320, freq * 1.3),
    start + Math.min(1.6, durationSec * 0.45),
  );

  gainNode.gain.setValueAtTime(0.0001, start);
  gainNode.gain.linearRampToValueAtTime(velocity * 0.34, start + 0.008);
  gainNode.gain.exponentialRampToValueAtTime(velocity * 0.16, start + Math.min(0.85, durationSec * 0.25));
  gainNode.gain.exponentialRampToValueAtTime(0.0001, start + durationSec + 0.7);

  const osc1a = ctx.createOscillator();
  osc1a.type = 'triangle';
  osc1a.frequency.setValueAtTime(freq, start);

  const osc1b = ctx.createOscillator();
  osc1b.type = 'sine';
  osc1b.frequency.setValueAtTime(freq, start);
  osc1b.detune.setValueAtTime(1.8, start);
  const g1b = ctx.createGain();
  g1b.gain.value = 0.55;

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2.001, start);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.22, start);
  g2.gain.exponentialRampToValueAtTime(0.03, start + Math.min(1.1, durationSec * 0.35));

  const osc3 = ctx.createOscillator();
  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(freq * 3.004, start);
  const g3 = ctx.createGain();
  g3.gain.setValueAtTime(0.075, start);
  g3.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

  osc1a.connect(filter);
  osc1b.connect(g1b);
  g1b.connect(filter);
  osc2.connect(g2);
  g2.connect(filter);
  osc3.connect(g3);
  g3.connect(filter);
  filter.connect(gainNode);
  connectWithPan(ctx, gainNode, dest, pan);

  const stopAt = start + durationSec + 0.75;
  osc1a.start(start);
  osc1b.start(start);
  osc2.start(start);
  osc3.start(start);
  osc1a.stop(stopAt);
  osc1b.stop(stopAt);
  osc2.stop(stopAt);
  osc3.stop(stopAt);
  return makeStopHandle(ctx, gainNode, [osc1a, osc1b, osc2, osc3]);
}

export function playVelvetStrings(
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  midi: number,
  durationSec: number,
  velocity: number,
  detuneCents: number,
  pan = 0,
): StoppableHandle {
  const start = Math.max(ctx.currentTime, startTime);
  const freq = midiToFreq(midi, detuneCents);
  const envGain = ctx.createGain();
  const waveGain = ctx.createGain();
  waveGain.gain.setValueAtTime(0.84, start);

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(125, start);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.5;
  lp.frequency.setValueAtTime(280, start);
  lp.frequency.linearRampToValueAtTime(520, start + durationSec * 0.45);
  lp.frequency.linearRampToValueAtTime(240, start + durationSec);

  const attack = Math.min(1.1, durationSec * 0.18);
  envGain.gain.setValueAtTime(0.0001, start);
  envGain.gain.linearRampToValueAtTime(velocity * 0.14, start + attack);
  envGain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec + 1.0);

  const stopAt = start + durationSec + 1.1;
  const srcs: AudioScheduledSourceNode[] = [];

  const lfoWave = ctx.createOscillator();
  lfoWave.type = 'sine';
  lfoWave.frequency.setValueAtTime(0.18, start);
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 0.16;
  lfoWave.connect(lfoDepth);
  lfoDepth.connect(waveGain.gain);
  lfoWave.start(start);
  lfoWave.stop(stopAt);
  srcs.push(lfoWave);

  const lfoDrift = ctx.createOscillator();
  lfoDrift.type = 'sine';
  lfoDrift.frequency.setValueAtTime(0.12, start);
  const driftDepth = ctx.createGain();
  driftDepth.gain.value = 6.0;
  lfoDrift.connect(driftDepth);
  lfoDrift.start(start);
  lfoDrift.stop(stopAt);
  srcs.push(lfoDrift);

  [
    { det: -9, type: 'sawtooth' as OscillatorType, w: 0.28 },
    { det: 0, type: 'sine' as OscillatorType, w: 0.42 },
    { det: 9, type: 'sawtooth' as OscillatorType, w: 0.28 },
  ].forEach((v) => {
    const osc = ctx.createOscillator();
    osc.type = v.type;
    osc.frequency.setValueAtTime(freq, start);
    osc.detune.setValueAtTime(v.det, start);
    driftDepth.connect(osc.detune);
    const g = ctx.createGain();
    g.gain.value = v.w;
    osc.connect(g);
    g.connect(hp);
    osc.start(start);
    osc.stop(stopAt);
    srcs.push(osc);
  });

  const bow = ctx.createBufferSource();
  bow.buffer = getOrganicNoiseBuffer(ctx);
  bow.loop = true;
  const bowBp = ctx.createBiquadFilter();
  bowBp.type = 'bandpass';
  bowBp.frequency.setValueAtTime(420, start);
  bowBp.Q.value = 1.2;
  const bowG = ctx.createGain();
  bowG.gain.value = 0.06;
  bow.connect(bowBp);
  bowBp.connect(bowG);
  bowG.connect(hp);
  bow.start(start);
  bow.stop(stopAt);
  srcs.push(bow);

  hp.connect(lp);
  lp.connect(waveGain);
  waveGain.connect(envGain);
  connectWithPan(ctx, envGain, dest, pan);
  return makeStopHandle(ctx, envGain, srcs);
}

export function playSoftSynthKeys(
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  midi: number,
  durationSec: number,
  velocity: number,
  detuneCents: number,
  pan = 0,
): StoppableHandle {
  const start = Math.max(ctx.currentTime, startTime);
  const freq = midiToFreq(midi, detuneCents);
  const envGain = ctx.createGain();
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(175, start);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.6;
  lp.frequency.setValueAtTime(Math.min(1650, Math.max(820, freq * 3.0)), start);
  lp.frequency.exponentialRampToValueAtTime(
    Math.max(420, freq * 1.35),
    start + Math.min(2.0, durationSec * 0.65),
  );

  const attack = Math.min(0.22, Math.max(0.07, durationSec * 0.08));
  envGain.gain.setValueAtTime(0.0001, start);
  envGain.gain.linearRampToValueAtTime(velocity * 0.19, start + attack);
  envGain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec + 0.65);

  const stopAt = start + durationSec + 0.75;
  const srcs: AudioScheduledSourceNode[] = [];
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(0.22, start);
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 4.0;
  lfo.connect(lfoDepth);
  lfo.start(start);
  lfo.stop(stopAt);
  srcs.push(lfo);

  [
    { type: 'triangle' as OscillatorType, det: -4.5, w: 0.45 },
    { type: 'sawtooth' as OscillatorType, det: 4.5, w: 0.18 },
    { type: 'sine' as OscillatorType, det: 0, w: 0.42 },
  ].forEach((v) => {
    const osc = ctx.createOscillator();
    osc.type = v.type;
    osc.frequency.setValueAtTime(freq, start);
    osc.detune.setValueAtTime(v.det, start);
    lfoDepth.connect(osc.detune);
    const g = ctx.createGain();
    g.gain.value = v.w;
    osc.connect(g);
    g.connect(hp);
    osc.start(start);
    osc.stop(stopAt);
    srcs.push(osc);
  });

  hp.connect(lp);
  lp.connect(envGain);
  connectWithPan(ctx, envGain, dest, pan);
  return makeStopHandle(ctx, envGain, srcs);
}

export function playHandpanNote(
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  midi: number,
  durationSec: number,
  velocity: number,
  detuneCents: number,
  articulation: 'soft' | 'top' | 'strong' | 'bottom' = 'top',
  pan = 0,
): StoppableHandle {
  const start = Math.max(ctx.currentTime, startTime);
  const freq = midiToFreq(midi, detuneCents);
  const masterEnv = ctx.createGain();

  if (articulation === 'bottom') {
    // Hollow Helmholtz Gu air-cavity boom
    const guOsc = ctx.createOscillator();
    guOsc.type = 'sine';
    const guBase = Math.max(70, Math.min(135, freq * 0.92));
    guOsc.frequency.setValueAtTime(guBase * 1.15, start);
    guOsc.frequency.exponentialRampToValueAtTime(guBase * 0.85, start + 0.14);
    guOsc.frequency.exponentialRampToValueAtTime(guBase * 0.8, start + 0.85);

    const guLp = ctx.createBiquadFilter();
    guLp.type = 'lowpass';
    guLp.frequency.setValueAtTime(310, start);

    masterEnv.gain.setValueAtTime(0.0001, start);
    masterEnv.gain.linearRampToValueAtTime(velocity * 0.34, start + 0.015);
    masterEnv.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);

    guOsc.connect(guLp);
    guLp.connect(masterEnv);
    connectWithPan(ctx, masterEnv, dest, pan);
    guOsc.start(start);
    guOsc.stop(start + 1.15);
    return makeStopHandle(ctx, masterEnv, [guOsc]);
  }

  const isSoft = articulation === 'soft';
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(140, start);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.65;
  lp.frequency.setValueAtTime(
    isSoft ? Math.min(1450, freq * 3.0) : Math.min(2500, freq * 4.8),
    start,
  );
  lp.frequency.exponentialRampToValueAtTime(Math.max(460, freq * 1.7), start + Math.min(2.2, durationSec * 0.5));

  const decay = Math.max(2.2, Math.min(4.8, durationSec));
  masterEnv.gain.setValueAtTime(0.0001, start);
  masterEnv.gain.linearRampToValueAtTime(velocity * (isSoft ? 0.28 : 0.38), start + (isSoft ? 0.025 : 0.012));
  masterEnv.gain.exponentialRampToValueAtTime(0.0001, start + decay + 0.3);

  const stopAt = start + decay + 0.35;
  const srcs: AudioScheduledSourceNode[] = [];
  const partials = isSoft
    ? [
        { r: 1.0, det: 0.0, w: 0.78, dec: decay },
        { r: 2.0, det: 1.1, w: 0.14, dec: decay * 0.45 },
      ]
    : [
        { r: 1.0, det: 0.0, w: 0.72, dec: decay },
        { r: 2.0, det: 1.4, w: 0.28, dec: decay * 0.55 },
        { r: 2.996, det: -1.8, w: 0.11, dec: Math.min(1.4, decay * 0.35) },
      ];

  for (const p of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * p.r, start);
    osc.detune.setValueAtTime(p.det, start);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(p.w, start);
    if (p.dec < decay) {
      pg.gain.exponentialRampToValueAtTime(0.001, start + Math.max(0.15, p.dec));
    }
    osc.connect(pg);
    pg.connect(hp);
    osc.start(start);
    osc.stop(stopAt);
    srcs.push(osc);
  }

  // Subtle finger tap transient
  const tap = ctx.createBufferSource();
  tap.buffer = getOrganicNoiseBuffer(ctx);
  const tapBp = ctx.createBiquadFilter();
  tapBp.type = 'bandpass';
  tapBp.frequency.setValueAtTime(Math.min(1050, Math.max(360, freq * 1.9)), start);
  tapBp.Q.value = 1.8;
  const tapG = ctx.createGain();
  tapG.gain.setValueAtTime(velocity * (isSoft ? 0.12 : 0.3), start);
  tapG.gain.exponentialRampToValueAtTime(0.0001, start + 0.028);
  tap.connect(tapBp);
  tapBp.connect(tapG);
  tapG.connect(hp);
  tap.start(start);
  tap.stop(start + 0.06);
  srcs.push(tap);

  hp.connect(lp);
  lp.connect(masterEnv);
  connectWithPan(ctx, masterEnv, dest, pan);
  return makeStopHandle(ctx, masterEnv, srcs);
}

export function playCelestaNote(
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  midi: number,
  durationSec: number,
  velocity: number,
  detuneCents: number,
  pan = 0,
): StoppableHandle {
  const start = Math.max(ctx.currentTime, startTime);
  const freq = midiToFreq(midi, detuneCents);
  const gainNode = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1650, start);

  gainNode.gain.setValueAtTime(0.0001, start);
  gainNode.gain.linearRampToValueAtTime(velocity * 0.15, start + 0.045);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, start);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, start);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.065, start);
  g2.gain.exponentialRampToValueAtTime(0.0008, start + Math.min(0.6, durationSec * 0.25));

  osc1.connect(lp);
  osc2.connect(g2);
  g2.connect(lp);
  lp.connect(gainNode);
  connectWithPan(ctx, gainNode, dest, pan);

  const stopAt = start + durationSec + 0.15;
  osc1.start(start);
  osc2.start(start);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  return makeStopHandle(ctx, gainNode, [osc1, osc2]);
}

/**
 * Generates stage-specific musical phrases using the user's "Almost in F" aesthetic.
 */
export class StageMusicDirector {
  private readonly prng: PRNG;
  private readonly detuneCents: number;
  private chordIndex = 0;

  constructor(prng: PRNG, detuneCents = 36) {
    this.prng = prng;
    this.detuneCents = detuneCents;
  }

  private getPalette(phase: ActivePhase): ChordDef[] {
    if (phase === 'retention') return STAGE_CHORDS.dm_aeolian;
    if (phase === 'recoveryInhale' || phase === 'recoveryHold' || phase === 'outro') {
      return STAGE_CHORDS.f_lydian;
    }
    return STAGE_CHORDS.f_major;
  }

  scheduleNextPhrase(
    ctx: AudioContext,
    ambientDest: AudioNode,
    melodyDest: AudioNode,
    phase: ActivePhase,
    startTime: number,
  ): { handles: StoppableHandle[]; nextWaitSec: number } {
    const handles: StoppableHandle[] = [];
    const palette = this.getPalette(phase);
    const chord = palette[this.chordIndex % palette.length];
    this.chordIndex = (this.chordIndex + 1 + (this.prng.chance(0.35) ? 1 : 0)) % palette.length;

    const d = phase === 'retention' ? this.detuneCents : Math.round(this.detuneCents * 0.6);

    if (phase === 'intro' || phase === 'roundAnnounce' || phase === 'roundBridge') {
      // Soft distant synth bed bloom
      const tones = [chord.tones[0], chord.tones[2], chord.tones[4]];
      tones.forEach((m, i) => {
        handles.push(
          playSoftSynthKeys(
            ctx,
            ambientDest,
            startTime + i * 0.35,
            m,
            6.5,
            0.36,
            d,
            (i - 1) * 0.25,
          ),
        );
      });
      return { handles, nextWaitSec: this.prng.range(7.0, 9.5) };
    }

    if (phase === 'breathing') {
      // Handpan + mellow poly-keys + occasional warm Gu pulse
      const padTones = [chord.tones[0], chord.tones[3]];
      padTones.forEach((m, i) => {
        handles.push(
          playSoftSynthKeys(ctx, ambientDest, startTime, m, 7.2, 0.28, d, i === 0 ? -0.25 : 0.25),
        );
      });
      if (this.prng.chance(0.75)) {
        handles.push(playHandpanNote(ctx, melodyDest, startTime, chord.bass + 12, 1.3, 0.32, d, 'bottom', 0));
      }
      const noteCount = this.prng.int(2, 4);
      let offset = 0.6;
      for (let i = 0; i < noteCount; i++) {
        const midi = this.prng.pick(chord.tones.slice(1));
        handles.push(
          playHandpanNote(
            ctx,
            melodyDest,
            startTime + offset,
            midi,
            3.6,
            this.prng.range(0.32, 0.52),
            d,
            this.prng.chance(0.4) ? 'soft' : 'top',
            this.prng.range(-0.4, 0.4),
          ),
        );
        offset += this.prng.range(0.9, 1.6);
      }
      return { handles, nextWaitSec: this.prng.range(5.2, 8.2) };
    }

    if (phase === 'retention') {
      // Deep stillness — bowed velvet strings + gentle shimmering celesta
      const stringNotes = [chord.tones[0], chord.tones[2], chord.tones[4]];
      stringNotes.forEach((m, i) => {
        handles.push(
          playVelvetStrings(
            ctx,
            ambientDest,
            startTime + i * 0.25,
            m,
            11.5,
            0.56,
            d,
            (i - 1) * 0.32,
          ),
        );
      });
      if (this.prng.chance(0.85)) {
        const hi = this.prng.pick(chord.tones.slice(3)) + 12;
        handles.push(
          playCelestaNote(
            ctx,
            melodyDest,
            startTime + this.prng.range(0.8, 1.6),
            hi,
            4.8,
            0.48,
            d,
            this.prng.range(-0.45, 0.45),
          ),
        );
      }
      return { handles, nextWaitSec: this.prng.range(8.5, 11.0) };
    }

    if (phase === 'recoveryInhale' || phase === 'recoveryHold') {
      // Golden Water Diviner moment — blooming strings + ascending felt piano arpeggio
      handles.push(playVelvetStrings(ctx, ambientDest, startTime, chord.tones[0], 8.5, 0.52, d, -0.2));
      handles.push(playVelvetStrings(ctx, ambientDest, startTime + 0.3, chord.tones[2], 8.5, 0.48, d, 0.2));

      const asc = chord.tones.slice(0, 5);
      asc.forEach((m, i) => {
        handles.push(
          playFeltPiano(
            ctx,
            melodyDest,
            startTime + 0.2 + i * 0.55,
            m + (i >= 3 ? 12 : 0),
            4.8,
            0.38 + i * 0.04,
            d,
            (i - 2) * 0.16,
          ),
        );
      });
      return { handles, nextWaitSec: this.prng.range(6.8, 9.0) };
    }

    // recoveryExhale / outro: gentle descending felt piano + celesta starlight
    const desc = [chord.tones[4] + 12, chord.tones[2], chord.tones[0]];
    desc.forEach((m, i) => {
      handles.push(
        playFeltPiano(ctx, melodyDest, startTime + i * 1.15, m, 5.2, 0.32, d, (i - 1) * 0.2),
      );
    });
    if (this.prng.chance(0.75)) {
      handles.push(
        playCelestaNote(ctx, melodyDest, startTime + 3.0, chord.tones[5] + 12, 5.0, 0.36, d, 0.28),
      );
    }
    return { handles, nextWaitSec: this.prng.range(8.5, 12.0) };
  }
}
