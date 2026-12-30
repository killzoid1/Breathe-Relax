import { evaluateCondition } from './conditions';
import { Deck, type PRNG } from './prng';
import type { ConditionContext, VoiceEntry } from './types';

export interface SelectionOptions {
  allowDisabledIds?: Set<string>;
}

/**
 * Returns effective playable duration for a voice entry using trim bounds when available.
 */
export function getEffectiveDuration(entry: VoiceEntry): number {
  if (!entry.readable || entry.durationSec <= 0) {
    return Math.max(0.8, entry.expectedSec || 1.2);
  }
  const trimmed = entry.trimEndSec - entry.trimStartSec;
  if (trimmed > 0.12 && trimmed <= entry.durationSec + 0.05) {
    return trimmed;
  }
  return entry.durationSec;
}

/**
 * Deterministic phrase selector with anti-repeat per meaning and deck-style random selection.
 */
export class PhraseSelector {
  private readonly voiceEntries: readonly VoiceEntry[];
  private readonly prng: PRNG;
  private readonly lastByMeaning = new Map<string, string>();
  private readonly randomDecks = new Map<string, Deck<VoiceEntry>>();
  private readonly disabledPaths: Set<string>;

  constructor(
    voiceEntries: readonly VoiceEntry[],
    prng: PRNG,
    disabledPaths: Iterable<string> = [],
  ) {
    this.voiceEntries = voiceEntries;
    this.prng = prng;
    this.disabledPaths = new Set(disabledPaths);
  }

  private isPlayable(entry: VoiceEntry): boolean {
    if (this.disabledPaths.has(entry.path) || entry.disabled) return false;
    if (entry.flags?.includes('silent') || (entry.readable && entry.rmsDb < -45)) return false;
    return entry.available && entry.readable;
  }

  private candidates(
    phase: string | null,
    category: string | null,
    meaning: string | null,
    ctx: ConditionContext,
    onlyPlayable: boolean,
  ): VoiceEntry[] {
    return this.voiceEntries.filter((e) => {
      if (phase && e.phase !== phase) return false;
      if (category && e.category !== category) return false;
      if (meaning && e.meaning !== meaning) return false;
      if (!evaluateCondition(e.condition, ctx)) return false;
      if (onlyPlayable && !this.isPlayable(e)) return false;
      return true;
    });
  }

  /**
   * Pick one variant for a specific phase/category/meaning.
   * Avoids repeating the same id twice in a row when multiple variants exist.
   * Falls back to unplayable entry (so UI can render subtitle for required/safety phrases).
   */
  pickMeaning(
    phase: string,
    category: string,
    meaning: string,
    ctx: ConditionContext,
    allowSubtitleFallback = true,
    maxDurationSec?: number,
  ): VoiceEntry | null {
    let pool = this.candidates(phase, category, meaning, ctx, true);
    if (pool.length === 0) {
      if (!allowSubtitleFallback) return null;
      pool = this.candidates(phase, category, meaning, ctx, false);
      if (pool.length === 0) return null;
    }

    if (maxDurationSec !== undefined && pool.length > 1) {
      const fitting = pool.filter((e) => getEffectiveDuration(e) <= maxDurationSec);
      if (fitting.length > 0) {
        pool = fitting;
      } else {
        // Fall back to the shortest available variant so the cue is never silently dropped
        const sorted = [...pool].sort((a, b) => getEffectiveDuration(a) - getEffectiveDuration(b));
        pool = [sorted[0]];
      }
    }

    const key = `${phase}__${category}__${meaning}`;
    const lastId = this.lastByMeaning.get(key);
    if (pool.length > 1 && lastId) {
      const filtered = pool.filter((e) => e.id !== lastId);
      if (filtered.length > 0) pool = filtered;
    }

    const chosen = this.prng.pick(pool);
    this.lastByMeaning.set(key, chosen.id);
    return chosen;
  }

  /**
   * Pick a random-condition entry from a pool of (phase, category) using a deck (no repeats until exhausted).
   */
  pickRandomFromCategory(
    phase: string,
    category: string,
    ctx: ConditionContext,
    allowedMeanings?: readonly string[],
  ): VoiceEntry | null {
    const deckKey = `${phase}__${category}__${allowedMeanings ? allowedMeanings.join(',') : '*'}`;
    let deck = this.randomDecks.get(deckKey);
    if (!deck) {
      const pool = this.voiceEntries.filter((e) => {
        if (e.phase !== phase || e.category !== category) return false;
        if (e.condition !== 'random') return false;
        if (allowedMeanings && !allowedMeanings.includes(e.meaning)) return false;
        if (!this.isPlayable(e)) return false;
        return true;
      });
      deck = new Deck(pool, this.prng.fork(`deck:${deckKey}`), (e) => e.id);
      this.randomDecks.set(deckKey, deck);
    }

    // Try up to a few draws to satisfy dynamic condition (if any)
    for (let i = 0; i < 6; i++) {
      const candidate = deck.draw();
      if (!candidate) return null;
      if (evaluateCondition(candidate.condition, ctx)) {
        return candidate;
      }
    }
    return null;
  }
}
