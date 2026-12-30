import { useState } from 'react';

interface CompletedViewProps {
  rounds: number;
  elapsedSec: number;
  seed: string;
  onRepeat: () => void;
  onHome: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function CompletedView({ rounds, elapsedSec, seed, onRepeat, onHome }: CompletedViewProps) {
  const [copied, setCopied] = useState(false);

  const copySeedLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}#s-${seed}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback: ignore if clipboard blocked
    }
  };

  return (
    <div className="stage" style={{ gap: 22 }}>
      <h2 className="phase-label" style={{ fontSize: '2rem' }}>
        Практика завершена
      </h2>
      <p className="duration-hint">Побудьте немного в спокойном дыхании перед тем, как встать.</p>

      <div className="completed-stats">
        <div className="stat-item">
          <span className="stat-value tabular">{rounds}</span>
          <span className="stat-label">Раундов</span>
        </div>
        <div className="stat-item">
          <span className="stat-value tabular">{formatDuration(elapsedSec)}</span>
          <span className="stat-label">Время</span>
        </div>
      </div>

      <div className="seed-row">
        <span style={{ color: 'var(--text-muted)' }}>Seed:</span>
        <code className="tabular">{seed}</code>
        <button type="button" className="btn-ghost" onClick={copySeedLink} style={{ minHeight: 36 }}>
          {copied ? 'Скопировано' : 'Ссылка'}
        </button>
      </div>

      <div className="thumb-row">
        <button type="button" className="btn-primary" onClick={onRepeat}>
          Повторить
        </button>
        <button type="button" className="btn-secondary" onClick={onHome}>
          На главную
        </button>
      </div>
    </div>
  );
}
