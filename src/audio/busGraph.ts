import type { BusMixerState } from '../core/types';
import { createReverbSpace, type ReverbSpace } from './stageMusic';

export interface BusGraph {
  readonly context: AudioContext;
  readonly breathBus: GainNode;
  readonly voiceBus: GainNode;
  readonly ambientBus: GainNode;
  readonly melodyBus: GainNode;
  readonly ambientReverb: AudioNode;
  readonly melodyReverb: AudioNode;
  readonly sfxBus: GainNode;
  readonly masterBus: GainNode;
  readonly limiter: DynamicsCompressorNode;
  applyMixer(mixer: BusMixerState, rampSec?: number): void;
  triggerDuck(startTime: number, durationSec: number): void;
  clearDuck(now?: number): void;
  dispose(): void;
}

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

/**
 * Topology:
 *   breathBus  -> breathDuck  -> masterBus
 *   voiceBus   ----------------> masterBus
 *   sfxBus     ----------------> masterBus
 *   ambientBus -> musicDuck   -> masterBus
 *   melodyBus  -> musicDuck   -> masterBus
 *   masterBus  -> limiter     -> destination
 */
export function createBusGraph(context: AudioContext, initial: BusMixerState): BusGraph {
  const masterBus = context.createGain();
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -2.0;
  limiter.knee.value = 6.0;
  limiter.ratio.value = 12.0;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.15;

  masterBus.connect(limiter);
  limiter.connect(context.destination);

  const breathBus = context.createGain();
  const breathDuck = context.createGain();
  breathBus.connect(breathDuck);
  breathDuck.connect(masterBus);

  const voiceBus = context.createGain();
  voiceBus.connect(masterBus);

  const sfxBus = context.createGain();
  sfxBus.connect(masterBus);

  const musicDuck = context.createGain();
  musicDuck.connect(masterBus);

  const ambientBus = context.createGain();
  ambientBus.connect(musicDuck);

  const melodyBus = context.createGain();
  melodyBus.connect(musicDuck);

  // Abbey Road conditioned cathedral reverb spaces adapted from user's "Almost in F" generator
  const ambientRevSpace: ReverbSpace = createReverbSpace(context, ambientBus, 0.72);
  const melodyRevSpace: ReverbSpace = createReverbSpace(context, melodyBus, 0.52);

  const holdParam = (param: AudioParam, atTime: number) => {
    const anyParam = param as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
    if (typeof anyParam.cancelAndHoldAtTime === 'function') {
      anyParam.cancelAndHoldAtTime(atTime);
    } else {
      param.cancelScheduledValues(atTime);
      param.setValueAtTime(param.value, atTime);
    }
  };

  const rampGain = (param: AudioParam, value: number, rampSec: number) => {
    const now = context.currentTime;
    const clamped = Math.max(0, Math.min(1.5, value));
    if (rampSec <= 0) {
      holdParam(param, now);
      param.setValueAtTime(clamped, now);
    } else {
      holdParam(param, now);
      param.setTargetAtTime(clamped, now, Math.max(0.01, rampSec / 3));
    }
  };

  const applyMixer = (mixer: BusMixerState, rampSec = 0.06) => {
    const masterGain = mixer.muted ? 0 : mixer.master;
    rampGain(masterBus.gain, masterGain, rampSec);
    rampGain(voiceBus.gain, mixer.voice, rampSec);
    rampGain(breathBus.gain, mixer.breath, rampSec);
    rampGain(ambientBus.gain, mixer.ambient, rampSec);
    rampGain(melodyBus.gain, mixer.melody, rampSec);
    rampGain(sfxBus.gain, mixer.sfx, rampSec);
  };

  const triggerDuck = (startTime: number, durationSec: number) => {
    const attack = 0.18;
    const release = 0.7;
    const musicDuckLevel = dbToLinear(-3.5); // ~0.668 — keep music warm and audible under voice
    const breathDuckLevel = dbToLinear(-3); // ~0.708
    const t0 = Math.max(context.currentTime, startTime);
    const tEnd = t0 + Math.max(0.2, durationSec);

    holdParam(musicDuck.gain, t0);
    musicDuck.gain.setTargetAtTime(musicDuckLevel, t0, attack / 3);
    musicDuck.gain.setTargetAtTime(1.0, tEnd, release / 3);

    holdParam(breathDuck.gain, t0);
    breathDuck.gain.setTargetAtTime(breathDuckLevel, t0, attack / 3);
    breathDuck.gain.setTargetAtTime(1.0, tEnd, release / 3);
  };

  const clearDuck = (now = context.currentTime) => {
    holdParam(musicDuck.gain, now);
    musicDuck.gain.setTargetAtTime(1.0, now, 0.12);

    holdParam(breathDuck.gain, now);
    breathDuck.gain.setTargetAtTime(1.0, now, 0.1);
  };

  const dispose = () => {
    try {
      ambientRevSpace.dispose();
      melodyRevSpace.dispose();
      breathBus.disconnect();
      breathDuck.disconnect();
      voiceBus.disconnect();
      ambientBus.disconnect();
      melodyBus.disconnect();
      musicDuck.disconnect();
      sfxBus.disconnect();
      masterBus.disconnect();
      limiter.disconnect();
    } catch {
      // Ignore already disconnected nodes
    }
  };

  applyMixer(initial, 0);

  return {
    context,
    breathBus,
    voiceBus,
    ambientBus,
    melodyBus,
    ambientReverb: ambientRevSpace.input,
    melodyReverb: melodyRevSpace.input,
    sfxBus,
    masterBus,
    limiter,
    applyMixer,
    triggerDuck,
    clearDuck,
    dispose,
  };
}
