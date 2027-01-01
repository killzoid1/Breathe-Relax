export type Tempo = 'fast' | 'medium' | 'slow';
export type VoiceLang = 'en' | 'ru';
export type RetentionMode = 'timer' | 'ladder' | 'manual' | 'none';
export type AnchorFrequency = 'every' | 'every5' | 'off';
export type CueFrequency = 'off' | 'rare' | 'medium' | 'frequent';

export type VoicePhase = 'intro' | 'breath' | 'retention' | 'recovery' | 'outro' | 'any';
export type VoiceCategory =
  | 'intro'
  | 'safety'
  | 'anchors'
  | 'cues'
  | 'counts'
  | 'transitions'
  | 'retention'
  | 'recovery'
  | 'outro';

export type AudioFlag = 'too_short' | 'too_long' | 'silent' | 'clipped' | 'over_limit';

export interface VoiceEntry {
  id: string;
  path: string;
  phase: VoicePhase;
  category: VoiceCategory;
  meaning: string;
  variant: number;
  text: string;
  condition: string;
  expectedSec: number;
  priority: number;
  available: boolean;
  readable: boolean;
  sizeBytes: number;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  rmsDb: number;
  peakDb: number;
  gainDb: number;
  disabled: boolean;
  flags: AudioFlag[];
  isMvp?: boolean;
  error?: string;
}

export interface BreathEntry {
  id: string;
  path: string;
  tempo: Tempo | 'recovery';
  direction: 'in' | 'out';
  variant: number;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  sizeBytes: number;
  gainDb: number;
}

export interface PadEntry {
  id: string;
  path: string;
  key: string;
  variant: number;
  durationSec: number;
  sizeBytes: number;
}

export interface InstrumentEntry {
  id: string;
  path: string;
  instrument: string;
  note: string;
  midi: number;
  variant: number;
  durationSec: number;
  sizeBytes: number;
}

export interface ChimeEntry {
  id: string;
  path: string;
  kind: 'retention_start' | 'recovery_start' | 'session_end';
  variant: number;
  durationSec: number;
  sizeBytes: number;
}

export interface Disclaimer {
  ru: string;
  en: string;
  version: string;
}

export interface Manifest {
  version: number;
  contentHash: string;
  disclaimer: Disclaimer;
  mvpVoice: string[];
  voice: VoiceEntry[];
  breath: Record<Tempo | 'recovery', { in: BreathEntry[]; out: BreathEntry[] }>;
  pads: PadEntry[];
  instruments: InstrumentEntry[];
  chimes: Record<'retention_start' | 'recovery_start' | 'session_end', ChimeEntry[]>;
  diagnostics: {
    extraFiles: string[];
    invalidFiles: Array<{ path: string; error?: string }>;
  };
}

export interface BusMixerState {
  master: number;
  voice: number;
  breath: number;
  ambient: number;
  melody: number;
  sfx: number;
  muted: boolean;
}

export interface SessionSettings {
  rounds: number;
  cycles: number;
  tempo: Tempo;
  retentionMode: RetentionMode;
  retentionSharedSec: number;
  retentionLadderSec: number[];
  recoverySec: number;
  anchorsAfterIntro: AnchorFrequency;
  anchorIntroCycles: number;
  cueFrequency: CueFrequency;
  subtitlesEnabled: boolean;
  musicEnabled: boolean;
  skipIntro?: boolean;
  voiceLang?: VoiceLang;
  continuousMinutes?: number;
  selectedPadKey: string; // 'auto' or e.g. 'dmin'
  seed: string;
}

export const TEMPO_CYCLE_SECONDS: Record<Tempo, number> = {
  fast: 3,
  medium: 4,
  slow: 6,
};

export const CUE_INTERVAL_SECONDS: Record<Exclude<CueFrequency, 'off'>, number> = {
  rare: 30,
  medium: 18,
  frequent: 10,
};

export const DEFAULT_SETTINGS: SessionSettings = {
  rounds: 3,
  cycles: 30,
  tempo: 'medium',
  retentionMode: 'ladder',
  retentionSharedSec: 45,
  retentionLadderSec: [45, 60, 75],
  recoverySec: 15,
  anchorsAfterIntro: 'every5',
  anchorIntroCycles: 5,
  cueFrequency: 'medium',
  subtitlesEnabled: true,
  musicEnabled: true,
  skipIntro: false,
  voiceLang: 'ru',
  continuousMinutes: 15,
  selectedPadKey: 'auto',
  seed: '',
};

export const DEFAULT_MIXER: BusMixerState = {
  master: 0.9,
  voice: 0.75,
  breath: 0.45,
  ambient: 0.7,
  melody: 0.7,
  sfx: 0.7,
  muted: false,
};

export interface Preset {
  id: string;
  name: string;
  description: string;
  settings: Partial<SessionSettings>;
}

export const PRESETS: Preset[] = [
  {
    id: 'gentle',
    name: 'Мягкий',
    description: '2 раунда · 20 циклов · медленно · 45–60 с',
    settings: {
      rounds: 2,
      cycles: 20,
      tempo: 'slow',
      retentionMode: 'ladder',
      retentionLadderSec: [45, 60],
      recoverySec: 15,
    },
  },
  {
    id: 'classic',
    name: 'Классический',
    description: '3 раунда · 30 циклов · средний · 45–60–75 с',
    settings: {
      rounds: 3,
      cycles: 30,
      tempo: 'medium',
      retentionMode: 'ladder',
      retentionLadderSec: [45, 60, 75],
      recoverySec: 15,
    },
  },
  {
    id: 'fast',
    name: 'Быстрый темп',
    description: '3 раунда · 30 циклов · быстро · 45–60–75 с',
    settings: {
      rounds: 3,
      cycles: 30,
      tempo: 'fast',
      retentionMode: 'ladder',
      retentionLadderSec: [45, 60, 75],
      recoverySec: 15,
    },
  },
  {
    id: 'sleep',
    name: 'Без задержек',
    description: 'Плавное дыхание без задержек · таймер автовыключения',
    settings: {
      rounds: 1,
      tempo: 'slow',
      retentionMode: 'none',
      continuousMinutes: 15,
    },
  },
];

export type ConditionContext = {
  cycles: number;
  tempo: Tempo;
  rounds: number;
  round: number;
  retention: number;
  retention_mode: 'timer' | 'manual';
  recovery: number;
};

export type SessionPhase =
  | 'idle'
  | 'intro'
  | 'roundAnnounce'
  | 'breathing'
  | 'retention'
  | 'recoveryInhale'
  | 'recoveryHold'
  | 'recoveryExhale'
  | 'roundBridge'
  | 'outro'
  | 'paused'
  | 'stopped'
  | 'done';

export type ActivePhase = Exclude<SessionPhase, 'idle' | 'paused' | 'stopped' | 'done'>;

export interface VoiceCueEvent {
  type: 'voice';
  id: string;
  atSec: number; // relative to phase start
  durationSec: number;
  entry: VoiceEntry;
  priority: number;
  required: boolean;
  isSafety?: boolean;
  cycleIndex?: number; // 1-based for breathing
}

export interface BreathCueEvent {
  type: 'breath';
  id: string;
  atSec: number;
  durationSec: number;
  direction: 'in' | 'out';
  tempo: Tempo | 'recovery';
  cycleIndex?: number;
}

export interface ChimeCueEvent {
  type: 'chime';
  id: string;
  atSec: number;
  kind: 'retention_start' | 'recovery_start' | 'session_end';
}

export type PhaseEvent = VoiceCueEvent | BreathCueEvent | ChimeCueEvent;

export interface PhasePlan {
  phase: ActivePhase;
  round: number; // 1..rounds (0 for intro/outro)
  durationSec: number; // Infinity for manual retention
  isManualRetention?: boolean;
  cycleDurationSec?: number;
  totalCycles?: number;
  safetyEndSec?: number; // For intro: time when all 4 safety phrases finish
  events: PhaseEvent[];
}

export interface SessionTimeline {
  seed: string;
  settings: SessionSettings;
  phases: PhasePlan[];
  totalEstimatedSec: number;
}

export interface SessionState {
  phase: SessionPhase;
  previousPhase: ActivePhase | null;
  round: number;
  totalRounds: number;
  phaseIndex: number; // index into timeline.phases
  phaseStartedAtSec: number;
  elapsedInPhaseSec: number;
  safetyCompleted: boolean;
  sessionElapsedSec: number;
  subtitle: string | null;
  breathDirection: 'in' | 'out' | 'hold' | 'rest';
  currentCycle: number;
  totalCycles: number;
}

export type SessionEvent =
  | { type: 'START'; totalRounds: number; totalCycles: number }
  | { type: 'ENTER_PHASE'; phase: ActivePhase; phaseIndex: number; round: number; totalCycles?: number }
  | { type: 'SAFETY_COMPLETED' }
  | { type: 'INHALE_NOW' }
  | { type: 'EXHALE_NOW' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'STOP' }
  | { type: 'COMPLETE' }
  | { type: 'RESET' }
  | { type: 'TICK'; elapsedInPhaseSec: number; sessionElapsedSec: number; currentCycle?: number; breathDirection?: 'in' | 'out' | 'hold' | 'rest' }
  | { type: 'SET_SUBTITLE'; text: string | null };

export function getRetentionForRound(settings: SessionSettings, round: number): number {
  if (settings.retentionMode === 'timer') {
    return settings.retentionSharedSec;
  }
  if (settings.retentionMode === 'ladder') {
    const ladder = settings.retentionLadderSec;
    if (!ladder || ladder.length === 0) return settings.retentionSharedSec;
    const idx = Math.min(Math.max(0, round - 1), ladder.length - 1);
    return ladder[idx];
  }
  return 0;
}

export function getConditionContext(
  settings: SessionSettings,
  round: number,
): ConditionContext {
  return {
    cycles: settings.cycles,
    tempo: settings.tempo,
    rounds: settings.rounds,
    round,
    retention: getRetentionForRound(settings, round),
    retention_mode: settings.retentionMode === 'manual' ? 'manual' : 'timer',
    recovery: settings.recoverySec,
  };
}
