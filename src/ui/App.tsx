import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { BreathAudioEngine, type EngineSnapshot } from '../audio/audioEngine';
import { resolveManifestUrl } from '../audio/audioLoader';
import { generateSeed } from '../core/prng';
import {
  canSkipFromIntro,
  createInitialSessionState,
  sessionReducer,
} from '../core/sessionMachine';
import { buildSessionTimeline } from '../core/timelineBuilder';
import {
  PRESETS,
  type ActivePhase,
  type BusMixerState,
  type Manifest,
  type SessionSettings,
} from '../core/types';
import { AuditView } from './AuditView';
import { CompletedView } from './CompletedView';
import { DebugOverlay } from './DebugOverlay';
import { DisclaimerModal } from './DisclaimerModal';
import { EmberCanvas } from './EmberCanvas';
import { PresetConfigPanel } from './PresetConfigPanel';
import { SafetyModal } from './SafetyModal';
import { SettingsDrawer } from './SettingsDrawer';
import {
  isDisclaimerAccepted,
  loadAuditBad,
  loadMixer,
  loadSettings,
  saveDisclaimerAccepted,
  saveMixer,
  saveSettings,
} from './storage';
import { useWakeLock } from './useWakeLock';

const PHASE_NAMES: Record<string, string> = {
  idle: 'Готовы',
  intro: 'Подготовка',
  roundAnnounce: 'Новый раунд',
  breathing: 'Дыхание',
  retention: 'Задержка',
  recoveryInhale: 'Глубокий вдох',
  recoveryHold: 'Удержание',
  recoveryExhale: 'Выдох',
  roundBridge: 'Пауза',
  outro: 'Завершение',
  paused: 'Пауза',
  stopped: 'Остановлено',
  done: 'Завершено',
};

const PHASE_ACCENT: Record<string, string> = {
  idle: '#e2844e',
  intro: '#e2844e',
  roundAnnounce: '#f2894e',
  breathing: '#f2894e',
  retention: '#4f8fa8',
  recoveryInhale: '#f4c66b',
  recoveryHold: '#f4c66b',
  recoveryExhale: '#8db59b',
  roundBridge: '#e2844e',
  outro: '#8db59b',
  paused: '#4f8fa8',
  stopped: '#4f8fa8',
  done: '#8db59b',
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}:${String(rem).padStart(2, '0')}` : String(rem);
}

function estimateTotalMinutes(settings: SessionSettings): number {
  const cycleSec = settings.tempo === 'fast' ? 3 : settings.tempo === 'slow' ? 6 : 4;
  const breathTotal = settings.rounds * settings.cycles * cycleSec;
  let retTotal = 0;
  for (let r = 1; r <= settings.rounds; r++) {
    if (settings.retentionMode === 'manual') retTotal += 45;
    else if (settings.retentionMode === 'timer') retTotal += settings.retentionSharedSec;
    else {
      const idx = Math.min(r - 1, Math.max(0, settings.retentionLadderSec.length - 1));
      retTotal += settings.retentionLadderSec[idx] ?? 45;
    }
  }
  const recTotal = settings.rounds * (settings.recoverySec + 12);
  const introOutro = 45;
  return Math.max(1, Math.round((breathTotal + retTotal + recTotal + introOutro) / 60));
}

export function App() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<SessionSettings>(() => loadSettings());
  const [mixer, setMixer] = useState<BusMixerState>(() => loadMixer());
  const [state, dispatch] = useReducer(sessionReducer, undefined, createInitialSessionState);

  const [view, setView] = useState<'main' | 'audit'>(() =>
    typeof window !== 'undefined' && window.location.hash === '#audit' ? 'audit' : 'main',
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [disclaimerGateOpen, setDisclaimerGateOpen] = useState(false);
  const [stopConfirmOpen, setStopConfirmOpen] = useState(false);
  const [presetPanelOpen, setPresetPanelOpen] = useState(false);
  const [selectedPresetLabel, setSelectedPresetLabel] = useState<string>('');
  const [debugMode, setDebugMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('bf_debug') === '1';
    } catch {
      return false;
    }
  });
  const [activeTimeline, setActiveTimeline] = useState<ReturnType<typeof buildSessionTimeline> | null>(null);
  const [activeSeed, setActiveSeed] = useState('');
  const [hudDimmed, setHudDimmed] = useState(false);
  const [displaySnap, setDisplaySnap] = useState<EngineSnapshot>({
    phase: 'idle',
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
  });

  const engineRef = useRef<BreathAudioEngine | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const isSessionActive =
    state.phase !== 'idle' &&
    state.phase !== 'paused' &&
    state.phase !== 'stopped' &&
    state.phase !== 'done';

  const { supported: wakeLockSupported } = useWakeLock(isSessionActive);

  // Helper to lazily create/restore audio engine safely (React StrictMode compatible)
  const getOrCreateEngine = useCallback(() => {
    if (!engineRef.current) {
      engineRef.current = new BreathAudioEngine(mixer, {
        onPhaseChange: (phase: ActivePhase, phaseIndex: number, round: number, totalCycles: number) => {
          dispatch({ type: 'ENTER_PHASE', phase, phaseIndex, round, totalCycles });
        },
        onSafetyCompleted: () => {
          dispatch({ type: 'SAFETY_COMPLETED' });
        },
        onSubtitle: (text: string | null) => {
          dispatch({ type: 'SET_SUBTITLE', text });
        },
        onSessionComplete: () => {
          dispatch({ type: 'COMPLETE' });
        },
        onInterrupted: () => {
          dispatch({ type: 'PAUSE' });
        },
      });
    }
    return engineRef.current;
  }, [mixer]);

  // Sync URL hash (#audit and #s-<seed>)
  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash;
      if (h === '#audit') {
        setView('audit');
      } else {
        setView('main');
        const m = /^#s-([a-zA-Z0-9_-]+)$/.exec(h);
        if (m) {
          setSettings((prev) => ({ ...prev, seed: m[1] }));
        }
      }
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Load manifest.json (or manifest_ru.json when voiceLang === 'ru')
  const voiceLang = settings.voiceLang ?? 'en';
  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    fetch(resolveManifestUrl(voiceLang))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Manifest>;
      })
      .then((data) => {
        if (!cancelled) setManifest(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            `Не удалось загрузить ${voiceLang === 'ru' ? 'manifest_ru.json' : 'manifest.json'}: ${String(err)}`,
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [voiceLang]);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Persist settings & mixer
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveMixer(mixer);
    engineRef.current?.setMixer(mixer);
  }, [mixer]);

  // Apply CSS phase accent
  useEffect(() => {
    const accent = PHASE_ACCENT[state.phase] ?? PHASE_ACCENT.idle;
    document.documentElement.style.setProperty('--phase-accent', accent);
  }, [state.phase]);

  // Poll engine snapshot via requestAnimationFrame ONLY while a session is actively running
  useEffect(() => {
    if (!isSessionActive) {
      const snap = engineRef.current?.getSnapshot();
      if (snap) setDisplaySnap(snap);
      setHudDimmed(false);
      return;
    }
    let raf = 0;
    const loop = () => {
      const snap = engineRef.current?.getSnapshot();
      if (snap) {
        setDisplaySnap(snap);
      }
      if (Date.now() - lastActivityRef.current > 4500) {
        setHudDimmed(true);
      } else {
        setHudDimmed(false);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isSessionActive]);

  const startSessionWithSettings = useCallback(
    async (s: SessionSettings) => {
      if (!manifest) return;
      const engine = getOrCreateEngine();
      if (!isDisclaimerAccepted(manifest.disclaimer.version)) {
        setDisclaimerGateOpen(true);
        return;
      }
      const chosenSeed = s.seed.trim() || generateSeed();
      setActiveSeed(chosenSeed);
      const effective: SessionSettings = { ...s, seed: chosenSeed };
      const disabledPaths = loadAuditBad();
      const timeline = buildSessionTimeline(manifest, effective, disabledPaths);
      setActiveTimeline(timeline);

      lastActivityRef.current = Date.now();
      dispatch({ type: 'START', totalRounds: effective.rounds, totalCycles: effective.cycles });
      await engine.startSession(manifest, timeline);
    },
    [manifest, getOrCreateEngine],
  );

  // Preview timeline on home screen when debugMode is ON
  const debugTimeline = useMemo(() => {
    if (!debugMode || !manifest) return null;
    if (isSessionActive && activeTimeline) return activeTimeline;
    const seed = settings.seed.trim() || 'debug-preview';
    return buildSessionTimeline(manifest, { ...settings, seed }, loadAuditBad());
  }, [debugMode, manifest, isSessionActive, activeTimeline, settings]);

  const handleToggleDebug = useCallback(() => {
    setDebugMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('bf_debug', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleDebugSeek = useCallback(
    async (phaseIndex: number, offsetSec: number) => {
      if (!manifest || !debugTimeline) return;
      const engine = getOrCreateEngine();
      if (!isDisclaimerAccepted(manifest.disclaimer.version)) {
        setDisclaimerGateOpen(true);
        return;
      }
      if (!isSessionActive) {
        setActiveTimeline(debugTimeline);
        setActiveSeed(debugTimeline.seed);
        dispatch({
          type: 'START',
          totalRounds: debugTimeline.settings.rounds,
          totalCycles: debugTimeline.settings.cycles,
        });
        await engine.startSession(manifest, debugTimeline);
      }
      engine.seekTo(phaseIndex, offsetSec);
      lastActivityRef.current = Date.now();
    },
    [manifest, debugTimeline, isSessionActive, getOrCreateEngine],
  );

  const handleAcceptDisclaimer = () => {
    if (!manifest) return;
    saveDisclaimerAccepted(manifest.disclaimer.version);
    setDisclaimerGateOpen(false);
    void startSessionWithSettings(settings);
  };

  const handlePauseToggle = useCallback(() => {
    lastActivityRef.current = Date.now();
    if (state.phase === 'paused') {
      dispatch({ type: 'RESUME' });
      void engineRef.current?.resume();
    } else if (isSessionActive) {
      dispatch({ type: 'PAUSE' });
      engineRef.current?.pause();
    }
  }, [state.phase, isSessionActive]);

  const handleInhaleNow = useCallback(() => {
    lastActivityRef.current = Date.now();
    engineRef.current?.inhaleNow();
  }, []);

  const handleExhaleNow = useCallback(() => {
    lastActivityRef.current = Date.now();
    engineRef.current?.exhaleNow();
  }, []);

  const handleStopConfirmed = useCallback(() => {
    setStopConfirmOpen(false);
    engineRef.current?.stopAll(0.15);
    dispatch({ type: 'STOP' });
  }, []);

  const handleGoHome = useCallback(() => {
    engineRef.current?.stopAll(0.08);
    dispatch({ type: 'RESET' });
    window.location.hash = '';
    setView('main');
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      lastActivityRef.current = Date.now();

      if (e.code === 'KeyM') {
        setMixer((prev) => ({ ...prev, muted: !prev.muted }));
        return;
      }
      if (e.code === 'KeyF') {
        handleToggleFullscreen();
        return;
      }
      if (e.code === 'KeyD') {
        handleToggleDebug();
        return;
      }
      if (view !== 'main') return;

      if (e.code === 'Space' && (isSessionActive || state.phase === 'paused')) {
        e.preventDefault();
        handlePauseToggle();
      } else if (e.code === 'Enter') {
        if (state.phase === 'retention') {
          e.preventDefault();
          handleInhaleNow();
        } else if (state.phase === 'recoveryHold') {
          e.preventDefault();
          handleExhaleNow();
        }
      } else if (e.code === 'ArrowRight' && isSessionActive) {
        if (canSkipFromIntro(state)) engineRef.current?.skipToNextPhase();
      } else if (e.code === 'ArrowLeft' && isSessionActive) {
        engineRef.current?.skipToPreviousPhase();
      } else if (e.code === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        else if (safetyModalOpen) setSafetyModalOpen(false);
        else if (stopConfirmOpen) setStopConfirmOpen(false);
        else if (isSessionActive || state.phase === 'paused') setStopConfirmOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    view,
    isSessionActive,
    state,
    settingsOpen,
    safetyModalOpen,
    stopConfirmOpen,
    handlePauseToggle,
    handleInhaleNow,
    handleExhaleNow,
    handleToggleFullscreen,
    handleToggleDebug,
  ]);

  const activePresetId = useMemo(() => {
    const match = PRESETS.find((p) => {
      if (p.settings.retentionMode === 'none') {
        return settings.retentionMode === 'none';
      }
      return (
        p.settings.rounds === settings.rounds &&
        p.settings.cycles === settings.cycles &&
        p.settings.tempo === settings.tempo &&
        p.settings.retentionMode === settings.retentionMode
      );
    });
    return match?.id ?? null;
  }, [settings]);

  const getSnapshot = useCallback(
    () => engineRef.current?.getSnapshot() ?? displaySnap,
    [displaySnap],
  );

  // Compute main central number
  let bigNumber = '';
  let metricUnit = '';
  if (state.phase === 'breathing') {
    if (settings.retentionMode === 'none') {
      const rem = Math.max(0, displaySnap.phaseDurationSec - displaySnap.elapsedInPhaseSec);
      bigNumber = formatClock(Math.ceil(rem));
      metricUnit = displaySnap.breathDirection === 'in' ? 'вдох' : 'выдох';
    } else {
      bigNumber = `${Math.max(1, displaySnap.currentCycle)}/${settings.cycles}`;
      metricUnit = displaySnap.breathDirection === 'in' ? 'вдох' : 'выдох';
    }
  } else if (state.phase === 'retention') {
    if (displaySnap.isManualRetention || !Number.isFinite(displaySnap.phaseDurationSec)) {
      bigNumber = formatClock(displaySnap.elapsedInPhaseSec);
      metricUnit = 'секундомер';
    } else {
      const rem = Math.max(0, displaySnap.phaseDurationSec - displaySnap.elapsedInPhaseSec);
      bigNumber = formatClock(Math.ceil(rem));
      metricUnit = 'осталось';
    }
  } else if (state.phase === 'recoveryHold') {
    const rem = Math.max(0, displaySnap.phaseDurationSec - displaySnap.elapsedInPhaseSec);
    bigNumber = formatClock(Math.ceil(rem));
    metricUnit = 'удержание';
  }

  return (
    <div
      className="app-shell"
      onPointerMove={() => {
        lastActivityRef.current = Date.now();
      }}
    >
      <header className={`top-bar ${isSessionActive && hudDimmed ? 'dimmed' : ''}`}>
        <div className="brand">
          <h1 className="brand-name">BreathForge</h1>
          <span className="brand-sub">Кузница дыхания</span>
        </div>

        <div className="icon-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={() =>
              setSettings((prev) => ({
                ...prev,
                voiceLang: (prev.voiceLang ?? 'en') === 'ru' ? 'en' : 'ru',
              }))
            }
            aria-label="Переключить язык озвучки"
            title="Язык озвучки (EN / RU)"
            style={{ width: 'auto', padding: '0 10px', fontSize: '0.78rem', fontWeight: 600 }}
          >
            {(settings.voiceLang ?? 'en').toUpperCase()}
          </button>
          <button
            type="button"
            className={`icon-btn ${debugMode ? 'debug-active' : ''}`}
            onClick={handleToggleDebug}
            aria-label="Режим отладки"
            title="Debug таймлайн (D)"
            style={{ width: 'auto', padding: '0 10px', fontSize: '0.78rem', fontWeight: 600 }}
          >
            DBG
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setMixer((prev) => ({ ...prev, muted: !prev.muted }))}
            aria-label={mixer.muted ? 'Включить звук' : 'Выключить звук'}
            title="Звук (M)"
          >
            {mixer.muted ? '🔇' : '🔊'}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSafetyModalOpen(true)}
            aria-label="Безопасность"
          >
            ?
          </button>
          <button
            type="button"
            className="icon-btn settings-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label="Настройки"
            title="Настройки"
          >
            <span className="settings-btn-label">Настройки</span>
            <span className="settings-btn-icon" aria-hidden="true">⚙</span>
          </button>
        </div>
      </header>

      {loadError && (
        <div className="stage">
          <p style={{ color: '#ffb8ae' }}>{loadError}</p>
        </div>
      )}

      {!loadError && view === 'audit' && (
        <AuditView
          manifest={manifest}
          engine={getOrCreateEngine()}
          onBack={() => {
            window.location.hash = '';
            setView('main');
          }}
        />
      )}

      {!loadError && view === 'main' && state.phase === 'idle' && (
        <main className="stage">
          <EmberCanvas getSnapshot={getSnapshot} isActive={false} />

          <div className="preset-row" role="group" aria-label="Пресеты практики">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`preset-chip ${activePresetId === p.id ? 'active' : ''}`}
                onClick={() => {
                  if (activePresetId === p.id && presetPanelOpen) {
                    setPresetPanelOpen(false);
                  } else {
                    setSettings((prev) => ({ ...prev, ...p.settings }));
                    setSelectedPresetLabel(p.name);
                    setPresetPanelOpen(true);
                  }
                }}
                title={p.description}
                aria-expanded={presetPanelOpen && (activePresetId === p.id || selectedPresetLabel === p.name)}
              >
                {p.name}
              </button>
            ))}
          </div>

          {presetPanelOpen && (
            <PresetConfigPanel
              presetName={
                PRESETS.find((p) => p.id === activePresetId)?.name ??
                (selectedPresetLabel ? `${selectedPresetLabel} · изменён` : 'Свой режим')
              }
              settings={settings}
              onChange={setSettings}
              onClose={() => setPresetPanelOpen(false)}
            />
          )}

          <p className="duration-hint">
            {settings.retentionMode === 'none'
              ? `Без задержек · ${
                  settings.tempo === 'fast'
                    ? 'быстрый (3 с)'
                    : settings.tempo === 'slow'
                      ? 'медленный (6 с)'
                      : 'средний (4 с)'
                } · ${settings.continuousMinutes ?? 15} мин`
              : `${settings.rounds} раунд(а) · ${settings.cycles} циклов · примерно ${estimateTotalMinutes(settings)} мин`}
          </p>

          <button
            type="button"
            className="btn-primary"
            disabled={!manifest}
            onClick={() => void startSessionWithSettings(settings)}
          >
            {manifest ? 'Начать' : 'Загрузка…'}
          </button>

          {!wakeLockSupported && (
            <p className="hotkey-hint">
              Совет: отключите автоблокировку экрана на телефоне на время практики.
            </p>
          )}
        </main>
      )}

      {!loadError && view === 'main' && state.phase === 'done' && (
        <CompletedView
          rounds={settings.rounds}
          elapsedSec={displaySnap.sessionElapsedSec}
          seed={activeSeed}
          isContinuous={settings.retentionMode === 'none'}
          onRepeat={() => void startSessionWithSettings({ ...settings, seed: activeSeed })}
          onHome={handleGoHome}
        />
      )}

      {!loadError && view === 'main' && state.phase === 'stopped' && (
        <main className="stage">
          <h2 className="phase-label">Сессия остановлена</h2>
          <p className="pause-notice">Дышите свободно.</p>
          <div className="thumb-row" style={{ marginTop: 12 }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void startSessionWithSettings(settings)}
            >
              Начать заново
            </button>
            <button type="button" className="btn-secondary" onClick={handleGoHome}>
              На главную
            </button>
          </div>
        </main>
      )}

      {!loadError && view === 'main' && (isSessionActive || state.phase === 'paused') && (
        <>
          <main className="stage">
            <div className="session-center-row">
              <EmberCanvas getSnapshot={getSnapshot} isActive />
              <div className="ember-center-overlay">
                <p className="phase-label" aria-live="polite">
                  {PHASE_NAMES[state.phase] ?? ''}
                </p>
                {state.round > 0 && (
                  <span className="round-label tabular">
                    Раунд {state.round} из {settings.rounds}
                  </span>
                )}
                {bigNumber && <span className="big-metric tabular">{bigNumber}</span>}
                {metricUnit && <span className="metric-unit">{metricUnit}</span>}
              </div>
            </div>

            {state.phase === 'paused' ? (
              <p className="pause-notice">Дышите свободно</p>
            ) : (
              settings.subtitlesEnabled && (
                <div
                  className={`subtitle-box ${state.phase === 'intro' && !state.safetyCompleted ? 'safety' : ''}`}
                  aria-live="off"
                >
                  {state.subtitle ?? ''}
                </div>
              )
            )}
          </main>

          <footer className="session-controls">
            <div
              className={`session-info-corner ${hudDimmed ? 'dimmed' : ''}`}
              aria-hidden="true"
            >
              <div className="session-info-title">
                {PRESETS.find((p) => p.id === activePresetId)?.name ?? 'Свой режим'}
              </div>
              <div>
                {settings.retentionMode === 'none'
                  ? `Без задержек · ${
                      settings.tempo === 'fast'
                        ? 'быстрый (3 с)'
                        : settings.tempo === 'slow'
                          ? 'медленный (6 с)'
                          : 'средний (4 с)'
                    } · ${settings.continuousMinutes ?? 15} мин`
                  : `${settings.rounds} раунд(а) · ${settings.cycles} циклов · ${
                      settings.tempo === 'fast'
                        ? 'быстрый (3 с)'
                        : settings.tempo === 'slow'
                          ? 'медленный (6 с)'
                          : 'средний (4 с)'
                    }`}
              </div>
              {settings.retentionMode !== 'none' && (
                <>
                  <div>
                    Задержка:{' '}
                    {settings.retentionMode === 'manual'
                      ? 'вручную'
                      : settings.retentionMode === 'timer'
                        ? `по ${settings.retentionSharedSec} с`
                        : settings.retentionLadderSec.slice(0, settings.rounds).join(' → ') + ' с'}
                  </div>
                  <div>
                    Удержание: {settings.recoverySec} с · ≈ {estimateTotalMinutes(settings)} мин
                  </div>
                </>
              )}
            </div>

            {state.phase === 'retention' && (
              <button
                type="button"
                className="btn-inhale-now"
                onClick={handleInhaleNow}
              >
                Вдохнуть
              </button>
            )}

            {state.phase === 'recoveryHold' && (
              <button
                type="button"
                className="btn-exhale-now"
                onClick={handleExhaleNow}
              >
                Выдохнуть
              </button>
            )}

            {state.phase === 'intro' && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => engineRef.current?.skipToNextPhase(true)}
              >
                Пропустить вступление
              </button>
            )}

            <div className="thumb-row">
              <button
                type="button"
                className="ctrl-btn"
                onClick={() => engineRef.current?.skipToPreviousPhase()}
                aria-label="Предыдущая фаза"
                title="Назад (←)"
              >
                ←
              </button>
              <button
                type="button"
                className="ctrl-btn"
                onClick={handlePauseToggle}
                aria-label={state.phase === 'paused' ? 'Продолжить' : 'Пауза'}
                title="Пауза (Space)"
              >
                {state.phase === 'paused' ? 'Продолжить' : 'Пауза'}
              </button>
              <button
                type="button"
                className="ctrl-btn"
                disabled={state.phase !== 'intro' && !canSkipFromIntro(state)}
                onClick={() => engineRef.current?.skipToNextPhase(state.phase === 'intro')}
                aria-label="Следующая фаза"
                title="Вперёд (→)"
              >
                →
              </button>
              <button
                type="button"
                className="ctrl-btn danger"
                onClick={() => setStopConfirmOpen(true)}
                aria-label="Остановить сессию"
                title="Стоп (Esc)"
              >
                Стоп
              </button>
            </div>

            <div className="hotkey-hint">
              Space — пауза · Enter — вдохнуть/выдохнуть · ←/→ — фазы · M — звук
            </div>
          </footer>
        </>
      )}

      {disclaimerGateOpen && manifest && (
        <DisclaimerModal
          disclaimer={manifest.disclaimer}
          onAccept={handleAcceptDisclaimer}
        />
      )}

      {safetyModalOpen && manifest && (
        <SafetyModal
          disclaimer={manifest.disclaimer}
          onClose={() => setSafetyModalOpen(false)}
        />
      )}

      {stopConfirmOpen && (
        <div className="backdrop" role="dialog" aria-modal="true" aria-label="Подтверждение остановки">
          <div className="modal">
            <h2>Остановить сессию?</h2>
            <p>Дышите свободно.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setStopConfirmOpen(false)}
              >
                Отмена
              </button>
              <button type="button" className="btn-primary" style={{ minWidth: 'auto', minHeight: 48 }} onClick={handleStopConfirmed}>
                Остановить
              </button>
            </div>
          </div>
        </div>
      )}

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChangeSettings={setSettings}
        mixer={mixer}
        onChangeMixer={setMixer}
        manifest={manifest}
        onOpenSafety={() => {
          setSettingsOpen(false);
          setSafetyModalOpen(true);
        }}
        onOpenAudit={() => {
          setSettingsOpen(false);
          window.location.hash = '#audit';
          setView('audit');
        }}
      />

      {debugMode && view === 'main' && debugTimeline && (
        <DebugOverlay
          timeline={debugTimeline}
          snapshot={displaySnap}
          isActive={isSessionActive || state.phase === 'paused'}
          onSeek={(phaseIdx, offset) => void handleDebugSeek(phaseIdx, offset)}
          onClose={handleToggleDebug}
        />
      )}
    </div>
  );
}
