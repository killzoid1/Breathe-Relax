import type { ActivePhase, SessionEvent, SessionState } from './types';

export function createInitialSessionState(): SessionState {
  return {
    phase: 'idle',
    previousPhase: null,
    round: 0,
    totalRounds: 0,
    phaseIndex: -1,
    phaseStartedAtSec: 0,
    elapsedInPhaseSec: 0,
    safetyCompleted: false,
    sessionElapsedSec: 0,
    subtitle: null,
    breathDirection: 'rest',
    currentCycle: 0,
    totalCycles: 0,
  };
}

function isActive(phase: SessionState['phase']): phase is ActivePhase {
  return (
    phase !== 'idle' &&
    phase !== 'paused' &&
    phase !== 'stopped' &&
    phase !== 'done'
  );
}

/**
 * Pure state machine reducer: (state, event) => nextState.
 * Zero DOM / React / timer dependencies.
 */
export function sessionReducer(state: SessionState, event: SessionEvent): SessionState {
  switch (event.type) {
    case 'START':
      return {
        ...createInitialSessionState(),
        phase: 'intro',
        round: 0,
        totalRounds: event.totalRounds,
        phaseIndex: 0,
        totalCycles: event.totalCycles,
        breathDirection: 'rest',
      };

    case 'ENTER_PHASE':
      return {
        ...state,
        phase: event.phase,
        previousPhase: isActive(state.phase) ? state.phase : state.previousPhase,
        phaseIndex: event.phaseIndex,
        round: event.round,
        elapsedInPhaseSec: 0,
        subtitle: null,
        totalCycles: event.totalCycles ?? state.totalCycles,
        currentCycle: event.phase === 'breathing' ? 1 : 0,
        breathDirection:
          event.phase === 'breathing' || event.phase === 'recoveryInhale'
            ? 'in'
            : event.phase === 'recoveryExhale'
              ? 'out'
              : event.phase === 'retention' || event.phase === 'recoveryHold'
                ? 'hold'
                : 'rest',
      };

    case 'SAFETY_COMPLETED':
      return {
        ...state,
        safetyCompleted: true,
      };

    case 'INHALE_NOW': {
      // Instant exit from retention into recoveryInhale
      if (state.phase === 'retention' || (state.phase === 'paused' && state.previousPhase === 'retention')) {
        return {
          ...state,
          phase: 'recoveryInhale',
          previousPhase: 'retention',
          elapsedInPhaseSec: 0,
          subtitle: null,
          breathDirection: 'in',
        };
      }
      return state;
    }

    case 'EXHALE_NOW': {
      // Instant exit from recoveryHold into recoveryExhale
      if (
        state.phase === 'recoveryHold' ||
        (state.phase === 'paused' && state.previousPhase === 'recoveryHold')
      ) {
        return {
          ...state,
          phase: 'recoveryExhale',
          previousPhase: 'recoveryHold',
          elapsedInPhaseSec: 0,
          subtitle: null,
          breathDirection: 'out',
        };
      }
      return state;
    }

    case 'PAUSE': {
      if (!isActive(state.phase)) return state;
      return {
        ...state,
        phase: 'paused',
        previousPhase: state.phase,
        breathDirection: 'rest',
      };
    }

    case 'RESUME': {
      if (state.phase !== 'paused' || !state.previousPhase) return state;
      // Safety rule: if paused during retention, resume goes straight to recovery inhale
      if (state.previousPhase === 'retention') {
        return {
          ...state,
          phase: 'recoveryInhale',
          elapsedInPhaseSec: 0,
          subtitle: null,
          breathDirection: 'in',
        };
      }
      return {
        ...state,
        phase: state.previousPhase,
        breathDirection:
          state.previousPhase === 'breathing'
            ? 'in'
            : state.previousPhase === 'recoveryInhale'
              ? 'in'
              : state.previousPhase === 'recoveryExhale'
                ? 'out'
                : state.previousPhase === 'recoveryHold'
                  ? 'hold'
                  : 'rest',
      };
    }

    case 'STOP':
      return {
        ...state,
        phase: 'stopped',
        previousPhase: isActive(state.phase) ? state.phase : state.previousPhase,
        subtitle: null,
        breathDirection: 'rest',
      };

    case 'COMPLETE':
      return {
        ...state,
        phase: 'done',
        previousPhase: null,
        subtitle: null,
        breathDirection: 'rest',
      };

    case 'RESET':
      return createInitialSessionState();

    case 'TICK':
      if (!isActive(state.phase)) return state;
      return {
        ...state,
        elapsedInPhaseSec: event.elapsedInPhaseSec,
        sessionElapsedSec: event.sessionElapsedSec,
        currentCycle: event.currentCycle ?? state.currentCycle,
        breathDirection: event.breathDirection ?? state.breathDirection,
      };

    case 'SET_SUBTITLE':
      return {
        ...state,
        subtitle: event.text,
      };
  }
}

export function canSkipFromIntro(state: SessionState): boolean {
  return state.phase !== 'intro' || state.safetyCompleted;
}
