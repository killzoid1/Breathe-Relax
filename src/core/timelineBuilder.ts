import { getEffectiveDuration, PhraseSelector } from './phraseSelector';
import { createPRNG, generateSeed } from './prng';
import {
  CUE_INTERVAL_SECONDS,
  getConditionContext,
  getRetentionForRound,
  TEMPO_CYCLE_SECONDS,
  type BreathCueEvent,
  type Manifest,
  type PhaseEvent,
  type PhasePlan,
  type SessionSettings,
  type SessionTimeline,
  type VoiceCueEvent,
  type VoiceEntry,
} from './types';

const MIN_VOICE_GAP = 0.45;
const ANCHOR_MIN_GAP = 0.12;
const SAFETY_MIN_GAP = 0.8;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function makeVoiceEvent(
  id: string,
  atSec: number,
  entry: VoiceEntry,
  required: boolean,
  extra?: Partial<VoiceCueEvent>,
): VoiceCueEvent {
  return {
    type: 'voice',
    id,
    atSec,
    durationSec: getEffectiveDuration(entry),
    entry,
    priority: required && entry.priority < 2 ? 2 : entry.priority,
    required,
    ...extra,
  };
}

/**
 * Checks whether a candidate voice event [start, end] fits without colliding
 * with any already scheduled voice events (keeping MIN_VOICE_GAP).
 */
function canPlaceVoice(
  existing: readonly PhaseEvent[],
  startSec: number,
  durationSec: number,
  gap = MIN_VOICE_GAP,
): boolean {
  const endSec = startSec + durationSec;
  for (const ev of existing) {
    if (ev.type !== 'voice') continue;
    const evStart = ev.atSec;
    const evEnd = ev.atSec + ev.durationSec;
    if (startSec < evEnd + gap && endSec + gap > evStart) {
      return false;
    }
  }
  return true;
}

export function buildSessionTimeline(
  manifest: Manifest,
  rawSettings: SessionSettings,
  disabledPaths: Iterable<string> = [],
): SessionTimeline {
  const seed = rawSettings.seed.trim() || generateSeed();
  const settings: SessionSettings = { ...rawSettings, seed };
  const rootPrng = createPRNG(seed);
  const voicePrng = rootPrng.fork('voice');
  const selector = new PhraseSelector(manifest.voice, voicePrng, disabledPaths);

  const phases: PhasePlan[] = [];
  let evCounter = 0;
  const nextId = (prefix: string) => `${prefix}_${++evCounter}`;

  // 1. INTRO (with mandatory 4 safety phrases; skipped when user enables skipIntro)
  if (!settings.skipIntro) {
    const ctx = getConditionContext(settings, 1);
    const events: PhaseEvent[] = [];
    let cursor = 0.4;

    const welcome = selector.pickMeaning('intro', 'intro', 'welcome', ctx, true);
    if (welcome) {
      const ev = makeVoiceEvent(nextId('intro_welcome'), cursor, welcome, true);
      events.push(ev);
      cursor += ev.durationSec + voicePrng.range(0.6, 1.0);
    }

    // 1-2 optional settling phrases
    const optionalCount = voicePrng.int(1, 2);
    for (let i = 0; i < optionalCount; i++) {
      const opt = selector.pickRandomFromCategory('intro', 'intro', ctx, [
        'settle',
        'arrive',
        'own_pace',
      ]);
      if (opt) {
        const ev = makeVoiceEvent(nextId('intro_opt'), cursor, opt, false);
        events.push(ev);
        cursor += ev.durationSec + voicePrng.range(0.6, 1.1);
      }
    }

    // ALL 4 safety phrases (never skipped, priority 4)
    const safetyMeanings = ['position', 'water', 'no_force', 'stop'] as const;
    for (const m of safetyMeanings) {
      const safety = selector.pickMeaning('intro', 'safety', m, ctx, true);
      if (safety) {
        const ev = makeVoiceEvent(nextId(`safety_${m}`), cursor, safety, true, {
          priority: 4,
          isSafety: true,
        });
        events.push(ev);
        cursor += ev.durationSec + SAFETY_MIN_GAP;
      }
    }
    const safetyEndSec = cursor;

    const ready = selector.pickMeaning('intro', 'intro', 'ready', ctx, true);
    if (ready) {
      const ev = makeVoiceEvent(nextId('intro_ready'), cursor, ready, true);
      events.push(ev);
      cursor += ev.durationSec + 0.7;
    }

    const startBreath = selector.pickMeaning('intro', 'transitions', 'start_breathing', ctx, true);
    if (startBreath) {
      const ev = makeVoiceEvent(nextId('intro_start'), cursor, startBreath, true);
      events.push(ev);
      cursor += ev.durationSec + 1.5;
    }

    phases.push({
      phase: 'intro',
      round: 0,
      durationSec: Math.max(cursor, 2.5),
      safetyEndSec,
      events,
    });
  }

  // 1b. CONTINUOUS BREATHING MODE (no holds/retentions — ideal for lying down / sleep)
  if (settings.retentionMode === 'none') {
    const cycleDur = TEMPO_CYCLE_SECONDS[settings.tempo];
    const halfDur = cycleDur / 2;
    const minutes = Math.max(1, Math.min(120, Math.round(settings.continuousMinutes ?? 15)));
    const totalCycles = Math.max(1, Math.round((minutes * 60) / cycleDur));
    const totalBreathDur = totalCycles * cycleDur;
    const ctx = getConditionContext({ ...settings, rounds: 1, cycles: totalCycles }, 1);
    const maxAnchorDur = Math.max(0.8, halfDur - ANCHOR_MIN_GAP);
    const events: PhaseEvent[] = [];

    const findAnchor = (id: string) =>
      manifest.voice.find((v) => v.id === id && v.available && v.readable && !v.disabled) ?? null;

    // Schedule breath audio + paired voice anchors ("Вдох / Выдох" priority)
    for (let c = 1; c <= totalCycles; c++) {
      const cycleStart = (c - 1) * cycleDur;
      events.push({
        type: 'breath',
        id: nextId(`sleep_c${c}_in`),
        atSec: cycleStart,
        durationSec: halfDur,
        direction: 'in',
        tempo: settings.tempo,
        cycleIndex: c,
      } satisfies BreathCueEvent);

      events.push({
        type: 'breath',
        id: nextId(`sleep_c${c}_out`),
        atSec: cycleStart + halfDur,
        durationSec: halfDur,
        direction: 'out',
        tempo: settings.tempo,
        cycleIndex: c,
      } satisfies BreathCueEvent);

      // Keep the gentle hypnotic cadence: first 6 cycles every breath, then ~every 2nd cycle
      const shouldSpeakAnchor = c <= 6 || c % 2 === 1;
      if (shouldSpeakAnchor) {
        let inAnchor: VoiceEntry | null = null;
        let outAnchor: VoiceEntry | null = null;
        if (c === 1) {
          inAnchor = findAnchor('breath__anchors__in__v02');
          outAnchor = findAnchor('breath__anchors__out__v02');
        } else {
          const r = voicePrng.next();
          if (r < 0.7) {
            inAnchor = findAnchor('breath__anchors__in__v01');
            outAnchor = findAnchor('breath__anchors__out__v01');
          } else if (r < 0.9) {
            inAnchor = findAnchor('breath__anchors__in__v02');
            outAnchor = findAnchor('breath__anchors__out__v02');
          } else {
            inAnchor = selector.pickMeaning('breath', 'anchors', 'in', ctx, false, maxAnchorDur);
            outAnchor = selector.pickMeaning('breath', 'anchors', 'out', ctx, false, maxAnchorDur);
          }
        }

        if (inAnchor && getEffectiveDuration(inAnchor) <= maxAnchorDur + 0.15) {
          const dur = Math.min(getEffectiveDuration(inAnchor), maxAnchorDur);
          const ev = makeVoiceEvent(nextId(`sleep_c${c}_ain`), cycleStart, inAnchor, c === 1, {
            priority: 2,
            cycleIndex: c,
            durationSec: dur,
          });
          if (canPlaceVoice(events, ev.atSec, ev.durationSec, ANCHOR_MIN_GAP)) {
            events.push(ev);
          }
        }
        if (outAnchor && getEffectiveDuration(outAnchor) <= maxAnchorDur + 0.15) {
          const dur = Math.min(getEffectiveDuration(outAnchor), maxAnchorDur);
          const ev = makeVoiceEvent(nextId(`sleep_c${c}_aout`), cycleStart + halfDur, outAnchor, c === 1, {
            priority: 2,
            cycleIndex: c,
            durationSec: dur,
          });
          if (canPlaceVoice(events, ev.atSec, ev.durationSec, ANCHOR_MIN_GAP)) {
            events.push(ev);
          }
        }
      }
    }

    // Interleave soft relaxing body-scan / sleep cues every ~24–38s
    if (settings.cueFrequency !== 'off') {
      let nextCueAt = Math.min(totalBreathDur - 15, voicePrng.range(18, 26));
      let cueToggle = 0;
      while (nextCueAt < totalBreathDur - 12) {
        const cueEntry =
          cueToggle % 2 === 0
            ? selector.pickRandomFromCategory('breath', 'cues', ctx)
            : selector.pickRandomFromCategory('retention', 'retention', ctx, [
                'relax',
                'warmth',
                'pulse',
                'scan',
                'presence',
              ]);
        if (cueEntry) {
          const dur = getEffectiveDuration(cueEntry);
          if (nextCueAt + dur < totalBreathDur - 6) {
            // Clear any anchor overlapping the cue so the relaxing phrase plays smoothly
            for (let i = events.length - 1; i >= 0; i--) {
              const e = events[i];
              if (
                e.type === 'voice' &&
                !e.required &&
                e.atSec < nextCueAt + dur + 0.4 &&
                e.atSec + e.durationSec + 0.4 > nextCueAt
              ) {
                events.splice(i, 1);
              }
            }
            if (canPlaceVoice(events, nextCueAt, dur, MIN_VOICE_GAP)) {
              events.push(
                makeVoiceEvent(nextId('sleep_cue'), nextCueAt, cueEntry, false, { priority: 1 }),
              );
              cueToggle++;
            }
          }
        }
        nextCueAt += voicePrng.range(24, 38);
      }
    }

    events.sort((a, b) => a.atSec - b.atSec);
    phases.push({
      phase: 'breathing',
      round: 1,
      durationSec: totalBreathDur,
      cycleDurationSec: cycleDur,
      totalCycles,
      events,
    });

    // Gentle outro & soft music fade
    const outroEvents: PhaseEvent[] = [];
    let cursor = 0.8;
    const natural = selector.pickMeaning('outro', 'outro', 'natural', ctx, false);
    if (natural) {
      const ev = makeVoiceEvent(nextId('sleep_outro_nat'), cursor, natural, true, { priority: 2 });
      outroEvents.push(ev);
      cursor += ev.durationSec + 1.2;
    }
    const rest = selector.pickRandomFromCategory('outro', 'outro', ctx, ['rest', 'thanks']);
    if (rest) {
      const ev = makeVoiceEvent(nextId('sleep_outro_rest'), cursor, rest, false, { priority: 1 });
      outroEvents.push(ev);
      cursor += ev.durationSec + 1.2;
    }
    const goodbye = selector.pickMeaning('outro', 'outro', 'goodbye', ctx, false);
    if (goodbye) {
      const ev = makeVoiceEvent(nextId('sleep_outro_bye'), cursor, goodbye, true, { priority: 2 });
      outroEvents.push(ev);
      cursor += ev.durationSec + 1.0;
    }
    phases.push({
      phase: 'outro',
      round: 1,
      durationSec: cursor + 6.0,
      events: outroEvents,
    });

    const totalEstimatedSec = phases.reduce(
      (sum, p) => sum + (Number.isFinite(p.durationSec) ? p.durationSec : 60),
      0,
    );
    return { seed, settings, phases, totalEstimatedSec };
  }

  // 2. ROUNDS
  for (let round = 1; round <= settings.rounds; round++) {
    const ctx = getConditionContext(settings, round);
    const isLast = round === settings.rounds;

    // 2a. Round announce
    {
      const events: PhaseEvent[] = [];
      let cursor = 0.2;
      let meaning: string;
      if (isLast) {
        meaning = 'round_final';
      } else if (round <= 10) {
        meaning = `round_${pad2(round)}`;
      } else {
        meaning = 'round_next';
      }
      const ann = selector.pickMeaning('any', 'counts', meaning, ctx, true);
      if (ann) {
        const ev = makeVoiceEvent(nextId(`round_ann_${round}`), cursor, ann, true, {
          priority: 3,
        });
        events.push(ev);
        cursor += ev.durationSec + 2.6;
      }
      phases.push({
        phase: 'roundAnnounce',
        round,
        durationSec: Math.max(cursor, 3.2),
        events,
      });
    }

    // 2b. Active breathing
    {
      const cycleDur = TEMPO_CYCLE_SECONDS[settings.tempo];
      const halfDur = cycleDur / 2;
      const totalBreathDur = settings.cycles * cycleDur;
      const events: PhaseEvent[] = [];

      // Schedule breath sound events and mandatory counts/anchors first
      for (let c = 1; c <= settings.cycles; c++) {
        const cycleStart = (c - 1) * cycleDur;
        const remaining = settings.cycles - c + 1;

        events.push({
          type: 'breath',
          id: nextId(`r${round}_c${c}_in`),
          atSec: cycleStart,
          durationSec: halfDur,
          direction: 'in',
          tempo: settings.tempo,
          cycleIndex: c,
        } satisfies BreathCueEvent);

        events.push({
          type: 'breath',
          id: nextId(`r${round}_c${c}_out`),
          atSec: cycleStart + halfDur,
          durationSec: halfDur,
          direction: 'out',
          tempo: settings.tempo,
          cycleIndex: c,
        } satisfies BreathCueEvent);

        // Counts left_10, left_5, left_1 take precedence on their cycle
        let countPlaced = false;
        const countMeaning =
          remaining === 10 && ctx.cycles > 10
            ? 'left_10'
            : remaining === 5 && ctx.cycles > 5
              ? 'left_5'
              : remaining === 1 && ctx.cycles > 1
                ? 'left_1'
                : null;

        if (countMeaning) {
          const countEntry = selector.pickMeaning('breath', 'counts', countMeaning, ctx, false);
          if (countEntry) {
            const atSec =
              countMeaning === 'left_1'
                ? Math.max(0, cycleStart - 0.15)
                : cycleStart;
            const ev = makeVoiceEvent(nextId(`r${round}_${countMeaning}`), atSec, countEntry, true, {
              priority: 3,
              cycleIndex: c,
            });
            events.push(ev);
            countPlaced = true;
          }
        }

        // Anchors in/out — always prefer variants that fit within halfDur so cycle 1 (and fast tempo) never skips "in"
        const shouldAnchor =
          c <= settings.anchorIntroCycles ||
          (settings.anchorsAfterIntro === 'every') ||
          (settings.anchorsAfterIntro === 'every5' && c % 5 === 0);
        const maxAnchorDur = Math.max(0.8, halfDur - ANCHOR_MIN_GAP);

        const findAnchor = (id: string) =>
          manifest.voice.find((v) => v.id === id && v.available && v.readable && !v.disabled) ?? null;

        let pairedIn: VoiceEntry | null = null;
        let pairedOut: VoiceEntry | null = null;
        if (shouldAnchor) {
          if (c === 1) {
            // Always start cycle 1 clearly with matching pair (v02: "Вдыхай." / "Выдыхай.")
            pairedIn = findAnchor('breath__anchors__in__v02');
            pairedOut = findAnchor('breath__anchors__out__v02');
          } else {
            const roll = voicePrng.next();
            if (roll < 0.7) {
              // 70%: clean crisp matching pair ("Вдох." / "Выдох.")
              pairedIn = findAnchor('breath__anchors__in__v01');
              pairedOut = findAnchor('breath__anchors__out__v01');
            } else if (roll < 0.9) {
              // 20%: soft matching pair ("Вдыхай." / "Выдыхай.")
              pairedIn = findAnchor('breath__anchors__in__v02');
              pairedOut = findAnchor('breath__anchors__out__v02');
            }
          }
        }

        if (shouldAnchor && !countPlaced) {
          let inAnchor: VoiceEntry | null = pairedIn;
          if (!inAnchor) {
            inAnchor = selector.pickMeaning(
              'breath',
              'anchors',
              'in',
              ctx,
              false,
              maxAnchorDur,
            );
          }
          if (inAnchor) {
            const dur = c === 1 ? Math.min(getEffectiveDuration(inAnchor), maxAnchorDur) : getEffectiveDuration(inAnchor);
            const ev = makeVoiceEvent(nextId(`r${round}_c${c}_ain`), cycleStart, inAnchor, c === 1, {
              priority: c === 1 ? 3 : 2,
              cycleIndex: c,
              durationSec: dur,
            });
            if (c === 1 || canPlaceVoice(events, ev.atSec, ev.durationSec, ANCHOR_MIN_GAP)) {
              events.push(ev);
            }
          }
        }
        if (shouldAnchor && remaining !== 1) {
          let outAnchor: VoiceEntry | null = pairedOut;
          if (!outAnchor) {
            outAnchor = selector.pickMeaning(
              'breath',
              'anchors',
              'out',
              ctx,
              false,
              maxAnchorDur,
            );
          }
          const outAt = cycleStart + halfDur;
          if (outAnchor && (c === 1 || getEffectiveDuration(outAnchor) <= maxAnchorDur + 0.15)) {
            const dur = c === 1 ? Math.min(getEffectiveDuration(outAnchor), maxAnchorDur) : getEffectiveDuration(outAnchor);
            const ev = makeVoiceEvent(nextId(`r${round}_c${c}_aout`), outAt, outAnchor, c === 1, {
              priority: c === 1 ? 3 : 2,
              cycleIndex: c,
              durationSec: dur,
            });
            if (c === 1 || canPlaceVoice(events, ev.atSec, ev.durationSec, ANCHOR_MIN_GAP)) {
              events.push(ev);
            }
          }
        }
      }

      // Schedule optional cues between cycle 6 and left_10 (or left_5)
      if (settings.cueFrequency !== 'off') {
        const minCueInterval = CUE_INTERVAL_SECONDS[settings.cueFrequency];
        const firstCueCycle = Math.min(settings.cycles, settings.anchorIntroCycles + 1);
        const lastCueRemaining = ctx.cycles > 10 ? 11 : ctx.cycles > 5 ? 6 : 2;
        const lastCueCycle = settings.cycles - lastCueRemaining + 1;
        let lastCueAt = -Infinity;

        for (let c = firstCueCycle; c <= lastCueCycle; c++) {
          const cueAt = (c - 1) * cycleDur + 0.1;
          if (cueAt - lastCueAt < minCueInterval) continue;
          const cueEntry = selector.pickRandomFromCategory('breath', 'cues', ctx);
          if (!cueEntry) continue;
          const dur = getEffectiveDuration(cueEntry);
          if (cueAt + dur > totalBreathDur - 0.5) continue;
          if (!canPlaceVoice(events, cueAt, dur, MIN_VOICE_GAP)) continue;
          events.push(
            makeVoiceEvent(nextId(`r${round}_cue_${c}`), cueAt, cueEntry, false, {
              priority: 1,
              cycleIndex: c,
            }),
          );
          lastCueAt = cueAt;
        }
      }

      // Transition to hold aligned cleanly on the FINAL exhale (no dead extra gap after "Final breath.")
      const toHold = selector.pickMeaning('breath', 'transitions', 'to_hold', ctx, true);
      let phaseEnd = totalBreathDur;
      if (toHold) {
        const lastExhaleStart = Math.max(0, totalBreathDur - halfDur);
        const toHoldAt = Math.max(
          lastExhaleStart,
          ...events
            .filter((e): e is VoiceCueEvent => e.type === 'voice')
            .map((e) => e.atSec + e.durationSec + MIN_VOICE_GAP),
        );
        const ev = makeVoiceEvent(nextId(`r${round}_to_hold`), toHoldAt, toHold, true, {
          priority: 2,
        });
        events.push(ev);
        phaseEnd = Math.max(phaseEnd, ev.atSec + ev.durationSec + 1.0);
      }

      // Announce upcoming hold duration BEFORE entering retention (when recorded file exists)
      if (settings.retentionMode !== 'manual') {
        const upcomingRetention = getRetentionForRound(settings, round);
        const supportedHolds = [15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 120, 150, 180] as const;
        const holdDurMeaning = supportedHolds.includes(upcomingRetention as (typeof supportedHolds)[number])
          ? `hold_${upcomingRetention}s`
          : null;
        if (holdDurMeaning) {
          const holdAnn = selector.pickMeaning('retention', 'counts', holdDurMeaning, ctx, false);
          if (holdAnn) {
            const annAt = Math.max(
              totalBreathDur,
              ...events
                .filter((e): e is VoiceCueEvent => e.type === 'voice')
                .map((e) => e.atSec + e.durationSec + 0.65),
            );
            const ev = makeVoiceEvent(nextId(`r${round}_pre_${holdDurMeaning}`), annAt, holdAnn, true, {
              priority: 2,
            });
            events.push(ev);
            phaseEnd = Math.max(phaseEnd, ev.atSec + ev.durationSec + 1.2);
          }
        }
      }

      events.sort((a, b) => a.atSec - b.atSec);
      phases.push({
        phase: 'breathing',
        round,
        durationSec: phaseEnd,
        cycleDurationSec: cycleDur,
        totalCycles: settings.cycles,
        events,
      });
    }

    // 2c. Retention
    {
      const isManual = settings.retentionMode === 'manual';
      const targetSec = isManual ? Infinity : getRetentionForRound(settings, round);
      const events: PhaseEvent[] = [];

      events.push({
        type: 'chime',
        id: nextId(`r${round}_chime_ret`),
        atSec: 0,
        kind: 'retention_start',
      });

      let cursor = 1.4;
      const startPhrase = selector.pickMeaning('retention', 'retention', 'start', ctx, true);
      if (startPhrase) {
        const ev = makeVoiceEvent(nextId(`r${round}_ret_start`), cursor, startPhrase, true, {
          priority: 2,
        });
        events.push(ev);
        cursor += ev.durationSec + 0.8;
      }

      if (isManual) {
        const manualPhrase = selector.pickMeaning('retention', 'retention', 'manual', ctx, true);
        if (manualPhrase) {
          const ev = makeVoiceEvent(nextId(`r${round}_ret_manual`), cursor, manualPhrase, true, {
            priority: 2,
          });
          events.push(ev);
          cursor += ev.durationSec + 0.8;
        }
      }

      // Timer countdown and left_* warnings (inside target duration, never extending it)
      if (!isManual && Number.isFinite(targetSec)) {
        // Space 5..1 evenly by actual clip length so RU/EN digits never overlap or get dropped
        const countStep = 1.24;
        const countdownStart = Math.max(0, targetSec - countStep * 5);
        for (let num = 5; num >= 1; num--) {
          const at = Math.max(0, targetSec - num * countStep);
          const entry = selector.pickMeaning('recovery', 'counts', `num_${pad2(num)}`, ctx, false);
          if (entry) {
            const maxAllowedDur = Math.max(0.5, countStep - 0.04);
            const dur = Math.min(getEffectiveDuration(entry), maxAllowedDur);
            const ev = makeVoiceEvent(nextId(`r${round}_ret_num_${num}`), at, entry, true, {
              priority: 3,
              durationSec: dur,
            });
            if (canPlaceVoice(events, ev.atSec, ev.durationSec, 0.02)) {
              events.push(ev);
            }
          }
        }

        // Only speak major milestone warnings in the SECOND half of retention (at >= targetSec / 2)
        // with generous spacing so retention stays calm and unhurried.
        const halfMark = targetSec / 2;
        const warningMarks = [60, 30] as const;
        const scheduledWarningAts: number[] = [];

        // Always include left_10s when targetSec >= 20 (placed slightly early so to_recovery + 5..1 fit cleanly after it)
        if (targetSec >= 20) {
          const left10 = selector.pickMeaning('retention', 'counts', 'left_10s', ctx, false);
          const left10At = targetSec >= 30 ? targetSec - 12 : targetSec - 10;
          if (left10 && left10At >= cursor) {
            events.push(
              makeVoiceEvent(nextId(`r${round}_ret_left10`), left10At, left10, true, {
                priority: 3,
              }),
            );
            scheduledWarningAts.push(left10At);
          }
        }

        for (const secLeft of warningMarks) {
          const at = targetSec - secLeft;
          // Only after halfway point and with generous spacing from already placed warnings
          if (at < halfMark || at < cursor) continue;
          if (scheduledWarningAts.some((prevAt) => Math.abs(prevAt - at) < 18)) continue;
          const entry = selector.pickMeaning('retention', 'counts', `left_${secLeft}s`, ctx, false);
          if (!entry) continue;
          const ev = makeVoiceEvent(nextId(`r${round}_ret_left${secLeft}`), at, entry, secLeft === 30, {
            priority: 3,
          });
          if (canPlaceVoice(events, ev.atSec, ev.durationSec, MIN_VOICE_GAP)) {
            events.push(ev);
            scheduledWarningAts.push(at);
          }
        }

        // to_recovery right between left_10s and num_05 — prefer concise variants (v01/v03) so it never gets dropped
        const maxToRecDur = targetSec >= 30 ? 2.5 : 3.8;
        const toRec = selector.pickMeaning(
          'retention',
          'transitions',
          'to_recovery',
          ctx,
          false,
          maxToRecDur,
        );
        if (toRec && targetSec >= 15) {
          const dur = getEffectiveDuration(toRec);
          const candidates = [
            // Prefer right before the 5..1 countdown ("Ten seconds left... Recovery breath in... 5, 4, 3, 2, 1")
            countdownStart - dur - 0.55,
            // Fallback before left_10s if needed
            targetSec - 10 - dur - 0.5,
          ];
          for (const candidateAt of candidates) {
            if (
              candidateAt >= cursor &&
              candidateAt + dur <= countdownStart &&
              canPlaceVoice(events, candidateAt, dur, MIN_VOICE_GAP)
            ) {
              events.push(
                makeVoiceEvent(nextId(`r${round}_ret_to_rec`), candidateAt, toRec, true, {
                  priority: 2,
                }),
              );
              break;
            }
          }
        }
      }

      // Free/manual mode: gentle, non-annoying periodic reminders every 42–55s
      // alternating manual ("breathe in whenever you are ready") and permission ("your comfort comes first")
      if (isManual && settings.cueFrequency !== 'off') {
        const horizon = 360;
        let nextReminderAt = Math.max(42, cursor + 28);
        let reminderIndex = 0;
        while (nextReminderAt < horizon) {
          const entry =
            reminderIndex % 2 === 0
              ? selector.pickMeaning('retention', 'retention', 'permission', ctx, false)
              : selector.pickMeaning('retention', 'retention', 'manual', ctx, false);
          if (entry) {
            const dur = getEffectiveDuration(entry);
            if (canPlaceVoice(events, nextReminderAt, dur, MIN_VOICE_GAP)) {
              events.push(
                makeVoiceEvent(nextId(`r${round}_ret_manual_rem`), nextReminderAt, entry, false, {
                  priority: 2,
                }),
              );
              reminderIndex++;
            }
          }
          nextReminderAt += voicePrng.range(42, 55);
        }
      }

      // Very sparse meditative cues during timer retention (manual mode already has gentle reminders)
      if (!isManual && settings.cueFrequency !== 'off') {
        const horizon = targetSec - 14;
        let t = Math.max(20, cursor + 14);
        let permissionPlaced = false;

        while (t < horizon) {
          const usePermission = !permissionPlaced && targetSec >= 45 && t >= 20;
          const entry = usePermission
            ? selector.pickRandomFromCategory('retention', 'retention', ctx, ['permission'])
            : selector.pickRandomFromCategory('retention', 'retention', ctx, [
                'relax',
                'warmth',
                'pulse',
                'scan',
                'presence',
                'permission',
                'encourage',
              ]);

          if (entry) {
            const dur = getEffectiveDuration(entry);
            // Never start within 5s of left_60s / left_30s / left_10s
            const nearLeftWarning =
              (targetSec >= 120 && t + dur > targetSec - 65 && t < targetSec - 56) ||
              (targetSec >= 60 && t + dur > targetSec - 35 && t < targetSec - 26) ||
              (targetSec >= 20 && t + dur > targetSec - 15 && t < targetSec - 6);

            if (!nearLeftWarning && t + dur < horizon && canPlaceVoice(events, t, dur, MIN_VOICE_GAP)) {
              events.push(
                makeVoiceEvent(nextId(`r${round}_ret_cue`), t, entry, false, {
                  priority: 1,
                }),
              );
              if (entry.meaning === 'permission') permissionPlaced = true;
            }
          }
          t += voicePrng.range(35, 50);
        }
      }

      events.sort((a, b) => a.atSec - b.atSec);
      phases.push({
        phase: 'retention',
        round,
        durationSec: isManual ? Number.POSITIVE_INFINITY : targetSec,
        isManualRetention: isManual,
        events,
      });
    }

    // 2d. Recovery Inhale (~3s)
    {
      const events: PhaseEvent[] = [];
      events.push({
        type: 'chime',
        id: nextId(`r${round}_chime_rec`),
        atSec: 0,
        kind: 'recovery_start',
      });
      events.push({
        type: 'breath',
        id: nextId(`r${round}_rec_in`),
        atSec: 0.1,
        durationSec: 2.9,
        direction: 'in',
        tempo: 'recovery',
      });
      const inhalePhrase = selector.pickMeaning('recovery', 'recovery', 'inhale', ctx, true);
      if (inhalePhrase) {
        events.push(makeVoiceEvent(nextId(`r${round}_rec_inhale_v`), 0.2, inhalePhrase, true, { priority: 2 }));
      }
      phases.push({
        phase: 'recoveryInhale',
        round,
        durationSec: 4.0,
        events,
      });
    }

    // 2e. Recovery Hold (settings.recoverySec, default 15s)
    {
      const holdDur = settings.recoverySec;
      const events: PhaseEvent[] = [];
      let cursor = 0.2;

      const holdPhrase = selector.pickMeaning('recovery', 'recovery', 'hold', ctx, true);
      if (holdPhrase) {
        const ev = makeVoiceEvent(nextId(`r${round}_rec_hold`), cursor, holdPhrase, true, { priority: 2 });
        events.push(ev);
        cursor += ev.durationSec + 0.5;
      }

      const holdLenMeaning =
        holdDur === 15
          ? 'hold_length'
          : holdDur === 10 || holdDur === 20 || holdDur === 30
            ? `hold_${holdDur}s`
            : null;
      if (holdLenMeaning) {
        const holdLen = selector.pickMeaning('recovery', 'recovery', holdLenMeaning, ctx, false);
        if (holdLen && cursor + getEffectiveDuration(holdLen) < holdDur - 3.6) {
          const ev = makeVoiceEvent(nextId(`r${round}_rec_hold_len`), cursor, holdLen, false, { priority: 1 });
          events.push(ev);
          cursor += ev.durationSec + 0.6;
        }
      }

      // Countdown num_03, num_02, num_01 in last seconds (spaced cleanly so none overlap)
      const recStep = 1.24;
      for (let num = 3; num >= 1; num--) {
        const at = Math.max(0, holdDur - num * recStep);
        const entry = selector.pickMeaning('recovery', 'counts', `num_${pad2(num)}`, ctx, false);
        if (entry) {
          const dur = Math.min(getEffectiveDuration(entry), recStep - 0.04);
          const ev = makeVoiceEvent(nextId(`r${round}_rec_num_${num}`), at, entry, true, {
            priority: 3,
            durationSec: dur,
          });
          if (canPlaceVoice(events, ev.atSec, ev.durationSec, 0.02)) {
            events.push(ev);
          }
        }
      }

      // Optional single soft cue if room exists before countdown
      if (settings.cueFrequency !== 'off' && cursor < holdDur - 6.5) {
        const opt = selector.pickRandomFromCategory('recovery', 'recovery', ctx, [
          'soften',
          'feel',
          'permission',
        ]);
        if (opt && cursor + getEffectiveDuration(opt) < holdDur - 3.6) {
          if (canPlaceVoice(events, cursor, getEffectiveDuration(opt), MIN_VOICE_GAP)) {
            events.push(makeVoiceEvent(nextId(`r${round}_rec_opt`), cursor, opt, false, { priority: 1 }));
          }
        }
      }

      events.sort((a, b) => a.atSec - b.atSec);
      phases.push({
        phase: 'recoveryHold',
        round,
        durationSec: holdDur,
        events,
      });
    }

    // 2f. Recovery Exhale (~3s)
    {
      const events: PhaseEvent[] = [];
      events.push({
        type: 'breath',
        id: nextId(`r${round}_rec_out`),
        atSec: 0,
        durationSec: 2.8,
        direction: 'out',
        tempo: 'recovery',
      });
      const exhalePhrase = selector.pickMeaning('recovery', 'recovery', 'exhale', ctx, true);
      if (exhalePhrase) {
        events.push(makeVoiceEvent(nextId(`r${round}_rec_exhale_v`), 0.15, exhalePhrase, true, { priority: 2 }));
      }
      phases.push({
        phase: 'recoveryExhale',
        round,
        durationSec: 4.2,
        events,
      });
    }

    // 2g. Round Bridge — unrushed 1.8s settle after exhale + calm 2.5–3.5s pause before next round
    {
      const events: PhaseEvent[] = [];
      const bridgeMeaning = isLast ? 'to_outro' : 'to_next';
      const bridge = selector.pickMeaning('recovery', 'transitions', bridgeMeaning, ctx, true);
      let cursor = 1.8;
      if (bridge) {
        const ev = makeVoiceEvent(nextId(`r${round}_bridge`), cursor, bridge, true, { priority: 2 });
        events.push(ev);
        cursor += ev.durationSec;
      }
      phases.push({
        phase: 'roundBridge',
        round,
        durationSec: Math.max(6.0, cursor + voicePrng.range(2.5, 3.5)),
        events,
      });
    }
  }

  // 3. OUTRO
  {
    const ctx = getConditionContext(settings, settings.rounds);
    const events: PhaseEvent[] = [];
    let cursor = 0.4;

    const add = (category: string, meaning: string, required: boolean) => {
      const e = selector.pickMeaning('outro', category, meaning, ctx, required);
      if (!e) return;
      const ev = makeVoiceEvent(nextId(`outro_${meaning}`), cursor, e, required, { priority: required ? 2 : 1 });
      events.push(ev);
      cursor += ev.durationSec + voicePrng.range(0.7, 1.3);
    };

    add('outro', 'natural', true);
    const restOrThanks = selector.pickRandomFromCategory('outro', 'outro', ctx, ['rest', 'thanks']);
    if (restOrThanks) {
      const ev = makeVoiceEvent(nextId('outro_opt1'), cursor, restOrThanks, false, { priority: 1 });
      events.push(ev);
      cursor += ev.durationSec + 1.0;
    }
    add('outro', 'move', true);
    const eyesOrSlowly = selector.pickRandomFromCategory('outro', 'outro', ctx, ['eyes', 'slowly']);
    if (eyesOrSlowly) {
      const ev = makeVoiceEvent(nextId('outro_opt2'), cursor, eyesOrSlowly, false, { priority: 1 });
      events.push(ev);
      cursor += ev.durationSec + 0.9;
    }
    add('outro', 'goodbye', true);

    events.push({
      type: 'chime',
      id: nextId('chime_end'),
      atSec: cursor,
      kind: 'session_end',
    });

    phases.push({
      phase: 'outro',
      round: settings.rounds,
      durationSec: cursor + 8.0, // smooth 8s fade-out of ambient
      events,
    });
  }

  const totalEstimatedSec = phases.reduce(
    (sum, p) => sum + (Number.isFinite(p.durationSec) ? p.durationSec : 60),
    0,
  );

  return {
    seed,
    settings,
    phases,
    totalEstimatedSec,
  };
}
