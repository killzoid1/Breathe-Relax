import { useState } from 'react';
import type { Disclaimer } from '../core/types';

interface DisclaimerModalProps {
  disclaimer: Disclaimer;
  onAccept: () => void;
  onClose?: () => void;
  readOnly?: boolean;
}

export function DisclaimerModal({
  disclaimer,
  onAccept,
  onClose,
  readOnly = false,
}: DisclaimerModalProps) {
  const [lang, setLang] = useState<'ru' | 'en'>('ru');
  const [checked, setChecked] = useState(false);

  const text = lang === 'ru' ? disclaimer.ru : disclaimer.en;

  return (
    <div className="backdrop" role="dialog" aria-modal="true" aria-labelledby="disclaimer-title">
      <div className="modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2 id="disclaimer-title">
            {lang === 'ru' ? 'Важно о безопасности' : 'Safety notice'}
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setLang((l) => (l === 'ru' ? 'en' : 'ru'))}
            aria-label="Переключить язык дисклеймера"
          >
            {lang === 'ru' ? 'EN' : 'RU'}
          </button>
        </div>

        <p>{text}</p>

        {!readOnly && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span>
              {lang === 'ru'
                ? 'Я прочитал(а) предупреждение, сижу или лежу в безопасном месте и не буду задерживать дыхание через силу.'
                : 'I have read this notice, am sitting or lying down in a safe place, and will not force any breath hold.'}
            </span>
          </label>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          {readOnly ? (
            <button type="button" className="btn-primary" onClick={onClose}>
              {lang === 'ru' ? 'Понятно' : 'Close'}
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              disabled={!checked}
              onClick={onAccept}
            >
              {lang === 'ru' ? 'Принять и продолжить' : 'Accept and continue'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
