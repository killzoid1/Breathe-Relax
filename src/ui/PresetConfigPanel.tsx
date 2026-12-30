import { useState } from 'react';
import type { RetentionMode, SessionSettings, Tempo } from '../core/types';

interface PresetConfigPanelProps {
  presetName: string;
  settings: SessionSettings;
  onChange: (next: SessionSettings) => void;
  onClose: () => void;
}

const TEMPO_OPTIONS: Array<{ value: Tempo; label: string }> = [
  { value: 'slow', label: 'Медленно · 6с' },
  { value: 'medium', label: 'Средне · 4с' },
  { value: 'fast', label: 'Быстро · 3с' },
];

const RETENTION_MODES: Array<{ value: RetentionMode; label: string }> = [
  { value: 'ladder', label: 'По раундам' },
  { value: 'timer', label: 'Одинаково' },
  { value: 'manual', label: 'Вручную' },
];

const RECOVERY_OPTIONS = [10, 15, 20, 30];
const AUTO_STEP_OPTIONS = [15, 30, 0] as const;
type AutoStep = (typeof AUTO_STEP_OPTIONS)[number];

const clampSec = (val: number) => Math.max(10, Math.min(180, val));

export function PresetConfigPanel({
  presetName,
  settings,
  onChange,
  onClose,
}: PresetConfigPanelProps) {
  const [autoStep, setAutoStep] = useState<AutoStep>(15);

  const update = <K extends keyof SessionSettings>(key: K, value: SessionSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const applyLadderFrom = (source: number[], fromIdx: number, step: AutoStep, totalRounds: number) => {
    const ladder = [...source];
    while (ladder.length < totalRounds) {
      const prev = ladder[ladder.length - 1] ?? 45;
      ladder.push(step > 0 ? clampSec(prev + step) : prev);
    }
    if (step > 0) {
      const base = ladder[fromIdx] ?? 30;
      for (let i = fromIdx + 1; i < totalRounds; i++) {
        ladder[i] = clampSec(base + (i - fromIdx) * step);
      }
    }
    return ladder.slice(0, totalRounds);
  };

  const updateRounds = (rounds: number) => {
    const clamped = Math.max(1, Math.min(15, rounds));
    const ladder = applyLadderFrom(
      settings.retentionLadderSec,
      Math.max(0, settings.retentionLadderSec.length - 1),
      autoStep,
      clamped,
    );
    onChange({
      ...settings,
      rounds: clamped,
      retentionLadderSec: ladder,
    });
  };

  const updateCycles = (cycles: number) => {
    update('cycles', Math.max(10, Math.min(60, cycles)));
  };

  const updateSharedRetention = (sec: number) => {
    update('retentionSharedSec', clampSec(sec));
  };

  const updateLadderItem = (idx: number, val: number) => {
    const clamped = clampSec(val);
    const ladder = [...settings.retentionLadderSec];
    while (ladder.length < settings.rounds) {
      ladder.push(ladder[ladder.length - 1] ?? 45);
    }
    ladder[idx] = clamped;
    update('retentionLadderSec', applyLadderFrom(ladder, idx, autoStep, settings.rounds));
  };

  const cycleAutoStep = () => {
    const nextIdx = (AUTO_STEP_OPTIONS.indexOf(autoStep) + 1) % AUTO_STEP_OPTIONS.length;
    const nextStep = AUTO_STEP_OPTIONS[nextIdx];
    setAutoStep(nextStep);
    if (nextStep > 0) {
      update(
        'retentionLadderSec',
        applyLadderFrom(settings.retentionLadderSec, 0, nextStep, settings.rounds),
      );
    }
  };

  return (
    <div className="preset-config-panel" role="region" aria-label={`Настройка режима ${presetName}`}>
      <div className="preset-config-head">
        <span className="preset-config-title">{presetName}</span>
        <button
          type="button"
          className="preset-config-close"
          onClick={onClose}
          aria-label="Свернуть настройки режима"
          title="Свернуть"
        >
          ✕
        </button>
      </div>

      <div className="preset-config-grid">
        <div className="pc-field">
          <span className="pc-label">Раунды</span>
          <div className="pc-stepper">
            <button
              type="button"
              className="pc-step-btn"
              onClick={() => updateRounds(settings.rounds - 1)}
              disabled={settings.rounds <= 1}
              aria-label="Меньше раундов"
            >
              −
            </button>
            <span className="pc-step-val tabular">{settings.rounds}</span>
            <button
              type="button"
              className="pc-step-btn"
              onClick={() => updateRounds(settings.rounds + 1)}
              disabled={settings.rounds >= 15}
              aria-label="Больше раундов"
            >
              +
            </button>
          </div>
        </div>

        <div className="pc-field">
          <span className="pc-label">Циклы (фазы вдоха)</span>
          <div className="pc-stepper">
            <button
              type="button"
              className="pc-step-btn"
              onClick={() => updateCycles(settings.cycles - 5)}
              disabled={settings.cycles <= 10}
              aria-label="Меньше циклов"
            >
              −
            </button>
            <span className="pc-step-val tabular">{settings.cycles}</span>
            <button
              type="button"
              className="pc-step-btn"
              onClick={() => updateCycles(settings.cycles + 5)}
              disabled={settings.cycles >= 60}
              aria-label="Больше циклов"
            >
              +
            </button>
          </div>
        </div>
      </div>

      <div className="pc-row">
        <span className="pc-label">Темп дыхания</span>
        <div className="pc-seg">
          {TEMPO_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`pc-seg-btn ${settings.tempo === opt.value ? 'active' : ''}`}
              onClick={() => update('tempo', opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="pc-row">
        <span className="pc-label">Задержка дыхания</span>
        <div className="pc-seg">
          {RETENTION_MODES.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`pc-seg-btn ${settings.retentionMode === opt.value ? 'active' : ''}`}
              onClick={() => update('retentionMode', opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {settings.retentionMode === 'ladder' && (
          <div className="pc-ladder">
            {Array.from({ length: settings.rounds }, (_, idx) => {
              const val =
                settings.retentionLadderSec[idx] ??
                settings.retentionLadderSec[settings.retentionLadderSec.length - 1] ??
                45;
              return (
                <label key={idx} className="pc-ladder-item">
                  <span>Р{idx + 1}</span>
                  <input
                    type="number"
                    className="pc-num-input tabular"
                    min={10}
                    max={180}
                    step={5}
                    value={val}
                    onChange={(e) => updateLadderItem(idx, Number(e.target.value))}
                  />
                  <span>с</span>
                </label>
              );
            })}
            <button
              type="button"
              className={`pc-auto-step-btn ${autoStep > 0 ? 'active' : ''}`}
              onClick={cycleAutoStep}
              title="Автодобавление к следующим раундам (нажмите, чтобы переключить: +15 с → +30 с → выкл)"
            >
              {autoStep > 0 ? `Авто: +${autoStep} с` : 'Авто: выкл'}
            </button>
          </div>
        )}

        {settings.retentionMode === 'timer' && (
          <div className="pc-inline-control">
            <input
              type="range"
              min={10}
              max={180}
              step={5}
              value={settings.retentionSharedSec}
              onChange={(e) => updateSharedRetention(Number(e.target.value))}
              aria-label="Длительность задержки"
            />
            <span className="pc-range-val tabular">{settings.retentionSharedSec} с</span>
          </div>
        )}

        {settings.retentionMode === 'manual' && (
          <p className="pc-hint">Без таймера — нажмёте «Вдохнуть», когда захотите.</p>
        )}
      </div>

      <div className="pc-row">
        <span className="pc-label">Удержание после вдоха</span>
        <div className="pc-seg">
          {RECOVERY_OPTIONS.map((sec) => (
            <button
              key={sec}
              type="button"
              className={`pc-seg-btn ${settings.recoverySec === sec ? 'active' : ''}`}
              onClick={() => update('recoverySec', sec)}
            >
              {sec} с
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
