import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { CompassDivider, CornerFiligreeSet } from './RoyalCrests';
import { FONT_DISPLAY, FONT_EDITORIAL, FONT_MONO, FONT_UI } from './hudStyles';

export interface IntroOverlayProps {
  onEnter: () => void;
  visible: boolean;
  onBeatChange?: (beat: 1 | 2 | 3 | 4) => void;
}

const TOTAL_DURATION = 7.4;

const BEATS: Array<{
  id: 1 | 2 | 3 | 4;
  start: number;
  end: number;
  label: string;
  headline: string;
  subline: string;
  accent: string;
}> = [
  {
    id: 1,
    start: 0.0,
    end: 2.0,
    label: 'The Final Incursion',
    headline: 'Two Worlds Collide',
    subline: 'Earth-616 and an alternate Earth lock onto the same point in space.',
    accent: '#e8a849',
  },
  {
    id: 2,
    start: 2.0,
    end: 4.0,
    label: 'Doomsday',
    headline: 'Everything Dies',
    subline: 'Victor von Doom seizes the collapse and saves only a single spark.',
    accent: '#38d399',
  },
  {
    id: 3,
    start: 4.0,
    end: 6.0,
    label: 'Battleworld',
    headline: 'One World Remains',
    subline: 'Forty shattered realities are stitched together by emerald fire and gold.',
    accent: '#e6c887',
  },
  {
    id: 4,
    start: 6.0,
    end: TOTAL_DURATION,
    label: 'Secret-Warz',
    headline: 'Secret-Warz',
    subline: 'Royal Atlas of Battleworld',
    accent: '#38d399',
  },
];

// Deterministic easing curves inspired by open-mograph motion physics
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeInCubic = (t: number) => t * t * t;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// Damped spring settle (zeta ≈ 0.71, subtle ~4% overshoot)
const springSettle = (t: number) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.exp(-5.4 * t) * Math.cos(7.2 * t);
};

interface Star {
  x: number;
  y: number;
  r: number;
  a: number;
  depth: number;
  tint: string;
}

interface HexTile {
  targetX: number;
  targetY: number;
  startAngle: number;
  startDist: number;
  delay: number;
  radius: number;
  isEmerald: boolean;
  isGold: boolean;
}

interface Spark {
  angle: number;
  speed: number;
  len: number;
  life: number;
  color: string;
}

function makeStars(count: number): Star[] {
  const stars: Star[] = [];
  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    const roll = rand();
    const tint = roll > 0.85 ? '#38d399' : roll > 0.58 ? '#e6c887' : '#dce6f2';
    stars.push({
      x: (rand() - 0.5) * 2.2,
      y: (rand() - 0.5) * 2.2,
      r: 0.6 + rand() * 1.6,
      a: 0.18 + rand() * 0.62,
      depth: 0.3 + rand() * 1.2,
      tint,
    });
  }
  return stars;
}

function makeHexTiles(): HexTile[] {
  // 40 Battleworld realm hexes arranged in concentric honeycomb rings (matching 40 domains!)
  const tiles: HexTile[] = [];
  const hexR = 24;
  const dx = hexR * Math.sqrt(3) * 1.07;
  const dy = hexR * 1.5 * 1.07;
  const coords: Array<{ q: number; r: number }> = [];
  for (let q = -4; q <= 4; q++) {
    for (let r = -3; r <= 3; r++) {
      const s = -q - r;
      if (Math.abs(q) <= 4 && Math.abs(r) <= 3 && Math.abs(s) <= 4) {
        const px = dx * (q + r * 0.5);
        const py = dy * r;
        const d = Math.hypot(px, py);
        if (d <= 198) {
          coords.push({ q, r });
        }
      }
    }
  }
  coords.sort((a, b) => {
    const da = Math.hypot(dx * (a.q + a.r * 0.5), dy * a.r);
    const db = Math.hypot(dx * (b.q + b.r * 0.5), dy * b.r);
    return da - db;
  });
  const selected = coords.slice(0, 40);
  selected.forEach((c, idx) => {
    const tx = dx * (c.q + c.r * 0.5);
    const ty = dy * c.r;
    const dist = Math.hypot(tx, ty);
    const ang = Math.atan2(ty, tx) + ((idx % 3) - 1) * 0.18;
    tiles.push({
      targetX: tx,
      targetY: ty,
      startAngle: ang,
      startDist: 280 + (idx % 7) * 55 + dist * 0.9,
      delay: (idx / 40) * 0.62,
      radius: hexR * (0.94 + ((idx % 3) === 0 ? 0.03 : 0)),
      isEmerald: idx === 0 || idx % 5 === 0,
      isGold: idx % 3 === 1,
    });
  });
  return tiles;
}

function makeSparks(count: number): Spark[] {
  const out: Spark[] = [];
  let s = 4207;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    out.push({
      angle: rand() * Math.PI * 2,
      speed: 90 + rand() * 340,
      len: 10 + rand() * 32,
      life: 0.45 + rand() * 0.65,
      color: rand() > 0.35 ? '#38d399' : '#f1d9a2',
    });
  }
  return out;
}

function traceHex(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawWorldOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  primary: string,
  rim: string,
  coreDark: string,
  crackIntensity: number,
  time: number,
) {
  // Atmospheric corona
  const halo = ctx.createRadialGradient(x, y, r * 0.72, x, y, r * 1.48);
  halo.addColorStop(0, `${rim}44`);
  halo.addColorStop(0.5, `${primary}1c`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.48, 0, Math.PI * 2);
  ctx.fill();

  // Planet body
  const grad = ctx.createRadialGradient(x - r * 0.28, y - r * 0.24, r * 0.1, x, y, r);
  grad.addColorStop(0, primary);
  grad.addColorStop(0.52, coreDark);
  grad.addColorStop(1, '#05070a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  // Subtle latitude grid lines clipped inside orb
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r - 1, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = `${rim}26`;
  ctx.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(x, y + i * r * 0.3, r * 1.05, r * 0.18, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(x + Math.sin(time * 0.35) * r * 0.12, y, r * 0.36, r * 1.05, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Incursion fracture veins
  if (crackIntensity > 0.01) {
    ctx.strokeStyle = `rgba(232, 168, 73, ${(0.25 + crackIntensity * 0.7).toFixed(2)})`;
    ctx.lineWidth = 1.4 + crackIntensity * 1.5;
    for (let k = 0; k < 5; k++) {
      const baseAngle = k * 1.18 + 0.4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(baseAngle) * r * 0.18, y + Math.sin(baseAngle) * r * 0.18);
      for (let step = 1; step <= 4; step++) {
        const rr = r * (0.18 + step * 0.21 * crackIntensity);
        const jitter = Math.sin(k * 7 + step * 4.3 + time * 10) * 0.16;
        ctx.lineTo(x + Math.cos(baseAngle + jitter) * rr, y + Math.sin(baseAngle + jitter) * rr);
      }
      ctx.stroke();
    }
  }
  ctx.restore();

  // Sharp limb rim
  ctx.strokeStyle = `${rim}cc`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function getBeatAt(t: number): 1 | 2 | 3 | 4 {
  if (t < 2.0) return 1;
  if (t < 4.0) return 2;
  if (t < 6.0) return 3;
  return 4;
}

export const IntroOverlay: React.FC<IntroOverlayProps> = ({
  onEnter,
  visible,
  onBeatChange,
}) => {
  const [rendered, setRendered] = useState(visible);
  const [leaving, setLeaving] = useState(false);
  const [activeBeat, setActiveBeat] = useState<1 | 2 | 3 | 4>(1);
  const [progress, setProgress] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedRef = useRef(0);
  const lastBeatRef = useRef<1 | 2 | 3 | 4>(1);
  const reducedMotionRef = useRef(false);
  const starsRef = useRef<Star[]>([]);
  const hexesRef = useRef<HexTile[]>([]);
  const sparksRef = useRef<Spark[]>([]);

  if (starsRef.current.length === 0) {
    starsRef.current = makeStars(140);
    hexesRef.current = makeHexTiles();
    sparksRef.current = makeSparks(48);
  }

  const handleEnter = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    onEnter();
  }, [leaving, onEnter]);

  const jumpToBeat = useCallback(
    (beat: 1 | 2 | 3 | 4) => {
      const target = BEATS[beat - 1];
      elapsedRef.current = beat === 4 ? TOTAL_DURATION : target.start + 0.05;
      lastBeatRef.current = beat;
      setActiveBeat(beat);
      setProgress(clamp01(elapsedRef.current / TOTAL_DURATION));
      onBeatChange?.(beat);
    },
    [onBeatChange],
  );

  // Manage mount/unmount fade transitions when visible toggles (incl. Replay Intro)
  useEffect(() => {
    if (visible) {
      setRendered(true);
      setLeaving(false);
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      reducedMotionRef.current = prefersReduced;
      const startTime = prefersReduced ? TOTAL_DURATION : 0;
      elapsedRef.current = startTime;
      const startBeat = getBeatAt(startTime);
      lastBeatRef.current = startBeat;
      setActiveBeat(startBeat);
      setProgress(clamp01(startTime / TOTAL_DURATION));
      onBeatChange?.(startBeat);
    } else if (rendered) {
      setLeaving(true);
      const timer = window.setTimeout(() => setRendered(false), 580);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [visible, rendered, onBeatChange]);

  // Keyboard shortcuts: Enter / Space / Esc enter or skip cleanly
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        handleEnter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, handleEnter]);

  // Expose deterministic seek helper for visual QA captures
  useEffect(() => {
    if (!visible) return;
    const w = window as unknown as { __INTRO_SEEK__?: (sec: number) => void };
    w.__INTRO_SEEK__ = (sec: number) => {
      const clamped = Math.max(0, Math.min(TOTAL_DURATION, sec));
      elapsedRef.current = clamped;
      const b = getBeatAt(clamped);
      lastBeatRef.current = b;
      setActiveBeat(b);
      setProgress(clamp01(clamped / TOTAL_DURATION));
    };
    return () => {
      delete w.__INTRO_SEEK__;
    };
  }, [visible]);

  // Main 60fps open-mograph Canvas loop
  useEffect(() => {
    if (!rendered || !visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastNow = performance.now();
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (now: number) => {
      const dt = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      if (!reducedMotionRef.current && elapsedRef.current < TOTAL_DURATION + 120) {
        elapsedRef.current += dt;
      }
      const t = elapsedRef.current;
      const clampedT = Math.min(t, TOTAL_DURATION);

      const b = getBeatAt(clampedT);
      if (b !== lastBeatRef.current) {
        lastBeatRef.current = b;
        setActiveBeat(b);
        onBeatChange?.(b);
      }
      if (clampedT <= TOTAL_DURATION) {
        setProgress(clamp01(clampedT / TOTAL_DURATION));
      }

      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w * 0.5;
      const cy = h * 0.46;
      const scaleUnit = Math.min(w, h) / 760;

      // Clear deep void with subtle radial horizon tint
      const bg = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(w, h) * 0.72);
      if (b === 1) {
        bg.addColorStop(0, '#141312');
        bg.addColorStop(0.5, '#090c11');
        bg.addColorStop(1, '#040609');
      } else if (b === 2) {
        bg.addColorStop(0, '#0c231b');
        bg.addColorStop(0.45, '#071112');
        bg.addColorStop(1, '#040609');
      } else {
        bg.addColorStop(0, '#0d1b18');
        bg.addColorStop(0.55, '#070b10');
        bg.addColorStop(1, '#040609');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle parallax starfield
      const driftX = Math.sin(t * 0.14) * 18;
      const driftY = Math.cos(t * 0.11) * 10;
      for (const s of starsRef.current) {
        const sx = cx + s.x * w * 0.55 + driftX * s.depth;
        const sy = cy + s.y * h * 0.55 + driftY * s.depth;
        const twinkle = 0.65 + 0.35 * Math.sin(t * (1.2 + s.depth) + s.x * 11);
        ctx.globalAlpha = s.a * twinkle;
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // ──────────────────────────────────────────────────────────────────
      // BEAT 1 (0.0 – 2.0s): Two Worlds Collide (Final Incursion)
      // ──────────────────────────────────────────────────────────────────
      if (t < 2.25) {
        const p = clamp01(t / 2.0);
        // Subtle 3-frame anticipation dip right before contact (p ~0.92..0.97)
        const approach = easeInCubic(Math.min(p / 0.94, 1));
        const antDip = p > 0.9 && p < 0.97 ? Math.sin(((p - 0.9) / 0.07) * Math.PI) * 16 : 0;
        const fadeOut = t > 2.0 ? 1 - clamp01((t - 2.0) / 0.25) : 1;
        const orbR = Math.max(68, 128 * scaleUnit);
        const startOffset = Math.min(w * 0.36, 420);
        const dist = startOffset * (1 - approach) + orbR * 0.86 + antDip;
        const shake = p > 0.78 ? (p - 0.78) * 18 * Math.sin(t * 68) : 0;

        ctx.save();
        ctx.globalAlpha = fadeOut;

        // Horizontal collision guide axis
        ctx.strokeStyle = `rgba(230, 200, 135, ${(0.08 + p * 0.26).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 8]);
        ctx.beginPath();
        ctx.moveTo(cx - startOffset - orbR, cy);
        ctx.lineTo(cx + startOffset + orbR, cy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Earth-616 (Warm Gold / Amber) left
        drawWorldOrb(
          ctx,
          cx - dist + shake,
          cy,
          orbR,
          '#d9a44a',
          '#f2c97a',
          '#2b2113',
          clamp01((p - 0.35) / 0.65),
          t,
        );

        // Alternate Earth (Cool Silver / Steel Blue) right
        drawWorldOrb(
          ctx,
          cx + dist - shake,
          cy,
          orbR,
          '#6ba7d4',
          '#9dd0f5',
          '#112232',
          clamp01((p - 0.35) / 0.65),
          t + 1.9,
        );

        // Central incursion seam glow as worlds approach
        if (p > 0.55) {
          const seamP = clamp01((p - 0.55) / 0.45);
          const sg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 180 * seamP);
          sg.addColorStop(0, `rgba(255, 240, 200, ${(seamP * 0.7).toFixed(2)})`);
          sg.addColorStop(0.35, `rgba(56, 211, 153, ${(seamP * 0.38).toFixed(2)})`);
          sg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(cx, cy, 180 * seamP, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // ──────────────────────────────────────────────────────────────────
      // BEAT 2 (2.0 – 4.0s): Doomsday (Emerald Fracture & Collapse)
      // ──────────────────────────────────────────────────────────────────
      if (t >= 1.92 && t < 4.18) {
        const p = clamp01((t - 2.0) / 2.0);
        const fadeOut = t > 3.92 ? 1 - clamp01((t - 3.92) / 0.26) : 1;

        ctx.save();
        ctx.globalAlpha = fadeOut;

        // Pre-flash emerald impact wash (first 0.35s)
        if (p < 0.35) {
          const flash = (1 - p / 0.35) * 0.42;
          ctx.fillStyle = `rgba(56, 211, 153, ${flash.toFixed(3)})`;
          ctx.fillRect(0, 0, w, h);
        }

        // Expanding emerald shockwave rings
        const ringR = easeOutExpo(clamp01(p * 1.15)) * Math.max(w, h) * 0.56;
        ctx.strokeStyle = `rgba(56, 211, 153, ${((1 - p) * 0.85).toFixed(2)})`;
        ctx.lineWidth = 2.6 * (1 - p * 0.6);
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Secondary antique gold ring lagging slightly behind (follow-through)
        const goldP = clamp01((p - 0.08) * 1.15);
        const goldR = easeOutExpo(goldP) * Math.max(w, h) * 0.46;
        if (goldP > 0) {
          ctx.strokeStyle = `rgba(230, 200, 135, ${((1 - goldP) * 0.65).toFixed(2)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(cx, cy, goldR, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Vertical Latverian emerald fracture rift splitting the sky
        const riftHeight = h * 0.86 * easeOutExpo(clamp01(p / 0.28));
        const riftCollapse = p > 0.58 ? 1 - easeInCubic((p - 0.58) / 0.42) : 1;
        ctx.strokeStyle = `rgba(74, 222, 156, ${(0.95 * riftCollapse).toFixed(2)})`;
        ctx.lineWidth = Math.max(1.5, 4.5 * riftCollapse);
        ctx.beginPath();
        ctx.moveTo(cx, cy - riftHeight * 0.5 * riftCollapse);
        const segs = 14;
        for (let i = 1; i < segs; i++) {
          const frac = i / segs - 0.5;
          const jitter = Math.sin(i * 5.7 + t * 14) * 14 * riftCollapse;
          ctx.lineTo(cx + jitter, cy + frac * riftHeight * riftCollapse);
        }
        ctx.lineTo(cx, cy + riftHeight * 0.5 * riftCollapse);
        ctx.stroke();

        // Outward emerald/gold energy sparks
        for (const sp of sparksRef.current) {
          const spP = clamp01(p / sp.life);
          if (spP >= 1) continue;
          const d = easeOutExpo(spP) * sp.speed * scaleUnit * (p > 0.62 ? 1 - (p - 0.62) * 1.6 : 1);
          if (d <= 0) continue;
          const sx = cx + Math.cos(sp.angle) * d;
          const sy = cy + Math.sin(sp.angle) * d;
          const ex = cx + Math.cos(sp.angle) * Math.max(0, d - sp.len * (1 - spP));
          const ey = cy + Math.sin(sp.angle) * Math.max(0, d - sp.len * (1 - spP));
          ctx.strokeStyle = sp.color;
          ctx.globalAlpha = fadeOut * (1 - spP) * 0.9;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        }
        ctx.globalAlpha = fadeOut;

        // Hexagonal Doom shield silhouette collapsing inward to a single spark
        const hexScale = p < 0.48
          ? easeOutExpo(p / 0.48) * 1.05
          : 1.05 * (1 - easeInOutCubic((p - 0.48) / 0.52));
        const hexR = Math.max(8, 170 * scaleUnit * hexScale);
        ctx.strokeStyle = `rgba(56, 211, 153, ${(0.85 * Math.min(1, p * 4)).toFixed(2)})`;
        ctx.lineWidth = 2;
        traceHex(ctx, cx, cy, hexR);
        ctx.stroke();
        traceHex(ctx, cx, cy, hexR * 0.78);
        ctx.strokeStyle = 'rgba(230, 200, 135, 0.55)';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Brilliant central surviving spark
        const sparkR = p > 0.55 ? 6 + Math.sin(t * 16) * 2 + (p - 0.55) * 18 : 14 * (1 - p * 0.35);
        const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, sparkR * 4.5);
        core.addColorStop(0, '#f3ede0');
        core.addColorStop(0.28, 'rgba(56, 211, 153, 0.95)');
        core.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(cx, cy, sparkR * 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // ──────────────────────────────────────────────────────────────────
      // BEAT 3 & 4 (3.95s+): 40 Stitched Hexagons Form Battleworld
      // ──────────────────────────────────────────────────────────────────
      if (t >= 3.9) {
        const p3 = clamp01((t - 4.0) / 1.9);
        const p4 = clamp01((t - 5.95) / 1.1);
        const hexScale = Math.max(0.72, Math.min(1.08, scaleUnit * 1.05));
        const backdropDim = 1 - p4 * 0.56;

        ctx.save();
        ctx.translate(cx, cy);

        // Rotating antique-gold armillary rings
        const ringAlpha = easeOutExpo(clamp01(p3 * 1.3)) * (0.58 - p4 * 0.18);
        ctx.save();
        ctx.rotate(t * 0.14);
        ctx.strokeStyle = `rgba(201, 164, 92, ${ringAlpha.toFixed(2)})`;
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.ellipse(0, 0, 265 * hexScale, 96 * hexScale, -0.32, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate(-t * 0.09);
        ctx.strokeStyle = `rgba(56, 211, 153, ${(ringAlpha * 0.72).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 7]);
        ctx.beginPath();
        ctx.ellipse(0, 0, 248 * hexScale, 82 * hexScale, 0.44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Outer circular compass tick ring
        const outerR = 232 * hexScale;
        ctx.strokeStyle = `rgba(201, 164, 92, ${(ringAlpha * 0.65).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, outerR, 0, Math.PI * 2);
        ctx.stroke();

        // 40 stitched hexagon realm tiles settling via damped spring
        for (const tile of hexesRef.current) {
          const localP = clamp01((t - 3.96 - tile.delay) / 0.88);
          if (localP <= 0) continue;
          const s = springSettle(localP);
          const ox = Math.cos(tile.startAngle) * tile.startDist * hexScale;
          const oy = Math.sin(tile.startAngle) * tile.startDist * hexScale;
          const tx = tile.targetX * hexScale;
          const ty = tile.targetY * hexScale;
          const x = ox + (tx - ox) * s;
          const y = oy + (ty - oy) * s;
          const r = tile.radius * hexScale * (0.45 + 0.55 * s);
          const a = clamp01(localP * 2.2) * backdropDim;

          traceHex(ctx, x, y, r);
          ctx.fillStyle = tile.isEmerald
            ? `rgba(20, 74, 56, ${(0.55 * a).toFixed(2)})`
            : tile.isGold
              ? `rgba(42, 34, 20, ${(0.5 * a).toFixed(2)})`
              : `rgba(14, 20, 28, ${(0.62 * a).toFixed(2)})`;
          ctx.fill();

          ctx.strokeStyle = tile.isEmerald
            ? `rgba(56, 211, 153, ${(0.72 * a).toFixed(2)})`
            : `rgba(201, 164, 92, ${(0.62 * a).toFixed(2)})`;
          ctx.lineWidth = localP > 0.85 ? 1.15 : 0.9;
          ctx.stroke();
        }

        // Golden welding arc sweeping across Battleworld perimeter during Beat 3
        if (p3 > 0.15 && p4 < 0.85) {
          const weldAlpha = (1 - p4 * 1.15) * 0.88;
          const startAng = t * 2.2;
          ctx.strokeStyle = `rgba(241, 217, 162, ${Math.max(0, weldAlpha).toFixed(2)})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, outerR, startAng, startAng + 1.1);
          ctx.stroke();
        }

        ctx.restore();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [rendered, visible, onBeatChange]);

  if (!rendered) return null;

  const beatMeta = BEATS[activeBeat - 1];
  const isFinal = activeBeat === 4;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Secret-Warz intro"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#040609] transition-opacity duration-500 ${
        leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Fullscreen 60fps Canvas stage */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />

      {/* Soft edge vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 42%, rgba(4, 6, 9, 0.56) 80%, rgba(4, 6, 9, 0.92) 100%)',
        }}
      />

      <CornerFiligreeSet size={22} color="rgba(201, 164, 92, 0.48)" />

      {/* Top Skip button */}
      <button
        type="button"
        onClick={handleEnter}
        className="fixed top-5 right-5 sm:top-7 sm:right-8 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] uppercase tracking-[0.2em] text-[#bfb49d] hover:text-[#f3ede0] border border-[rgba(201,164,92,0.28)] hover:border-[rgba(230,200,135,0.6)] bg-[rgba(7,10,14,0.68)] transition-colors cursor-pointer"
        style={FONT_MONO}
      >
        Skip
        <ArrowRight className="w-3 h-3" />
      </button>

      {/* Storybeat Overlay / Final Title Card */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-2xl">
        {!isFinal ? (
          <div key={activeBeat} className="animate-atlas-fade-in flex flex-col items-center">
            <span
              className="text-[11px] uppercase tracking-[0.34em] mb-3 px-2.5 py-0.5 border border-[rgba(201,164,92,0.22)] bg-[rgba(5,7,10,0.62)]"
              style={{ ...FONT_MONO, color: beatMeta.accent }}
            >
              {beatMeta.label}
            </span>
            <h1
              className="text-3xl sm:text-5xl md:text-6xl font-semibold uppercase tracking-[0.22em] leading-tight pl-[0.22em]"
              style={{
                ...FONT_DISPLAY,
                color: '#f3ede0',
                textShadow: '0 6px 32px rgba(0, 0, 0, 0.9), 0 0 28px rgba(56, 211, 153, 0.22)',
              }}
            >
              {beatMeta.headline}
            </h1>
            <p
              className="mt-4 text-sm sm:text-base max-w-md leading-relaxed"
              style={{
                ...FONT_UI,
                color: '#d4cab5',
                textShadow: '0 2px 14px rgba(0,0,0,0.9)',
              }}
            >
              {beatMeta.subline}
            </p>
          </div>
        ) : (
          <div className="animate-atlas-fade-in flex flex-col items-center">
            <img
              src="/logo.svg"
              alt="Secret-Warz logo"
              width={92}
              height={92}
              className="w-20 h-20 sm:w-24 sm:h-24 mb-5 drop-shadow-[0_12px_36px_rgba(34,197,139,0.28)]"
            />
            <p
              className="text-[11px] uppercase tracking-[0.34em] mb-2.5"
              style={{ ...FONT_MONO, color: '#38d399' }}
            >
              Battleworld · Interactive 3D Map
            </p>
            <h1
              className="text-4xl sm:text-6xl font-semibold uppercase tracking-[0.24em] leading-none pl-[0.24em]"
              style={{
                ...FONT_DISPLAY,
                color: '#f3ede0',
                textShadow: '0 6px 32px rgba(0, 0, 0, 0.9), 0 0 40px rgba(201, 164, 92, 0.22)',
              }}
            >
              Secret-Warz
            </h1>
            <CompassDivider className="w-64 sm:w-80 my-4" accentColor="#e6c887" />
            <p
              className="text-xl sm:text-2xl italic tracking-[0.06em] mb-3"
              style={{ ...FONT_EDITORIAL, color: '#e6c887' }}
            >
              Royal Atlas of Battleworld
            </p>
            <p
              className="text-xs sm:text-sm max-w-lg leading-relaxed mb-7"
              style={{ ...FONT_UI, color: '#c4baa4' }}
            >
              A 3D map of Battleworld&apos;s 40 domains, 62 characters, and the lead-in from{' '}
              <span className="text-[#f3ede0] whitespace-nowrap">Avengers: Doomsday.</span>
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleEnter}
                className="group relative inline-flex items-center gap-3 px-8 py-3.5 border text-xs sm:text-[13px] font-medium uppercase tracking-[0.24em] transition-all duration-300 hover:scale-[1.02] cursor-pointer"
                style={{
                  ...FONT_DISPLAY,
                  color: '#f3ede0',
                  borderColor: 'rgba(230, 200, 135, 0.72)',
                  background:
                    'linear-gradient(135deg, rgba(31, 157, 109, 0.38) 0%, rgba(14, 19, 26, 0.92) 55%, rgba(201, 164, 92, 0.24) 100%)',
                  boxShadow:
                    '0 12px 32px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(230, 200, 135, 0.36)',
                }}
              >
                <span>Enter the Atlas</span>
                <ArrowRight className="w-4 h-4 text-[#e6c887] transition-transform duration-300 group-hover:translate-x-1" />
              </button>

              <button
                type="button"
                onClick={() => jumpToBeat(1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-3.5 border text-[11px] uppercase tracking-[0.16em] text-[#bfb49d] hover:text-[#f3ede0] hover:border-[rgba(230,200,135,0.5)] border-[rgba(201,164,92,0.24)] bg-[rgba(7,10,14,0.62)] transition-colors cursor-pointer"
                style={FONT_MONO}
                title="Replay intro"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Replay
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom 4-beat progress scrubber */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2.5 px-4 w-full max-w-md">
        <div className="flex items-center gap-2 w-full">
          {BEATS.map((beat) => {
            const active = activeBeat === beat.id;
            const past = activeBeat > beat.id;
            const fill = past
              ? 100
              : active
                ? clamp01((progress * TOTAL_DURATION - beat.start) / (beat.end - beat.start)) * 100
                : 0;
            return (
              <button
                key={beat.id}
                type="button"
                onClick={() => jumpToBeat(beat.id)}
                title={`Jump to ${beat.label}`}
                aria-label={`Jump to ${beat.label}`}
                className="group relative flex-1 py-2 cursor-pointer"
              >
                <div className="h-[2px] w-full bg-[rgba(201,164,92,0.2)] overflow-hidden">
                  <div
                    className="h-full transition-[width] duration-75"
                    style={{
                      width: `${fill}%`,
                      backgroundColor: beat.accent,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
        <p className="text-[10px] uppercase tracking-[0.22em] text-[#8d96a3]" style={FONT_MONO}>
          {isFinal ? 'Press Enter or click to explore' : 'Press Space or Esc to skip'}
        </p>
      </div>
    </div>
  );
};
