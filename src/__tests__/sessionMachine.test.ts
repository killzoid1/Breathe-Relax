import { describe, expect, it } from 'vitest';
import {
  canSkipFromIntro,
  createInitialSessionState,
  sessionReducer,
} from '../core/sessionMachine';

describe('sessionMachine', () => {
  it('blocks skipping intro until safety is completed', () => {
    let s = createInitialSessionState();
    s = sessionReducer(s, { type: 'START', totalRounds: 3, totalCycles: 30 });
    expect(s.phase).toBe('intro');
    expect(canSkipFromIntro(s)).toBe(false);
    s = sessionReducer(s, { type: 'SAFETY_COMPLETED' });
    expect(canSkipFromIntro(s)).toBe(true);
  });

  it('handles INHALE_NOW immediately from retention', () => {
    let s = createInitialSessionState();
    s = sessionReducer(s, { type: 'START', totalRounds: 3, totalCycles: 30 });
    s = sessionReducer(s, { type: 'ENTER_PHASE', phase: 'retention', phaseIndex: 3, round: 1 });
    s = sessionReducer(s, { type: 'INHALE_NOW' });
    expect(s.phase).toBe('recoveryInhale');
    expect(s.breathDirection).toBe('in');
  });

  it('handles EXHALE_NOW immediately from recoveryHold', () => {
    let s = createInitialSessionState();
    s = sessionReducer(s, { type: 'START', totalRounds: 3, totalCycles: 30 });
    s = sessionReducer(s, { type: 'ENTER_PHASE', phase: 'recoveryHold', phaseIndex: 5, round: 1 });
    s = sessionReducer(s, { type: 'EXHALE_NOW' });
    expect(s.phase).toBe('recoveryExhale');
    expect(s.breathDirection).toBe('out');
  });

  it('goes to recoveryInhale on RESUME if paused during retention', () => {
    let s = createInitialSessionState();
    s = sessionReducer(s, { type: 'START', totalRounds: 3, totalCycles: 30 });
    s = sessionReducer(s, { type: 'ENTER_PHASE', phase: 'retention', phaseIndex: 3, round: 1 });
    s = sessionReducer(s, { type: 'PAUSE' });
    expect(s.phase).toBe('paused');
    s = sessionReducer(s, { type: 'RESUME' });
    expect(s.phase).toBe('recoveryInhale');
  });
});
