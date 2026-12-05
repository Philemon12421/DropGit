import React, { useEffect, useRef } from 'react';

interface ConfettiProps {
  /** Increase this number to fire a burst. */
  fireKey: number;
  /** 1 = normal burst, 0.5 = small pop. */
  intensity?: number;
}

const COLORS = ['#34d399', '#fbbf24', '#a78bfa', '#38bdf8', '#fb7185', '#fb923c', '#ffffff'];

interface P { x: number; y: number; vx: number; vy: number; w: number; h: number; rot: number; vr: number; color: string; life: number }

/** Full-screen, pointer-transparent confetti burst (no dependencies). */
export const Confetti: React.FC<ConfettiProps> = ({ fireKey, intensity = 1 }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (!fireKey) return;
    const canvas = ref.current;
    if (!canvas) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = Math.round(130 * intensity);
    const parts: P[] = [];
    for (let i = 0; i < count; i++) {
      const left = i % 2 === 0;
      const angle = (left ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.9;
      const speed = 9 + Math.random() * 11;
      parts.push({
        x: left ? W * 0.12 : W * 0.88,
        y: H * 0.82,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.4,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        life: 0,
      });
    }

    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.vy += 0.32;
        p.vx *= 0.992;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        const alpha = Math.max(0, 1 - Math.max(0, elapsed - 2200) / 1000);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (elapsed < 3300) {
        raf.current = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, W, H);
        raf.current = null;
      }
    };
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [fireKey, intensity]);

  return <canvas ref={ref} aria-hidden="true" className="fixed inset-0 w-full h-full pointer-events-none z-[70]" />;
};
