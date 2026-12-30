import { useEffect, useMemo, useRef, useState } from 'react';
import type { EngineSnapshot } from '../audio/audioEngine';
import type { PhasePlan, SessionTimeline, VoiceCueEvent } from '../core/types';

interface DebugOverlayProps {
  timeline: SessionTimeline | null;
  snapshot: EngineSnapshot;
  isActive: boolean;
  onSeek: (phaseIndex: number, offsetSec: number) => void;
  onClose: () => void;
}

const PHASE_SHORT: Record<string, string> = {
  intro: 'Подготовка',
  roundAnnounce: 'Анонс раунда',
  breathing: 'Дыхание',
  retention: 'Задержка',
  recoveryInhale: 'Восст. вдох',
  recoveryHold: 'Удержание',
  recoveryExhale: 'Восст. выдох',
  roundBridge: 'Пауза',
  outro: 'Завершение',
};

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec)) return '∞';
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

function fmtTimeShort(sec: number): string {
  if (!Number.isFinite(sec)) return '∞';
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function DebugOverlay({
  timeline,
  snapshot,
  isActive,
  onSeek,
  onClose,
}: DebugOverlayProps) {
  const [expandedIdx, setExpandedIdx] = useState<number>(0);
  const activeRowRef = useRef<HTMLButtonElement | null>(null);

  const phaseStarts = useMemo(() => {
    if (!timeline) return [];
    const arr: number[] = [];
    let acc = 0;
    for (const p of timeline.phases) {
      arr.push(acc);
      acc += Number.isFinite(p.durationSec) ? p.durationSec : 60;
    }
    return arr;
  }, [timeline]);

  const activePhaseIdx = isActive && snapshot.phaseIndex >= 0 ? snapshot.phaseIndex : -1;

  // Automatically expand whichever phase becomes active during playback or seek
  useEffect(() => {
    if (activePhaseIdx >= 0) {
      setExpandedIdx(activePhaseIdx);
    }
  }, [activePhaseIdx]);

  // Smoothly keep the currently speaking voice row visible inside the expanded phase
  const activePlan: PhasePlan | undefined =
    activePhaseIdx >= 0 ? timeline?.phases[activePhaseIdx] : timeline?.phases[0];
  const elapsed = activePhaseIdx >= 0 ? snapshot.elapsedInPhaseSec : 0;

  const voicesInActive = (activePlan?.events ?? []).filter(
    (e): e is VoiceCueEvent => e.type === 'voice',
  );
  const currentVoice = voicesInActive.find(
    (v) => elapsed >= v.atSec && elapsed <= v.atSec + v.durationSec + 0.1,
  );
  const nextVoice = voicesInActive.find((v) => v.atSec > elapsed + 0.05);
  const nextPhase =
    timeline && activePhaseIdx >= 0 && activePhaseIdx + 1 < timeline.phases.length
      ? timeline.phases[activePhaseIdx + 1]
      : null;

  useEffect(() => {
    if (activeRowRef.current) {
      activeRowRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [currentVoice?.id, expandedIdx]);

  if (!timeline) return null;

  return (
    <>
      {/* Top horizontal debug bar */}
      <div className="debug-topbar" role="region" aria-label="Debug таймлайн">
        <div className="debug-topbar-row">
          <div className="debug-stat">
            <span className="debug-label">Фаза</span>
            <span className="debug-val debug-accent">
              {activePlan
                ? `${PHASE_SHORT[activePlan.phase] ?? activePlan.phase}${activePlan.round > 0 ? ` · Р${activePlan.round}` : ''}`
                : '—'}
            </span>
          </div>

          <div className="debug-stat">
            <span className="debug-label">Время фазы</span>
            <span className="debug-val tabular">
              {fmtTime(elapsed)} / {activePlan ? fmtTime(activePlan.durationSec) : '00:00.0'}
            </span>
          </div>

          <div className="debug-stat">
            <span className="debug-label">Сессия</span>
            <span className="debug-val tabular">
              {fmtTimeShort(snapshot.sessionElapsedSec)} / {fmtTimeShort(timeline.totalEstimatedSec)}
            </span>
          </div>

          <div className="debug-stat">
            <span className="debug-label">Seed</span>
            <span className="debug-val tabular">{timeline.seed}</span>
          </div>

          <button
            type="button"
            className="debug-close-btn"
            onClick={onClose}
            title="Скрыть Debug (D)"
          >
            Закрыть
          </button>
        </div>

        <div className="debug-topbar-events">
          <div className="debug-event-pill current">
            <span className="debug-pill-tag">СЕЙЧАС</span>
            {currentVoice ? (
              <span>
                <b>{currentVoice.entry.id}</b> — «{currentVoice.entry.text}»{' '}
                <span className="debug-muted">({currentVoice.entry.rmsDb.toFixed(1)} dB)</span>
              </span>
            ) : (
              <span className="debug-muted">тишина / эмбиент</span>
            )}
          </div>

          <div className="debug-event-pill next">
            <span className="debug-pill-tag">ДАЛЕЕ</span>
            {nextVoice ? (
              <span>
                <b className="tabular">+{Math.max(0, nextVoice.atSec - elapsed).toFixed(1)}с</b>{' '}
                <b>{nextVoice.entry.id}</b> — «{nextVoice.entry.text}»
              </span>
            ) : nextPhase ? (
              <span className="debug-muted">
                → {PHASE_SHORT[nextPhase.phase] ?? nextPhase.phase}
                {nextPhase.round > 0 ? ` (Р${nextPhase.round})` : ''} через{' '}
                {activePlan && Number.isFinite(activePlan.durationSec)
                  ? `${Math.max(0, activePlan.durationSec - elapsed).toFixed(1)}с`
                  : 'вручную'}
              </span>
            ) : (
              <span className="debug-muted">конец сессии</span>
            )}
          </div>
        </div>
      </div>

      {/* Left vertical accordion timeline panel */}
      <aside className="debug-leftpanel" aria-label="Структура сессии">
        <div className="debug-left-head">
          <span>Таймлайн ({timeline.phases.length} фаз)</span>
          <span className="debug-muted">клик → переход</span>
        </div>

        <div className="debug-phase-list">
          {timeline.phases.map((phase, idx) => {
            const isPhaseActive = idx === activePhaseIdx;
            const isExpanded = idx === expandedIdx;
            const voices = phase.events
              .filter((e): e is VoiceCueEvent => e.type === 'voice')
              .sort((a, b) => a.atSec - b.atSec);
            const pStart = phaseStarts[idx] ?? 0;

            return (
              <div
                key={`${phase.phase}_${phase.round}_${idx}`}
                className={`debug-phase-card ${isPhaseActive ? 'active' : ''} ${isExpanded ? 'expanded' : ''}`}
              >
                <div className="debug-phase-head-row">
                  <button
                    type="button"
                    className="debug-chevron-btn"
                    onClick={() => setExpandedIdx(isExpanded ? -1 : idx)}
                    aria-label={isExpanded ? 'Свернуть фазу' : 'Развернуть фазу'}
                    title={isExpanded ? 'Свернуть' : 'Развернуть список'}
                  >
                    {isExpanded ? '▾' : '▸'}
                  </button>
                  <button
                    type="button"
                    className="debug-phase-head"
                    onClick={() => {
                      setExpandedIdx(idx);
                      onSeek(idx, 0);
                    }}
                    title="Перейти к началу фазы и развернуть"
                  >
                    <span className="debug-phase-title">
                      {PHASE_SHORT[phase.phase] ?? phase.phase}
                      {phase.round > 0 ? ` · Р${phase.round}` : ''}
                    </span>
                    <span className="debug-phase-time tabular">
                      {fmtTimeShort(pStart)} ({fmtTimeShort(phase.durationSec)}) · {voices.length}
                    </span>
                  </button>
                </div>

                {isExpanded && (
                  <div className="debug-voice-list">
                    {voices.length === 0 ? (
                      <div className="debug-gap-row">
                        только пауза / эмбиент ({fmtTimeShort(phase.durationSec)})
                      </div>
                    ) : (
                      voices.map((v, vi) => {
                        const prevEnd = vi === 0 ? 0 : voices[vi - 1].atSec + voices[vi - 1].durationSec;
                        const gapBefore = v.atSec - prevEnd;
                        const isVActive =
                          isPhaseActive &&
                          elapsed >= v.atSec - 0.05 &&
                          elapsed <= v.atSec + v.durationSec + 0.1;
                        const isVPast = isPhaseActive && elapsed > v.atSec + v.durationSec + 0.1;
                        const isSilent =
                          v.entry.flags?.includes('silent') || v.entry.rmsDb < -45;
                        const endGap =
                          vi === voices.length - 1 && Number.isFinite(phase.durationSec)
                            ? phase.durationSec - (v.atSec + v.durationSec)
                            : 0;

                        return (
                          <div key={v.id}>
                            {gapBefore >= 0.35 && (
                              <div className="debug-gap-row tabular">
                                ··· пауза {gapBefore.toFixed(1)}с ···
                              </div>
                            )}
                            <button
                              ref={isVActive ? activeRowRef : undefined}
                              type="button"
                              className={`debug-voice-row ${isVActive ? 'active' : ''} ${isVPast ? 'past' : ''} ${isSilent ? 'warn' : ''}`}
                              onClick={() => onSeek(idx, Math.max(0, v.atSec - 0.08))}
                              title={`${v.entry.path}\nRMS: ${v.entry.rmsDb.toFixed(1)} dB | Peak: ${v.entry.peakDb.toFixed(1)} dB`}
                            >
                              <span className="debug-v-time tabular">{fmtTime(v.atSec)}</span>
                              <span className="debug-v-body">
                                <span className="debug-v-text">{v.entry.text}</span>
                                <span className="debug-v-meta">
                                  {v.entry.id} · {v.durationSec.toFixed(2)}с · {v.entry.rmsDb.toFixed(0)}dB
                                  {isSilent ? ' ⚠ТИХИЙ' : ''}
                                </span>
                              </span>
                            </button>
                            {endGap >= 0.45 && (
                              <div className="debug-gap-row tabular">
                                ··· пауза до конца фазы {endGap.toFixed(1)}с ···
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>
    </>
  );
}
