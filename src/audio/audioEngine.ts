import { createPRNG, type PRNG } from '../core/prng';
import type {
  ActivePhase,
  BreathEntry,
  BusMixerState,
  Manifest,
  PhaseEvent,
  PhasePlan,
  SessionTimeline,
  Tempo,
  VoiceCueEvent,
  VoiceEntry,
} from '../core/types';
import { AudioLoader } from './audioLoader';
import { createBusGraph, type BusGraph } from './busGraph';
import { MelodyGenerator } from './melodyGenerator';
import { StageMusicDirector } from './stageMusic';
import {
  playSynthBreath,
  playSynthPluck,
  type StoppableHandle,
} from './synthFallback';

export interface EngineCallbacks {
  onPhaseChange(phase: ActivePhase, phaseIndex: number, round: number, totalCycles: number): void;
  onSafetyCompleted(): void;
  onSubtitle(text: string | null): void;
  onSessionComplete(): void;
  onInterrupted(): void;
  onLoadProgress?(loaded: number, total: number): void;
}

export interface EngineSnapshot {
  phase: ActivePhase | 'idle' | 'paused' | 'stopped' | 'done';
  phaseIndex: number;
  round: number;
  elapsedInPhaseSec: number;
  phaseDurationSec: number;
  sessionElapsedSec: number;
  currentCycle: number;
  totalCycles: number;
  breathDirection: 'in' | 'out' | 'hold' | 'rest';
  breathPhaseProgress: number; // 0..1 within current half-breath or phase
  isManualRetention: boolean;
}

interface ActiveVoiceHandle {
  priority: number;
  stop(fadeSec?: number): void;
  endTime: number;
}

const SAFETY_MIN_VOICE_GAIN = 0.72;

export class BreathAudioEngine {
  private context: AudioContext | null = null;
  private busGraph: BusGraph | null = null;
  private loader: AudioLoader | null = null;
  private worker: Worker | null = null;
  private fallbackTimer: ReturnType<typeof setInterval> | null = null;

  private manifest: Manifest | null = null;
  private timeline: SessionTimeline | null = null;
  private mixer: BusMixerState;
  private callbacks: EngineCallbacks;

  private breathPrng: PRNG | null = null;
  private melodyGen: MelodyGenerator | null = null;
  private stageMusic: StageMusicDirector | null = null;
  private nextMelodyAt = 0;

  private phaseIndex = -1;
  private phaseStartCtxTime = 0;
  private pausedElapsedInPhase = 0;
  private accumulatedSessionSec = 0;
  private scheduledEventIds = new Set<string>();
  private activeHandles: StoppableHandle[] = [];
  private activeVoice: ActiveVoiceHandle | null = null;
  private activePad: StoppableHandle | null = null;
  private padCrossfadeTimer: ReturnType<typeof setInterval> | null = null;
  private padKey = 'dmin';
  private lastBreathIdByDir = new Map<string, string>();

  private status: EngineSnapshot['phase'] = 'idle';
  private safetyNotified = false;
  private isHidden = false;
  private subtitleTimeout: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(initialMixer: BusMixerState, callbacks: EngineCallbacks) {
    this.mixer = { ...initialMixer };
    this.callbacks = callbacks;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibility);
    }
  }

  private handleVisibility = () => {
    this.isHidden = typeof document !== 'undefined' && document.hidden;
  };

  /**
   * Must be invoked inside a direct user gesture (click/pointerdown) for iOS Safari unlock.
   */
  async ensureContext(): Promise<AudioContext> {
    this.disposed = false;
    if (!this.context) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.context = new AudioCtx();
      this.busGraph = createBusGraph(this.context, this.mixer);
      this.loader = new AudioLoader(this.context);

      this.context.addEventListener('statechange', () => {
        if (!this.context || this.disposed) return;
        const st = this.context.state as string;
        if (
          (st === 'interrupted' || st === 'suspended') &&
          this.status !== 'idle' &&
          this.status !== 'paused' &&
          this.status !== 'stopped' &&
          this.status !== 'done'
        ) {
          this.pause();
          this.callbacks.onInterrupted();
        }
      });
    }
    if (this.context.state === 'suspended' || (this.context.state as string) === 'interrupted') {
      await this.context.resume();
    }
    // Silent buffer kick for older iOS WebKit
    try {
      const silent = this.context.createBuffer(1, 1, this.context.sampleRate);
      const src = this.context.createBufferSource();
      src.buffer = silent;
      src.connect(this.context.destination);
      src.start();
    } catch {
      // ignore
    }
    return this.context;
  }

  setMixer(next: BusMixerState) {
    this.mixer = { ...next };
    if (this.busGraph) {
      this.busGraph.applyMixer(next);
    }
  }

  async playPreviewVoice(entry: VoiceEntry): Promise<void> {
    const ctx = await this.ensureContext();
    if (!this.loader || !this.busGraph) return;
    this.stopActiveOneShots(0.03);
    const buf = await this.loader.load(entry.path);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = Math.min(1.6, Math.pow(10, (entry.gainDb || 0) / 20));
    src.connect(g);
    g.connect(this.busGraph.voiceBus);
    const startOffset = Math.max(0, Math.min(buf.duration - 0.05, entry.trimStartSec || 0));
    const endOffset =
      entry.trimEndSec > startOffset
        ? Math.min(buf.duration, entry.trimEndSec + 0.08)
        : buf.duration;
    const dur = Math.max(0.05, endOffset - startOffset);
    const playAt = ctx.currentTime + 0.01;
    const baseGain = Math.min(1.6, Math.pow(10, (entry.gainDb || 0) / 20));
    const fadeIn = Math.min(0.085, dur * 0.25);
    const fadeOut = Math.min(0.18, dur * 0.3);
    g.gain.setValueAtTime(0.0001, playAt);
    g.gain.linearRampToValueAtTime(baseGain, playAt + fadeIn);
    g.gain.setValueAtTime(baseGain, Math.max(playAt + fadeIn, playAt + dur - fadeOut));
    g.gain.linearRampToValueAtTime(0.0001, playAt + dur);
    src.start(playAt, startOffset, dur);
    this.trackHandle({
      stop: (fade = 0.03) => {
        const now = ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.linearRampToValueAtTime(0.0001, now + fade);
        try {
          src.stop(now + fade + 0.02);
        } catch {
          // ignore
        }
      },
    });
  }

  async startSession(manifest: Manifest, timeline: SessionTimeline): Promise<void> {
    await this.ensureContext();
    this.stopAll(0.05);

    this.manifest = manifest;
    this.timeline = timeline;
    this.safetyNotified = false;
    this.accumulatedSessionSec = 0;
    this.lastBreathIdByDir.clear();

    const rootPrng = createPRNG(timeline.seed);
    this.breathPrng = rootPrng.fork('breath');
    const melodyPrng = rootPrng.fork('melody');

    // Determine pad key
    if (timeline.settings.selectedPadKey !== 'auto') {
      this.padKey = timeline.settings.selectedPadKey;
    } else if (manifest.pads.length > 0) {
      this.padKey = rootPrng.fork('ambient').pick(manifest.pads).key;
    } else {
      this.padKey = 'dmin';
    }

    this.melodyGen = new MelodyGenerator(melodyPrng, manifest.instruments, this.padKey);
    this.stageMusic = new StageMusicDirector(rootPrng.fork('stageMusic'), 36);

    // Preload ALL voice files across the entire session upfront (now ~1 MB in MP3),
    // so locking the phone screen immediately after pressing Start never drops voice audio.
    const criticalPaths: string[] = [];
    for (const p of timeline.phases) {
      for (const ev of p.events) {
        if (ev.type === 'voice' && ev.entry.available && ev.entry.readable) {
          criticalPaths.push(ev.entry.path);
        }
      }
    }
    if (manifest.chimes.retention_start[0]) {
      criticalPaths.push(manifest.chimes.retention_start[0].path);
    }
    if (manifest.pads.length > 0) {
      const matched = manifest.pads.find((p) => p.key === this.padKey) || manifest.pads[0];
      criticalPaths.push(matched.path);
    }

    const uniqueCritical = [...new Set(criticalPaths)];
    if (this.loader && uniqueCritical.length > 0) {
      let done = 0;
      const total = uniqueCritical.length;
      this.callbacks.onLoadProgress?.(0, total);
      await Promise.all(
        uniqueCritical.map(async (p) => {
          await this.loader!.load(p);
          done++;
          this.callbacks.onLoadProgress?.(done, total);
        }),
      );
    }

    // Start ambient pad
    if (timeline.settings.musicEnabled) {
      this.startAmbientPad();
    }

    this.enterPhase(0, 0);
    this.startTicker();
  }

  private startAmbientPad() {
    if (!this.context || !this.busGraph || !this.manifest) return;
    this.stopAmbientPad(0.5);
    const matching = this.manifest.pads.filter((p) => p.key === this.padKey);
    const pool = matching.length > 0 ? matching : this.manifest.pads;

    if (pool.length === 0) {
      // No recorded pad: StageMusicDirector will provide rich evolving per-stage ambient music instead of a flat hum.
      return;
    }

    const chosen = pool[0];
    this.loader?.load(chosen.path).then((buf) => {
      if (!buf || !this.context || !this.busGraph || this.status === 'stopped' || this.status === 'done') {
        return;
      }
      const xfade = Math.min(4.0, buf.duration * 0.2);
      const startLoopSegment = () => {
        if (!this.context || !this.busGraph || this.status === 'stopped' || this.status === 'done') return;
        const src = this.context.createBufferSource();
        src.buffer = buf;
        const g = this.context.createGain();
        const now = this.context.currentTime;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.9, now + xfade);
        src.connect(g);
        g.connect(this.busGraph.ambientBus);
        src.start(now);

        const segHandle: StoppableHandle = {
          stop: (fade = xfade) => {
            const t = this.context!.currentTime;
            g.gain.cancelScheduledValues(t);
            g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
            g.gain.linearRampToValueAtTime(0.0001, t + fade);
            try {
              src.stop(t + fade + 0.05);
            } catch {
              // ignore
            }
          },
        };
        if (this.activePad) {
          this.activePad.stop(xfade);
        }
        this.activePad = segHandle;
      };

      startLoopSegment();
      const intervalMs = Math.max(1500, (buf.duration - xfade) * 1000);
      this.padCrossfadeTimer = setInterval(startLoopSegment, intervalMs);
    });
  }

  private stopAmbientPad(fadeSec = 1.2) {
    if (this.padCrossfadeTimer !== null) {
      clearInterval(this.padCrossfadeTimer);
      this.padCrossfadeTimer = null;
    }
    if (this.activePad) {
      this.activePad.stop(fadeSec);
      this.activePad = null;
    }
  }

  private preloadAllSessionVoices() {
    if (!this.timeline || !this.loader) return;
    const paths: string[] = [];
    for (const plan of this.timeline.phases) {
      for (const ev of plan.events) {
        if (ev.type === 'voice' && ev.entry.available && ev.entry.readable) {
          paths.push(ev.entry.path);
        }
      }
    }
    if (paths.length > 0) {
      void this.loader.preload(paths);
    }
  }

  private preloadPhase(index: number) {
    if (!this.timeline || !this.loader) return;
    const plan = this.timeline.phases[index];
    if (!plan) return;
    const paths: string[] = [];
    for (const ev of plan.events) {
      if (ev.type === 'voice' && ev.entry.available && ev.entry.readable) {
        paths.push(ev.entry.path);
      }
    }
    if (this.manifest) {
      for (const tempo of ['fast', 'medium', 'slow', 'recovery'] as const) {
        for (const dir of ['in', 'out'] as const) {
          for (const b of this.manifest.breath[tempo][dir]) {
            paths.push(b.path);
          }
        }
      }
      for (const k of ['retention_start', 'recovery_start', 'session_end'] as const) {
        for (const c of this.manifest.chimes[k]) paths.push(c.path);
      }
      for (const inst of this.manifest.instruments) paths.push(inst.path);
    }
    void this.loader.preload(paths);
  }

  private enterPhase(index: number, startElapsedSec: number, preserveVoice = false) {
    if (!this.timeline || !this.context) return;
    if (index >= this.timeline.phases.length) {
      this.completeSession();
      return;
    }

    if (preserveVoice) {
      this.stopNonVoiceHandles(2.0);
    } else {
      this.stopActiveOneShots(0.06);
      this.busGraph?.clearDuck();
    }
    this.scheduledEventIds.clear();

    this.phaseIndex = index;
    const plan = this.timeline.phases[index];
    this.status = plan.phase;
    this.phaseStartCtxTime = this.context.currentTime - startElapsedSec;
    this.nextMelodyAt = this.context.currentTime + (preserveVoice ? 0.1 : 0.4);

    // Preload current + next two phases lazily
    this.preloadPhase(index);
    this.preloadPhase(index + 1);
    this.preloadPhase(index + 2);

    this.callbacks.onPhaseChange(plan.phase, index, plan.round, plan.totalCycles ?? 0);
  }

  private startTicker() {
    this.stopTicker();
    try {
      this.worker = new Worker(new URL('./schedulerWorker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = () => this.tick();
      this.worker.postMessage({ type: 'start', intervalMs: 25 });
    } catch {
      this.fallbackTimer = setInterval(() => this.tick(), 25);
    }
  }

  private stopTicker() {
    if (this.worker) {
      this.worker.postMessage({ type: 'stop' });
      this.worker.terminate();
      this.worker = null;
    }
    if (this.fallbackTimer !== null) {
      clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
  }

  private tick() {
    if (!this.context || !this.timeline || this.disposed) return;
    if (this.status === 'idle' || this.status === 'paused' || this.status === 'stopped' || this.status === 'done') {
      return;
    }
    const plan = this.timeline.phases[this.phaseIndex];
    if (!plan) return;

    const now = this.context.currentTime;
    const elapsed = now - this.phaseStartCtxTime;

    // Notify when intro safety phrases are done
    if (plan.phase === 'intro' && !this.safetyNotified && plan.safetyEndSec !== undefined) {
      if (elapsed >= plan.safetyEndSec) {
        this.safetyNotified = true;
        this.callbacks.onSafetyCompleted();
      }
    }

    // Lookahead window expands when tab is hidden
    const lookahead = this.isHidden ? 3.5 : 0.25;
    const horizonElapsed = elapsed + lookahead;

    for (const ev of plan.events) {
      if (this.scheduledEventIds.has(ev.id)) continue;
      if (ev.atSec > horizonElapsed) break;

      // Drop overdue optional events after background throttling (no burst catch-up!)
      const lateBy = elapsed - ev.atSec;
      if (lateBy > 0.6 && ev.type === 'voice' && !ev.isSafety && !ev.required) {
        this.scheduledEventIds.add(ev.id);
        continue;
      }

      // If voice audio buffer isn't decoded yet, trigger load and wait briefly instead of dropping it
      if (
        ev.type === 'voice' &&
        ev.entry.available &&
        ev.entry.readable &&
        !this.loader?.getCached(ev.entry.path) &&
        !this.loader?.hasFailed(ev.entry.path)
      ) {
        void this.loader?.load(ev.entry.path);
        if (lateBy < 1.5) continue;
      }

      const when = Math.max(now, this.phaseStartCtxTime + ev.atSec);
      this.scheduleEvent(ev, when);
      this.scheduledEventIds.add(ev.id);
    }

    // Stage-aware ambient & neoclassical music (user's "Almost in F" engine when no recorded instruments)
    if (
      this.timeline.settings.musicEnabled &&
      this.busGraph &&
      now + lookahead >= this.nextMelodyAt
    ) {
      if (this.melodyGen?.hasRecordedSamples) {
        if (
          plan.phase === 'breathing' ||
          plan.phase === 'retention' ||
          plan.phase === 'recoveryHold' ||
          plan.phase === 'outro'
        ) {
          const motif = this.melodyGen.generateMotif(plan.phase);
          const startBase = Math.max(now + 0.05, this.nextMelodyAt);
          for (const note of motif.notes) {
            const t = startBase + note.atOffsetSec;
            if (note.instrumentEntry) {
              const buf = this.loader?.getCached(note.instrumentEntry.path);
              if (buf) {
                this.playInstrumentBuffer(buf, t, note.velocity, note.pan);
              }
            } else {
              const h = playSynthPluck(
                this.context,
                this.busGraph.melodyReverb,
                t,
                note.midi,
                note.velocity,
                note.pan,
              );
              this.trackHandle(h);
            }
          }
          const lastOffset =
            motif.notes.length > 0 ? motif.notes[motif.notes.length - 1].atOffsetSec : 0;
          this.nextMelodyAt = startBase + lastOffset + motif.nextPauseSec;
        }
      } else if (this.stageMusic) {
        const startBase = Math.max(now + 0.05, this.nextMelodyAt);
        const { handles, nextWaitSec } = this.stageMusic.scheduleNextPhrase(
          this.context,
          this.busGraph.ambientReverb,
          this.busGraph.melodyReverb,
          plan.phase,
          startBase,
        );
        for (const h of handles) this.trackHandle(h);
        this.nextMelodyAt = startBase + nextWaitSec;
      }
    }

    // Advance phase when duration reached — preserve any finishing voice phrase smoothly
    if (Number.isFinite(plan.durationSec) && elapsed >= plan.durationSec) {
      this.accumulatedSessionSec += plan.durationSec;
      this.enterPhase(this.phaseIndex + 1, 0, true);
    }
  }

  private playInstrumentBuffer(buf: AudioBuffer, when: number, gainVal: number, pan: number) {
    if (!this.context || !this.busGraph) return;
    const src = this.context.createBufferSource();
    src.buffer = buf;
    const g = this.context.createGain();
    g.gain.setValueAtTime(gainVal, when);
    src.connect(g);
    if (typeof this.context.createStereoPanner === 'function') {
      const panner = this.context.createStereoPanner();
      panner.pan.value = Math.max(-0.6, Math.min(0.6, pan));
      g.connect(panner);
      panner.connect(this.busGraph.melodyBus);
    } else {
      g.connect(this.busGraph.melodyBus);
    }
    src.start(when);
    this.trackHandle({
      stop: (fade = 0.08) => {
        const now = this.context!.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.linearRampToValueAtTime(0.0001, now + fade);
        try {
          src.stop(now + fade + 0.02);
        } catch {
          // ignore
        }
      },
    });
  }

  private scheduleEvent(ev: PhaseEvent, when: number) {
    if (!this.context || !this.busGraph) return;

    if (ev.type === 'voice') {
      this.scheduleVoice(ev, when);
      return;
    }

    if (ev.type === 'breath') {
      const pool = this.manifest?.breath[ev.tempo]?.[ev.direction] ?? [];
      const chosen = this.pickBreathSample(pool, `${ev.tempo}_${ev.direction}`);
      const buf = chosen ? this.loader?.getCached(chosen.path) : null;
      if (buf && chosen) {
        this.playBreathBuffer(buf, chosen, when, ev.durationSec);
      } else {
        const h = playSynthBreath(
          this.context,
          this.busGraph.breathBus,
          when,
          ev.durationSec,
          ev.direction,
        );
        this.trackHandle(h);
      }
      return;
    }

    if (ev.type === 'chime') {
      const pool = this.manifest?.chimes[ev.kind] ?? [];
      const buf = pool.length > 0 ? this.loader?.getCached(pool[0].path) : null;
      if (buf) {
        const src = this.context.createBufferSource();
        src.buffer = buf;
        const g = this.context.createGain();
        g.gain.value = 0.9;
        src.connect(g);
        g.connect(this.busGraph.sfxBus);
        src.start(when);
        this.trackHandle({
          stop: (fade = 0.08) => {
            const now = this.context!.currentTime;
            g.gain.cancelScheduledValues(now);
            g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
            g.gain.linearRampToValueAtTime(0.0001, now + fade);
            try {
              src.stop(now + fade + 0.02);
            } catch {
              // ignore
            }
          },
        });
      }
      // No synthetic gong fallback — avoids harsh artificial sounds/clicks between phases
    }
  }

  private pickBreathSample(pool: readonly BreathEntry[], key: string): BreathEntry | null {
    if (pool.length === 0 || !this.breathPrng) return null;
    const lastId = this.lastBreathIdByDir.get(key);
    let candidates = [...pool];
    if (candidates.length > 1 && lastId) {
      const filtered = candidates.filter((b) => b.id !== lastId);
      if (filtered.length > 0) candidates = filtered;
    }
    const chosen = this.breathPrng.pick(candidates);
    this.lastBreathIdByDir.set(key, chosen.id);
    return chosen;
  }

  private playBreathBuffer(
    buf: AudioBuffer,
    entry: BreathEntry,
    when: number,
    targetDurSec: number,
  ) {
    if (!this.context || !this.busGraph) return;
    const startOffset = Math.max(0, entry.trimStartSec || 0);
    const endOffset = entry.trimEndSec > startOffset ? Math.min(buf.duration, entry.trimEndSec) : buf.duration;
    const naturalDur = Math.max(0.2, endOffset - startOffset);
    const rawRate = naturalDur / Math.max(0.3, targetDurSec);
    const rate = Math.max(0.85, Math.min(1.15, rawRate));
    const playDur = Math.min(naturalDur / rate, targetDurSec + 0.05);

    const src = this.context.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;

    const g = this.context.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(0.85, when + 0.06);
    g.gain.setValueAtTime(0.85, Math.max(when + 0.06, when + playDur - 0.12));
    g.gain.linearRampToValueAtTime(0.0001, when + playDur);

    src.connect(g);
    g.connect(this.busGraph.breathBus);
    src.start(when, startOffset, Math.min(naturalDur, playDur * rate + 0.05));

    this.trackHandle({
      stop: (fade = 0.05) => {
        const now = this.context!.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.linearRampToValueAtTime(0.0001, now + fade);
        try {
          src.stop(now + fade + 0.02);
        } catch {
          // ignore
        }
      },
    });
  }

  private scheduleVoice(ev: VoiceCueEvent, when: number) {
    if (!this.context || !this.busGraph) return;

    // Never cut off an in-progress voice phrase — let it finish completely.
    // Only a safety phrase (priority 4) is allowed to preempt.
    // Use a tighter gap for countdown digits (num_05..01) so they never cascade past phase end.
    const gapSec = ev.entry.meaning.startsWith('num_') ? 0.04 : 0.18;
    const voiceBusyUntil = this.activeVoice ? this.activeVoice.endTime + gapSec : 0;
    if (this.activeVoice && when < voiceBusyUntil) {
      if (ev.isSafety && ev.priority > this.activeVoice.priority) {
        this.activeVoice.stop(0.08);
        this.activeVoice = null;
      } else if (!ev.isSafety && !ev.required) {
        // Better to skip the incoming phrase cleanly than interrupt the speaking word
        return;
      } else {
        // Required non-safety phrase waits gently after current voice finishes
        when = voiceBusyUntil;
      }
    }

    const delayMs = Math.max(0, (when - this.context.currentTime) * 1000);
    if (this.subtitleTimeout) clearTimeout(this.subtitleTimeout);
    this.subtitleTimeout = setTimeout(() => {
      this.callbacks.onSubtitle(ev.entry.text);
    }, delayMs);

    const buf = this.loader?.getCached(ev.entry.path);
    if (!buf) {
      // File not cached (e.g. missing or background fetch stalled) — keep subtitle visible
      // without poisoning activeVoice with a silent blocking handle.
      return;
    }

    const src = this.context.createBufferSource();
    src.buffer = buf;

    const gain = this.context.createGain();
    let linearGain = Math.pow(10, (ev.entry.gainDb || 0) / 20);
    if (ev.isSafety && this.mixer.voice < SAFETY_MIN_VOICE_GAIN) {
      linearGain = Math.max(linearGain, SAFETY_MIN_VOICE_GAIN / Math.max(0.05, this.mixer.voice));
    }
    linearGain = Math.max(0.1, Math.min(2.0, linearGain));

    const startOffset = Math.max(0, Math.min(buf.duration - 0.05, ev.entry.trimStartSec || 0));
    const endOffset =
      ev.entry.trimEndSec > startOffset
        ? Math.min(buf.duration, ev.entry.trimEndSec + 0.08)
        : buf.duration;
    const playDur = Math.max(0.08, endOffset - startOffset);
    const fadeIn = Math.min(0.085, playDur * 0.25);
    const fadeOut = Math.min(0.18, playDur * 0.3);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(linearGain, when + fadeIn);
    gain.gain.setValueAtTime(linearGain, Math.max(when + fadeIn, when + playDur - fadeOut));
    gain.gain.linearRampToValueAtTime(0.0001, when + playDur);

    src.connect(gain);
    gain.connect(this.busGraph.voiceBus);

    src.start(when, startOffset, playDur);
    this.busGraph.triggerDuck(when, playDur);

    const handle: ActiveVoiceHandle = {
      priority: ev.priority,
      endTime: when + playDur,
      stop: (fade = 0.08) => {
        const now = this.context!.currentTime;
        const anyGain = gain.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
        if (typeof anyGain.cancelAndHoldAtTime === 'function') {
          anyGain.cancelAndHoldAtTime(now);
        } else {
          gain.gain.cancelScheduledValues(now);
        }
        gain.gain.setTargetAtTime(0.0001, now, Math.max(0.015, fade / 4));
        try {
          src.stop(now + Math.max(0.05, fade) + 0.05);
        } catch {
          // ignore
        }
      },
    };
    this.activeVoice = handle;
    this.trackHandle(handle);
  }

  private trackHandle(h: StoppableHandle) {
    this.activeHandles.push(h);
    if (this.activeHandles.length > 64) {
      this.activeHandles.splice(0, this.activeHandles.length - 64);
    }
  }

  private stopActiveOneShots(fadeSec = 0.05) {
    if (this.subtitleTimeout) {
      clearTimeout(this.subtitleTimeout);
      this.subtitleTimeout = null;
    }
    for (const h of this.activeHandles) {
      h.stop(fadeSec);
    }
    this.activeHandles = [];
    this.activeVoice = null;
  }

  private stopNonVoiceHandles(fadeSec = 0.15) {
    const kept: StoppableHandle[] = [];
    for (const h of this.activeHandles) {
      if (this.activeVoice && h === this.activeVoice) {
        kept.push(h);
      } else {
        h.stop(fadeSec);
      }
    }
    this.activeHandles = kept;
  }

  inhaleNow() {
    if (!this.timeline) return;
    const plan = this.timeline.phases[this.phaseIndex];
    if (!plan || plan.phase !== 'retention') return;
    // Immediately cancel retention queue/countdown and jump to recoveryInhale
    this.accumulatedSessionSec += this.getSnapshot().elapsedInPhaseSec;
    const nextIdx = this.timeline.phases.findIndex(
      (p, i) => i > this.phaseIndex && p.phase === 'recoveryInhale',
    );
    if (nextIdx >= 0) {
      this.enterPhase(nextIdx, 0);
    }
  }

  exhaleNow() {
    if (!this.timeline) return;
    const plan = this.timeline.phases[this.phaseIndex];
    if (!plan || plan.phase !== 'recoveryHold') return;
    this.accumulatedSessionSec += this.getSnapshot().elapsedInPhaseSec;
    const nextIdx = this.timeline.phases.findIndex(
      (p, i) => i > this.phaseIndex && p.phase === 'recoveryExhale',
    );
    if (nextIdx >= 0) {
      this.enterPhase(nextIdx, 0);
    }
  }

  skipToNextPhase(force = false) {
    if (!this.timeline) return;
    const plan = this.timeline.phases[this.phaseIndex];
    if (!force && plan?.phase === 'intro' && !this.safetyNotified) return; // safety cannot be skipped unless forced
    this.accumulatedSessionSec += this.getSnapshot().elapsedInPhaseSec;
    if (this.phaseIndex + 1 < this.timeline.phases.length) {
      this.enterPhase(this.phaseIndex + 1, 0);
    } else {
      this.completeSession();
    }
  }

  skipToPreviousPhase() {
    if (!this.timeline) return;
    const targetIdx = Math.max(0, this.phaseIndex - 1);
    this.enterPhase(targetIdx, 0);
  }

  /**
   * Jump directly to a specific phase and offset (for Debug Mode timeline seeking).
   * Pre-marks events before offsetSec so they don't all fire at once.
   */
  seekTo(phaseIndex: number, offsetSec = 0) {
    if (!this.timeline || !this.context) return;
    const clampedIdx = Math.max(0, Math.min(this.timeline.phases.length - 1, phaseIndex));
    const plan = this.timeline.phases[clampedIdx];
    const safeOffset = Math.max(
      0,
      Number.isFinite(plan.durationSec) ? Math.min(offsetSec, Math.max(0, plan.durationSec - 0.1)) : offsetSec,
    );

    // Recompute accumulated session time before target phase
    let acc = 0;
    for (let i = 0; i < clampedIdx; i++) {
      const d = this.timeline.phases[i].durationSec;
      acc += Number.isFinite(d) ? d : 60;
    }
    this.accumulatedSessionSec = acc;

    this.enterPhase(clampedIdx, safeOffset, false);
    this.preloadAllSessionVoices();

    // Mark events that already passed before safeOffset as scheduled so only upcoming events play
    for (const ev of plan.events) {
      if (ev.atSec < safeOffset - 0.05) {
        this.scheduledEventIds.add(ev.id);
      }
    }

    // If paused, keep context clock aligned for resume
    if (this.status === 'paused') {
      this.pausedElapsedInPhase = safeOffset;
    }
  }

  pause() {
    if (!this.context || !this.timeline) return;
    if (
      this.status === 'idle' ||
      this.status === 'paused' ||
      this.status === 'stopped' ||
      this.status === 'done'
    ) {
      return;
    }
    this.pausedElapsedInPhase = this.context.currentTime - this.phaseStartCtxTime;
    this.status = 'paused';
    this.stopActiveOneShots(0.06);
    this.busGraph?.clearDuck();
    this.stopAmbientPad(0.5);
    this.callbacks.onSubtitle(null);
  }

  async resume() {
    if (!this.timeline) return;
    await this.ensureContext();
    if (this.status !== 'paused') return;
    const plan = this.timeline.phases[this.phaseIndex];
    if (this.timeline.settings.musicEnabled) {
      this.startAmbientPad();
    }
    // Safety rule: if paused during retention, resume goes straight to recoveryInhale
    if (plan?.phase === 'retention') {
      const nextIdx = this.timeline.phases.findIndex(
        (p, i) => i > this.phaseIndex && p.phase === 'recoveryInhale',
      );
      if (nextIdx >= 0) {
        this.enterPhase(nextIdx, 0);
        return;
      }
    }
    this.enterPhase(this.phaseIndex, this.pausedElapsedInPhase);
  }

  stopAll(fadeSec = 0.08) {
    this.stopTicker();
    this.stopActiveOneShots(fadeSec);
    this.stopAmbientPad(Math.max(0.4, fadeSec));
    this.busGraph?.clearDuck();
    this.callbacks.onSubtitle(null);
    this.status = 'stopped';
  }

  private completeSession() {
    if (this.context) {
      this.pausedElapsedInPhase = Math.max(0, this.context.currentTime - this.phaseStartCtxTime);
    }
    this.stopTicker();
    this.stopActiveOneShots(0.2);
    this.stopAmbientPad(1.5);
    this.busGraph?.clearDuck();
    this.callbacks.onSubtitle(null);
    this.status = 'done';
    this.callbacks.onSessionComplete();
    // Suspend AudioContext after fade-out so the browser uses zero background CPU/battery
    const ctx = this.context;
    if (ctx && ctx.state === 'running') {
      setTimeout(() => {
        if (this.status === 'done' || this.status === 'stopped') {
          void ctx.suspend().catch(() => {});
        }
      }, 1700);
    }
  }

  getSnapshot(): EngineSnapshot {
    if (!this.timeline || !this.context || this.phaseIndex < 0) {
      return {
        phase: this.status,
        phaseIndex: -1,
        round: 0,
        elapsedInPhaseSec: 0,
        phaseDurationSec: 0,
        sessionElapsedSec: 0,
        currentCycle: 0,
        totalCycles: 0,
        breathDirection: 'rest',
        breathPhaseProgress: 0,
        isManualRetention: false,
      };
    }

    const plan: PhasePlan | undefined = this.timeline.phases[this.phaseIndex];
    if (!plan) {
      return {
        phase: this.status,
        phaseIndex: this.phaseIndex,
        round: 0,
        elapsedInPhaseSec: 0,
        phaseDurationSec: 0,
        sessionElapsedSec: this.accumulatedSessionSec,
        currentCycle: 0,
        totalCycles: 0,
        breathDirection: 'rest',
        breathPhaseProgress: 0,
        isManualRetention: false,
      };
    }

    const elapsed =
      this.status === 'paused' || this.status === 'done' || this.status === 'stopped'
        ? this.pausedElapsedInPhase
        : Math.max(0, this.context.currentTime - this.phaseStartCtxTime);

    let currentCycle = 0;
    let breathDirection: EngineSnapshot['breathDirection'] = 'rest';
    let breathPhaseProgress = 0;

    if (plan.phase === 'breathing' && plan.cycleDurationSec && plan.totalCycles) {
      const cycleDur = plan.cycleDurationSec;
      const half = cycleDur / 2;
      const activeTotal = plan.totalCycles * cycleDur;
      if (elapsed < activeTotal) {
        currentCycle = Math.min(plan.totalCycles, Math.floor(elapsed / cycleDur) + 1);
        const within = elapsed % cycleDur;
        if (within < half) {
          breathDirection = 'in';
          breathPhaseProgress = within / half;
        } else {
          breathDirection = 'out';
          breathPhaseProgress = (within - half) / half;
        }
      } else {
        currentCycle = plan.totalCycles;
        breathDirection = 'out';
        breathPhaseProgress = 1;
      }
    } else if (plan.phase === 'recoveryInhale') {
      breathDirection = 'in';
      breathPhaseProgress = Math.min(1, elapsed / Math.max(0.1, plan.durationSec));
    } else if (plan.phase === 'recoveryHold') {
      breathDirection = 'hold';
      breathPhaseProgress = Math.min(1, elapsed / Math.max(0.1, plan.durationSec));
    } else if (plan.phase === 'recoveryExhale') {
      breathDirection = 'out';
      breathPhaseProgress = Math.min(1, elapsed / Math.max(0.1, plan.durationSec));
    } else if (plan.phase === 'retention') {
      breathDirection = 'hold';
      breathPhaseProgress = Number.isFinite(plan.durationSec)
        ? Math.min(1, elapsed / Math.max(0.1, plan.durationSec))
        : 0;
    }

    return {
      phase: this.status,
      phaseIndex: this.phaseIndex,
      round: plan.round,
      elapsedInPhaseSec: elapsed,
      phaseDurationSec: plan.durationSec,
      sessionElapsedSec: this.accumulatedSessionSec + elapsed,
      currentCycle,
      totalCycles: plan.totalCycles ?? 0,
      breathDirection,
      breathPhaseProgress,
      isManualRetention: Boolean(plan.isManualRetention),
    };
  }

  getTempo(): Tempo {
    return this.timeline?.settings.tempo ?? 'medium';
  }

  dispose() {
    this.disposed = true;
    this.stopAll(0.02);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibility);
    }
    this.busGraph?.dispose();
    if (this.context) {
      void this.context.close();
      this.context = null;
    }
  }
}
