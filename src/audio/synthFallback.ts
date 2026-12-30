import { midiToFrequency, parsePadKey } from '../core/notes';

export interface StoppableHandle {
  stop(fadeSec?: number): void;
}

let cachedNoiseBuffer: AudioBuffer | null = null;

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const length = ctx.sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Soft pink-ish filtered noise via leaky integrator
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.02) * 1.4));
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

export function playSynthBreath(
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  durationSec: number,
  direction: 'in' | 'out',
): StoppableHandle {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = direction === 'in' ? 1.4 : 1.1;

  const gain = ctx.createGain();
  const t0 = Math.max(ctx.currentTime, startTime);
  const dur = Math.max(0.45, durationSec - 0.05);
  const peak = direction === 'in' ? 0.16 : 0.12;

  if (direction === 'in') {
    filter.frequency.setValueAtTime(300, t0);
    filter.frequency.exponentialRampToValueAtTime(860, t0 + dur * 0.72);
    filter.frequency.exponentialRampToValueAtTime(420, t0 + dur);
  } else {
    filter.frequency.setValueAtTime(680, t0);
    filter.frequency.exponentialRampToValueAtTime(220, t0 + dur);
  }

  // Smooth click-free envelope finishing cleanly before phase boundary
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.35, dur * 0.25));
  gain.gain.setValueAtTime(peak, t0 + dur * 0.58);
  gain.gain.linearRampToValueAtTime(0.0001, t0 + dur);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  src.start(t0);
  src.stop(t0 + dur + 0.06);

  return {
    stop(fadeSec = 0.2) {
      const now = ctx.currentTime;
      const safeFade = Math.max(0.1, fadeSec);
      const anyGain = gain.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
      if (typeof anyGain.cancelAndHoldAtTime === 'function') {
        anyGain.cancelAndHoldAtTime(now);
      } else {
        gain.gain.cancelScheduledValues(now);
      }
      gain.gain.setTargetAtTime(0.0001, now, safeFade / 4);
      try {
        src.stop(now + safeFade + 0.08);
      } catch {
        // already stopped
      }
    },
  };
}

export function playSynthChime(
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  kind: 'retention_start' | 'recovery_start' | 'session_end',
): StoppableHandle {
  const t0 = Math.max(ctx.currentTime, startTime);
  const baseFreq =
    kind === 'retention_start' ? 220 : kind === 'recovery_start' ? 293.66 : 196;
  const decay = kind === 'session_end' ? 6.5 : 4.2;
  const partials = [
    { ratio: 1, amp: 0.22 },
    { ratio: 2.003, amp: 0.09 },
    { ratio: 2.756, amp: 0.05 },
    { ratio: 4.07, amp: 0.025 },
  ];

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, t0);
  master.gain.linearRampToValueAtTime(1.0, t0 + 0.015);
  master.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
  master.connect(dest);

  const oscs: OscillatorNode[] = [];
  for (const p of partials) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * p.ratio, t0);
    g.gain.setValueAtTime(p.amp, t0);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + decay + 0.1);
    oscs.push(osc);
  }

  return {
    stop(fadeSec = 0.08) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      for (const osc of oscs) {
        try {
          osc.stop(now + fadeSec + 0.02);
        } catch {
          // ignore
        }
      }
    },
  };
}

export function startSynthPad(
  ctx: AudioContext,
  dest: AudioNode,
  keyStr: string,
  fadeInSec = 3.2,
): StoppableHandle {
  const key = parsePadKey(keyStr);
  const rootMidi = 48 + key.rootPitchClass; // C3-B3 warm register
  const thirdMidi = rootMidi + (key.mode === 'minor' ? 3 : 4);
  const fifthMidi = rootMidi + 7;
  const freqs = [
    midiToFrequency(rootMidi - 12), // gentle deep root
    midiToFrequency(rootMidi),
    midiToFrequency(thirdMidi),
    midiToFrequency(fifthMidi),
  ];

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 380;
  filter.Q.value = 0.5;

  const master = ctx.createGain();
  const now = ctx.currentTime;
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(0.075, now + fadeInSec);

  filter.connect(master);
  master.connect(dest);

  const oscs: OscillatorNode[] = [];
  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;
    osc.detune.value = (idx % 2 === 0 ? -1 : 1) * 3;
    const g = ctx.createGain();
    g.gain.value = idx === 0 ? 0.28 : 0.18;
    osc.connect(g);
    g.connect(filter);
    osc.start(now);
    oscs.push(osc);
  });

  // Gentle slow breathing LFO on filter cutoff
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.06;
  lfoGain.gain.value = 90;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);
  lfo.start(now);

  return {
    stop(fadeOutSec = 1.2) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
      master.gain.linearRampToValueAtTime(0.0001, t + fadeOutSec);
      const end = t + fadeOutSec + 0.08;
      for (const osc of oscs) {
        try {
          osc.stop(end);
        } catch {
          // ignore
        }
      }
      try {
        lfo.stop(end);
      } catch {
        // ignore
      }
    },
  };
}

export function playSynthPluck(
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  midi: number,
  velocity = 0.25,
  pan = 0,
): StoppableHandle {
  const t0 = Math.max(ctx.currentTime, startTime);
  const freq = midiToFrequency(midi);
  const decay = 2.6;

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sine';
  osc2.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, t0);
  osc2.frequency.setValueAtTime(freq * 2, t0);

  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  g1.gain.setValueAtTime(velocity, t0);
  g2.gain.setValueAtTime(velocity * 0.18, t0);
  g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(1.0, t0 + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);

  osc1.connect(g1);
  osc2.connect(g2);
  g1.connect(env);
  g2.connect(env);

  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.6, Math.min(0.6, pan));
    env.connect(panner);
    panner.connect(dest);
  } else {
    env.connect(dest);
  }

  osc1.start(t0);
  osc2.start(t0);
  osc1.stop(t0 + decay + 0.08);
  osc2.stop(t0 + decay + 0.08);

  return {
    stop(fadeSec = 0.08) {
      const now = ctx.currentTime;
      env.gain.cancelScheduledValues(now);
      env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), now);
      env.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      try {
        osc1.stop(now + fadeSec + 0.02);
        osc2.stop(now + fadeSec + 0.02);
      } catch {
        // ignore
      }
    },
  };
}
