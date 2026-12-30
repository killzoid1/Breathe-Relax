import {
  DEFAULT_MIXER,
  DEFAULT_SETTINGS,
  type BusMixerState,
  type SessionSettings,
} from '../core/types';

const KEYS = {
  settings: 'breathforge.settings.v1',
  mixer: 'breathforge.mixer.v2',
  disclaimerVersion: 'breathforge.disclaimer.version',
  auditBad: 'breathforge.audit.bad.v1',
};

function safeGet(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function loadSettings(): SessionSettings {
  const raw = safeGet(KEYS.settings);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<SessionSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      retentionLadderSec:
        Array.isArray(parsed.retentionLadderSec) && parsed.retentionLadderSec.length > 0
          ? parsed.retentionLadderSec.map((n) => Math.max(10, Math.min(180, Number(n) || 30)))
          : [...DEFAULT_SETTINGS.retentionLadderSec],
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: SessionSettings): void {
  safeSet(KEYS.settings, JSON.stringify(settings));
}

export function loadMixer(): BusMixerState {
  const raw = safeGet(KEYS.mixer);
  if (!raw) return { ...DEFAULT_MIXER };
  try {
    const parsed = JSON.parse(raw) as Partial<BusMixerState>;
    return { ...DEFAULT_MIXER, ...parsed };
  } catch {
    return { ...DEFAULT_MIXER };
  }
}

export function saveMixer(mixer: BusMixerState): void {
  safeSet(KEYS.mixer, JSON.stringify(mixer));
}

export function isDisclaimerAccepted(currentVersion: string): boolean {
  return safeGet(KEYS.disclaimerVersion) === currentVersion;
}

export function saveDisclaimerAccepted(version: string): void {
  safeSet(KEYS.disclaimerVersion, version);
}

export function loadAuditBad(): Set<string> {
  const raw = safeGet(KEYS.auditBad);
  if (!raw) return new Set();
  try {
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function saveAuditBad(bad: Set<string>): void {
  safeSet(KEYS.auditBad, JSON.stringify([...bad].sort()));
}
