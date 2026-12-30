import { generateSeed } from '../core/prng';
import {
  PRESETS,
  type AnchorFrequency,
  type BusMixerState,
  type CueFrequency,
  type Manifest,
  type RetentionMode,
  type SessionSettings,
  type Tempo,
  type VoiceLang,
} from '../core/types';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: SessionSettings;
  onChangeSettings: (next: SessionSettings) => void;
  mixer: BusMixerState;
  onChangeMixer: (next: BusMixerState) => void;
  manifest: Manifest | null;
  onOpenSafety: () => void;
  onOpenAudit: () => void;
}

export function SettingsDrawer({
  open,
  onClose,
  settings,
  onChangeSettings,
  mixer,
  onChangeMixer,
  manifest,
  onOpenSafety,
  onOpenAudit,
}: SettingsDrawerProps) {
  if (!open) return null;

  const update = <K extends keyof SessionSettings>(key: K, value: SessionSettings[K]) => {
    onChangeSettings({ ...settings, [key]: value });
  };

  const updateRounds = (rounds: number) => {
    const clamped = Math.max(1, Math.min(15, rounds));
    const ladder = [...settings.retentionLadderSec];
    const last = ladder[ladder.length - 1] ?? 45;
    while (ladder.length < clamped) ladder.push(last);
    onChangeSettings({
      ...settings,
      rounds: clamped,
      retentionLadderSec: ladder.slice(0, clamped),
    });
  };

  const updateLadderItem = (idx: number, val: number) => {
    const ladder = [...settings.retentionLadderSec];
    ladder[idx] = Math.max(10, Math.min(180, val));
    update('retentionLadderSec', ladder);
  };

  const breathFiles = manifest
    ? ['fast', 'medium', 'slow', 'recovery'].reduce(
        (sum, t) =>
          sum +
          manifest.breath[t as keyof Manifest['breath']].in.length +
          manifest.breath[t as keyof Manifest['breath']].out.length,
        0,
      )
    : 0;
  const padKeys = manifest ? [...new Set(manifest.pads.map((p) => p.key))] : [];
  const chimeFiles = manifest
    ? manifest.chimes.retention_start.length +
      manifest.chimes.recovery_start.length +
      manifest.chimes.session_end.length
    : 0;
  const instFiles = manifest ? manifest.instruments.length : 0;
  const voiceReady = manifest
    ? manifest.voice.filter((v) => v.available && v.readable).length
    : 0;
  const voiceTotal = manifest ? manifest.voice.length : 0;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Настройки сессии"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer">
        <div className="drawer-header">
          <h2>Настройки</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть настройки">
            ✕
          </button>
        </div>

        {/* Presets */}
        <section className="settings-section">
          <h3>Пресеты</h3>
          <div className="preset-row" style={{ justifyContent: 'flex-start' }}>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="preset-chip"
                onClick={() => onChangeSettings({ ...settings, ...p.settings })}
                title={p.description}
              >
                {p.name}
              </button>
            ))}
          </div>
        </section>

        {/* Session params */}
        <section className="settings-section">
          <h3>Параметры сессии</h3>

          <div className="range-row">
            <div className="range-row-head">
              <label htmlFor="s-rounds">Раунды</label>
              <span className="tabular">{settings.rounds}</span>
            </div>
            <input
              id="s-rounds"
              type="range"
              min={1}
              max={15}
              value={settings.rounds}
              onChange={(e) => updateRounds(Number(e.target.value))}
            />
          </div>

          <div className="range-row">
            <div className="range-row-head">
              <label htmlFor="s-cycles">Циклы дыхания</label>
              <span className="tabular">{settings.cycles}</span>
            </div>
            <input
              id="s-cycles"
              type="range"
              min={10}
              max={60}
              step={1}
              value={settings.cycles}
              onChange={(e) => update('cycles', Number(e.target.value))}
            />
          </div>

          <div className="field-row">
            <label htmlFor="s-tempo">Темп дыхания</label>
            <select
              id="s-tempo"
              className="field-control"
              value={settings.tempo}
              onChange={(e) => update('tempo', e.target.value as Tempo)}
            >
              <option value="slow">Медленный (6 с)</option>
              <option value="medium">Средний (4 с)</option>
              <option value="fast">Быстрый (3 с)</option>
            </select>
          </div>

          <div className="field-row">
            <label htmlFor="s-retmode">Режим задержки</label>
            <select
              id="s-retmode"
              className="field-control"
              value={settings.retentionMode}
              onChange={(e) => update('retentionMode', e.target.value as RetentionMode)}
            >
              <option value="ladder">Лесенка по раундам</option>
              <option value="timer">Общее значение</option>
              <option value="manual">Вручную (секундомер)</option>
            </select>
          </div>

          {settings.retentionMode === 'timer' && (
            <div className="range-row">
              <div className="range-row-head">
                <label htmlFor="s-ret-shared">Задержка (все раунды)</label>
                <span className="tabular">{settings.retentionSharedSec} с</span>
              </div>
              <input
                id="s-ret-shared"
                type="range"
                min={10}
                max={180}
                step={5}
                value={settings.retentionSharedSec}
                onChange={(e) => update('retentionSharedSec', Number(e.target.value))}
              />
            </div>
          )}

          {settings.retentionMode === 'ladder' && (
            <div className="ladder-inputs">
              {Array.from({ length: settings.rounds }, (_, idx) => {
                const val =
                  settings.retentionLadderSec[idx] ??
                  settings.retentionLadderSec[settings.retentionLadderSec.length - 1] ??
                  45;
                return (
                  <label key={idx} className="ladder-item">
                    Р{idx + 1}:
                    <input
                      type="number"
                      className="field-control tabular"
                      min={10}
                      max={180}
                      step={5}
                      value={val}
                      onChange={(e) => updateLadderItem(idx, Number(e.target.value))}
                    />
                    с
                  </label>
                );
              })}
            </div>
          )}

          <div className="range-row">
            <div className="range-row-head">
              <label htmlFor="s-recovery">Восстановительный вдох</label>
              <span className="tabular">{settings.recoverySec} с</span>
            </div>
            <input
              id="s-recovery"
              type="range"
              min={10}
              max={30}
              step={1}
              value={settings.recoverySec}
              onChange={(e) => update('recoverySec', Number(e.target.value))}
            />
          </div>
        </section>

        {/* Voice cues */}
        <section className="settings-section">
          <h3>Голосовое сопровождение</h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
            При первом запуске показывается экран безопасности. Вступление можно пропустить ниже или кнопкой во время сессии.
          </p>

          <label className="field-row" style={{ cursor: 'pointer' }}>
            <span>Язык озвучки</span>
            <select
              className="field-control"
              value={settings.voiceLang ?? 'en'}
              onChange={(e) => update('voiceLang', e.target.value as VoiceLang)}
              aria-label="Язык озвучки"
            >
              <option value="en">English (EN)</option>
              <option value="ru">Русский (RU)</option>
            </select>
          </label>

          <label className="field-row" style={{ cursor: 'pointer' }}>
            <span>Пропускать вступление (сразу раунд 1)</span>
            <input
              type="checkbox"
              checked={Boolean(settings.skipIntro)}
              onChange={(e) => update('skipIntro', e.target.checked)}
              style={{ width: 20, height: 20, accentColor: 'var(--accent)' }}
            />
          </label>

          <div className="field-row">
            <label htmlFor="s-anchors">Якоря после 5 циклов</label>
            <select
              id="s-anchors"
              className="field-control"
              value={settings.anchorsAfterIntro}
              onChange={(e) => update('anchorsAfterIntro', e.target.value as AnchorFrequency)}
            >
              <option value="every">Каждый цикл</option>
              <option value="every5">Каждый 5-й</option>
              <option value="off">Выкл.</option>
            </select>
          </div>

          <div className="field-row">
            <label htmlFor="s-cues">Случайные подсказки</label>
            <select
              id="s-cues"
              className="field-control"
              value={settings.cueFrequency}
              onChange={(e) => update('cueFrequency', e.target.value as CueFrequency)}
            >
              <option value="off">Выкл.</option>
              <option value="rare">Редко</option>
              <option value="medium">Средне</option>
              <option value="frequent">Часто</option>
            </select>
          </div>

          <label className="checkbox-row" style={{ minHeight: 36, padding: 0, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={settings.subtitlesEnabled}
              onChange={(e) => update('subtitlesEnabled', e.target.checked)}
            />
            <span>Показывать субтитры</span>
          </label>

          <label className="checkbox-row" style={{ minHeight: 36, padding: 0, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={settings.musicEnabled}
              onChange={(e) => update('musicEnabled', e.target.checked)}
            />
            <span>Эмбиент и мелодии</span>
          </label>

          {padKeys.length > 0 && (
            <div className="field-row">
              <label htmlFor="s-pad">Тональность пэда</label>
              <select
                id="s-pad"
                className="field-control"
                value={settings.selectedPadKey}
                onChange={(e) => update('selectedPadKey', e.target.value)}
              >
                <option value="auto">Авто (по seed)</option>
                {padKeys.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field-row">
            <label htmlFor="s-seed">Seed</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                id="s-seed"
                type="text"
                className="field-control tabular"
                placeholder="случайный"
                value={settings.seed}
                onChange={(e) => update('seed', e.target.value)}
                style={{ width: 130 }}
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => update('seed', generateSeed())}
                title="Новый случайный seed"
              >
                ↻
              </button>
            </div>
          </div>
        </section>

        {/* Bus Mixer */}
        <section className="settings-section">
          <h3>Микшер громкости</h3>

          {(
            [
              ['master', 'Общая', null],
              ['voice', 'Голос', voiceReady > 0 ? 'записи' : 'нет файлов'],
              ['breath', 'Дыхание', breathFiles > 0 ? 'записи' : 'синтез'],
              ['ambient', 'Эмбиент', padKeys.length > 0 ? 'записи' : 'синтез'],
              ['melody', 'Мелодия', instFiles > 0 ? 'записи' : 'синтез'],
              ['sfx', 'Гонг / чаши', chimeFiles > 0 ? 'записи' : 'синтез'],
            ] as const
          ).map(([key, label, badge]) => (
            <div key={key} className="range-row">
              <div className="range-row-head">
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <label htmlFor={`mix-${key}`}>{label}</label>
                  {badge && (
                    <span className={`source-badge ${badge === 'записи' ? 'recorded' : ''}`}>
                      {badge}
                    </span>
                  )}
                </span>
                <span className="tabular">{Math.round(mixer[key] * 100)}%</span>
              </div>
              <input
                id={`mix-${key}`}
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={mixer[key]}
                onChange={(e) => onChangeMixer({ ...mixer, [key]: Number(e.target.value) })}
              />
            </div>
          ))}
        </section>

        {/* Diagnostics & links */}
        <section className="settings-section">
          <h3>База аудио</h3>
          <div style={{ fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
            <div>Голос: {voiceReady}/{voiceTotal}</div>
            <div>Дыхание: {breathFiles} · Пэды: {padKeys.length} · Инструменты: {instFiles} · Гонги: {chimeFiles}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn-secondary" onClick={onOpenAudit}>
              Проверка звука (#audit)
            </button>
            <button type="button" className="btn-secondary" onClick={onOpenSafety}>
              Дисклеймер
            </button>
          </div>
        </section>
      </aside>
    </div>
  );
}
