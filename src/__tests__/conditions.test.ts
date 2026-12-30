import { describe, expect, it } from 'vitest';
import { evaluateCondition, parseCondition } from '../core/conditions';
import type { ConditionContext } from '../core/types';

const baseCtx: ConditionContext = {
  cycles: 30,
  tempo: 'medium',
  rounds: 3,
  round: 1,
  retention: 60,
  retention_mode: 'timer',
  recovery: 15,
};

describe('conditions parser & evaluator', () => {
  it('handles required and random', () => {
    expect(evaluateCondition('required', baseCtx)).toBe(true);
    expect(evaluateCondition('random', baseCtx)).toBe(true);
  });

  it('handles cycles comparisons', () => {
    expect(evaluateCondition('if:cycles>10', { ...baseCtx, cycles: 10 })).toBe(false);
    expect(evaluateCondition('if:cycles>10', { ...baseCtx, cycles: 11 })).toBe(true);
    expect(evaluateCondition('if:cycles>5', { ...baseCtx, cycles: 6 })).toBe(true);
    expect(evaluateCondition('if:cycles>1', { ...baseCtx, cycles: 1 })).toBe(false);
  });

  it('handles round=last and rounds=1 edge case', () => {
    expect(evaluateCondition('if:round=last', { ...baseCtx, rounds: 1, round: 1 })).toBe(true);
    expect(evaluateCondition('if:round!=last', { ...baseCtx, rounds: 1, round: 1 })).toBe(false);
    expect(evaluateCondition('if:round=1 and round!=last', { ...baseCtx, rounds: 3, round: 1 })).toBe(true);
    expect(evaluateCondition('if:round=1 and round!=last', { ...baseCtx, rounds: 1, round: 1 })).toBe(false);
    expect(evaluateCondition('if:round>10 and round!=last', { ...baseCtx, rounds: 12, round: 11 })).toBe(true);
  });

  it('handles retention_mode and retention thresholds', () => {
    expect(evaluateCondition('if:retention_mode=timer and retention>=60', { ...baseCtx, retention: 60 })).toBe(true);
    expect(evaluateCondition('if:retention_mode=timer and retention>=60', { ...baseCtx, retention: 45 })).toBe(false);
    expect(evaluateCondition('if:retention_mode=timer and retention>=30', { ...baseCtx, retention: 30 })).toBe(true);
    expect(evaluateCondition('if:retention_mode=manual', { ...baseCtx, retention_mode: 'manual' })).toBe(true);
    expect(evaluateCondition('if:retention_mode=manual', baseCtx)).toBe(false);
  });

  it('handles recovery=15', () => {
    expect(evaluateCondition('if:recovery=15', baseCtx)).toBe(true);
    expect(evaluateCondition('if:recovery=15', { ...baseCtx, recovery: 20 })).toBe(false);
  });

  it('throws on invalid syntax or unknown variable', () => {
    expect(() => parseCondition('foo')).toThrow();
    expect(() => parseCondition('if:')).toThrow();
    expect(() => parseCondition('if:unknown>5')).toThrow();
  });
});
