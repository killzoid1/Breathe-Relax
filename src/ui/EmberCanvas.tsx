import { useEffect, useRef } from 'react';
import type { EngineSnapshot } from '../audio/audioEngine';

interface EmberCanvasProps {
  getSnapshot: () => EngineSnapshot;
  isActive: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

const PHASE_RGB: Record<string, [number, number, number]> = {
  idle: [226, 132, 78],
  intro: [226, 132, 78],
  roundAnnounce: [242, 137, 78],
  breathing: [242, 137, 78],
  retention: [79, 143, 168],
  recoveryInhale: [244, 198, 107],
  recoveryHold: [244, 198, 107],
  recoveryExhale: [141, 181, 155],
  roundBridge: [226, 132, 78],
  outro: [141, 181, 155],
  paused: [120, 140, 165],
  stopped: [120, 140, 165],
  done: [141, 181, 155],
};

function easeInOutSine(x: number): number {
  return -(Math.cos(Math.PI * Math.max(0, Math.min(1, x))) - 1) / 2;
}

/**
 * «Кузница дыхания»: organic glowing ember on HTML5 Canvas driven by AudioContext time.
 * Respects prefers-reduced-motion (brightness & subtle progress ring instead of pulse).
 */
export function EmberCanvas({ getSnapshot, isActive }: EmberCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const getSnapshotRef = useRef(getSnapshot);
  getSnapshotRef.current = getSnapshot;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();
    let color: [number, number, number] = [...PHASE_RGB.idle];
    let radiusFactor = 0.56;
    const sparks: Spark[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (nowMs: number) => {
      const dt = Math.min(0.08, (nowMs - lastTime) / 1000);
      lastTime = nowMs;
      const t = nowMs / 1000;

      const snap = getSnapshotRef.current();
      const targetColor = PHASE_RGB[snap.phase] ?? PHASE_RGB.idle;
      const colorLerp = Math.min(1, dt * 1.4); // ~1.5-2s smooth transition
      color[0] += (targetColor[0] - color[0]) * colorLerp;
      color[1] += (targetColor[1] - color[1]) * colorLerp;
      color[2] += (targetColor[2] - color[2]) * colorLerp;

      const r = Math.round(color[0]);
      const g = Math.round(color[1]);
      const b = Math.round(color[2]);

      const width = canvas.clientWidth || 300;
      const height = canvas.clientHeight || 300;
      const cx = width / 2;
      const cy = height / 2;
      const maxR = Math.min(width, height) * 0.44;

      ctx.clearRect(0, 0, width, height);

      // Compute target ember expansion from AudioContext progress
      let targetRadius = 0.54;
      let glowBoost = 0.55;
      if (isActive) {
        if (snap.phase === 'breathing') {
          const p = easeInOutSine(snap.breathPhaseProgress);
          targetRadius = snap.breathDirection === 'in' ? 0.52 + 0.34 * p : 0.86 - 0.34 * p;
          glowBoost = snap.breathDirection === 'in' ? 0.6 + 0.4 * p : 0.9 - 0.35 * p;
        } else if (snap.phase === 'recoveryInhale') {
          const p = easeInOutSine(snap.breathPhaseProgress);
          targetRadius = 0.46 + 0.42 * p;
          glowBoost = 0.7 + 0.35 * p;
        } else if (snap.phase === 'recoveryHold') {
          targetRadius = 0.86;
          glowBoost = 0.92;
        } else if (snap.phase === 'recoveryExhale') {
          const p = easeInOutSine(snap.breathPhaseProgress);
          targetRadius = 0.86 - 0.36 * p;
          glowBoost = 0.85 - 0.35 * p;
        } else if (snap.phase === 'retention') {
          targetRadius = 0.45;
          glowBoost = 0.42;
        } else if (snap.phase === 'paused') {
          targetRadius = 0.5;
          glowBoost = 0.35;
        } else {
          targetRadius = 0.56 + Math.sin(t * 0.7) * 0.03;
          glowBoost = 0.55;
        }
      } else {
        // Gentle idle breathing glow
        targetRadius = prefersReduced ? 0.56 : 0.56 + Math.sin(t * 0.8) * 0.04;
        glowBoost = 0.52 + Math.sin(t * 0.8) * 0.08;
      }

      if (prefersReduced) {
        radiusFactor = 0.68;
      } else {
        radiusFactor += (targetRadius - radiusFactor) * Math.min(1, dt * 8);
      }

      const coreRadius = maxR * radiusFactor;

      // Ambient outer bloom
      const outer = ctx.createRadialGradient(cx, cy, coreRadius * 0.15, cx, cy, maxR * 1.15);
      outer.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.52 * glowBoost})`);
      outer.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${0.2 * glowBoost})`);
      outer.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Organic glowing ember shape (soft uneven edges)
      ctx.save();
      ctx.beginPath();
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const wobble = prefersReduced
          ? 0
          : Math.sin(angle * 3 + t * 0.9) * 3.5 +
            Math.cos(angle * 5 - t * 0.65) * 2.2;
        const rad = coreRadius + wobble;
        const px = cx + Math.cos(angle) * rad;
        const py = cy + Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const inner = ctx.createRadialGradient(
        cx - coreRadius * 0.12,
        cy - coreRadius * 0.15,
        coreRadius * 0.05,
        cx,
        cy,
        coreRadius * 1.05,
      );
      inner.addColorStop(0, `rgba(255, 246, 224, ${0.5 + 0.35 * glowBoost})`);
      inner.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${0.72 * glowBoost})`);
      inner.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${0.18 * glowBoost})`);
      ctx.fillStyle = inner;
      ctx.fill();
      ctx.restore();

      // Subtle progress ring for retention timer / recovery hold / reduced motion
      const showProgressRing =
        isActive &&
        (prefersReduced ||
          ((snap.phase === 'retention' || snap.phase === 'recoveryHold') &&
            Number.isFinite(snap.phaseDurationSec) &&
            snap.phaseDurationSec > 0));

      if (showProgressRing) {
        const ringR = maxR * 0.96;
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.18)`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        const prog = Math.max(0, Math.min(1, snap.breathPhaseProgress));
        if (prog > 0) {
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.72)`;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
          ctx.stroke();
        }
      }

      // Gentle sparks rising during inhale
      if (!prefersReduced && isActive && snap.breathDirection === 'in' && sparks.length < 18) {
        if (Math.random() < 0.28) {
          const ang = Math.random() * Math.PI * 2;
          const dist = coreRadius * (0.5 + Math.random() * 0.45);
          sparks.push({
            x: cx + Math.cos(ang) * dist,
            y: cy + Math.sin(ang) * dist,
            vx: (Math.random() - 0.5) * 12,
            vy: -(18 + Math.random() * 26),
            life: 0,
            maxLife: 1.2 + Math.random() * 1.4,
            size: 1.2 + Math.random() * 1.8,
          });
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const alpha = (1 - s.life / s.maxLife) * 0.75;
        ctx.fillStyle = `rgba(255, 224, 170, ${alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isActive]);

  return (
    <div className="ember-wrap" aria-hidden="true">
      <canvas ref={canvasRef} className="ember-canvas" />
    </div>
  );
}
