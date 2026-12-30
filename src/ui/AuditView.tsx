import { useMemo, useRef, useState } from 'react';
import type { BreathAudioEngine } from '../audio/audioEngine';
import type { Manifest, VoiceEntry } from '../core/types';
import { loadAuditBad, saveAuditBad } from './storage';

interface AuditViewProps {
  manifest: Manifest | null;
  engine: BreathAudioEngine;
  onBack: () => void;
}

export function AuditView({ manifest, engine, onBack }: AuditViewProps) {
  const [category, setCategory] = useState<string>('all');
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [badSet, setBadSet] = useState<Set<string>>(() => loadAuditBad());
  const [playingPath, setPlayingPath] = useState<string | null>(null);
  const [seqPlaying, setSeqPlaying] = useState(false);
  const seqCancelRef = useRef(false);

  const categories = useMemo(() => {
    if (!manifest) return [];
    return [...new Set(manifest.voice.map((v) => v.category))];
  }, [manifest]);

  const rows = useMemo(() => {
    if (!manifest) return [];
    return manifest.voice.filter((v) => {
      if (category !== 'all' && v.category !== category) return false;
      if (onlyFlagged && v.flags.length === 0 && v.readable && v.available && !badSet.has(v.path)) {
        return false;
      }
      return true;
    });
  }, [manifest, category, onlyFlagged, badSet]);

  const toggleBad = (path: string) => {
    setBadSet((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      saveAuditBad(next);
      return next;
    });
  };

  const playOne = async (entry: VoiceEntry) => {
    setPlayingPath(entry.path);
    await engine.playPreviewVoice(entry);
  };

  const playSequence = async () => {
    if (seqPlaying) {
      seqCancelRef.current = true;
      setSeqPlaying(false);
      return;
    }
    seqCancelRef.current = false;
    setSeqPlaying(true);
    for (const row of rows) {
      if (seqCancelRef.current) break;
      if (!row.available || !row.readable) continue;
      setPlayingPath(row.path);
      await engine.playPreviewVoice(row);
      const waitMs = Math.max(400, (row.durationSec + 0.45) * 1000);
      await new Promise((r) => setTimeout(r, waitMs));
    }
    setSeqPlaying(false);
  };

  const exportOverrides = () => {
    const payload = {
      disabled: [...badSet].sort(),
      gainDb: {},
    };
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'audio-overrides.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="audit-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="btn-secondary" onClick={onBack}>
            ← Назад
          </button>
          <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 500, margin: 0 }}>
            Проверка звука
          </h2>
        </div>
        <button type="button" className="btn-primary" style={{ minWidth: 'auto', minHeight: 44 }} onClick={exportOverrides}>
          Экспорт audio-overrides.json ({badSet.size})
        </button>
      </div>

      <div className="audit-toolbar">
        <select
          className="field-control"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Фильтр по категории"
        >
          <option value="all">Все категории ({manifest?.voice.length ?? 0})</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <label className="checkbox-row" style={{ minHeight: 36, padding: '0 8px', alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={onlyFlagged}
            onChange={(e) => setOnlyFlagged(e.target.checked)}
          />
          <span>Только подозрительные</span>
        </label>

        <button type="button" className="btn-secondary" onClick={playSequence}>
          {seqPlaying ? 'Остановить поток' : 'Играть подряд'}
        </button>

        <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginLeft: 'auto' }}>
          Показано: {rows.length}
        </span>
      </div>

      <div className="audit-table-wrap">
        <table className="audit-table">
          <thead>
            <tr>
              <th>▶</th>
              <th>Фраза</th>
              <th>Категория</th>
              <th>Ожид. / Факт</th>
              <th>Усиление</th>
              <th>Флаги</th>
              <th>Негодный</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => {
              const isBad = badSet.has(v.path);
              return (
                <tr key={v.path} className={isBad ? 'is-bad' : ''}>
                  <td>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ minWidth: 38, minHeight: 38 }}
                      disabled={!v.available || !v.readable}
                      onClick={() => void playOne(v)}
                      aria-label={`Прослушать ${v.text}`}
                    >
                      {playingPath === v.path ? '♪' : '▶'}
                    </button>
                  </td>
                  <td>
                    <div>{v.text}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-soft)' }}>{v.id}</div>
                  </td>
                  <td>{v.category}</td>
                  <td className="tabular">
                    {v.expectedSec.toFixed(1)} с / {v.readable ? `${v.durationSec.toFixed(2)} с` : '—'}
                  </td>
                  <td className="tabular">
                    {v.gainDb >= 0 ? `+${v.gainDb.toFixed(1)}` : v.gainDb.toFixed(1)} дБ
                  </td>
                  <td>
                    {!v.available && <span className="flag-pill error">missing</span>}
                    {v.available && !v.readable && <span className="flag-pill error">unreadable</span>}
                    {v.flags.map((f) => (
                      <span key={f} className="flag-pill">
                        {f}
                      </span>
                    ))}
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={isBad}
                      onChange={() => toggleBad(v.path)}
                      aria-label={`Отметить ${v.id} как негодный`}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
