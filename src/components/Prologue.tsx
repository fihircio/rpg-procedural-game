import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PROLOGUE_PANELS } from '../game/story';
import type { ProloguePanel } from '../game/story';

export interface PrologueProps {
  open: boolean;
  /** Called when the player finishes the last panel or presses Skip. */
  onClose: () => void;
  /** Called once when the player reaches the end (not on skip) — optional. */
  onFinished?: () => void;
  /** Which panels to show; defaults to the whole prologue. */
  panels?: ProloguePanel[];
  /** Label of the primary button on the last panel; defaults to "Begin". */
  finishLabel?: string;
}

/* -------------------------------------------------------------------------- */
/*  Cinematic CSS (scoped under .xg-prologue; reduced-motion aware)           */
/* -------------------------------------------------------------------------- */

const PROLOGUE_CSS = `
.xg-main { scrollbar-width: none; -ms-overflow-style: none; }
.xg-main::-webkit-scrollbar { display: none; }

.xg-panel { animation: xg-panel-forward 620ms cubic-bezier(0.22, 0.61, 0.36, 1) both; }
.xg-panel[data-dir='back'] { animation-name: xg-panel-back; }
@keyframes xg-panel-forward {
  from { opacity: 0; transform: translate3d(18px, 6px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes xg-panel-back {
  from { opacity: 0; transform: translate3d(-18px, 6px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

.xg-ambient { animation: xg-fade 900ms ease-out both; }
@keyframes xg-fade { from { opacity: 0; } to { opacity: 1; } }

.xg-rise { animation: xg-rise 640ms cubic-bezier(0.22, 0.61, 0.36, 1) both; }
@keyframes xg-rise {
  from { opacity: 0; transform: translate3d(0, 14px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

.xg-motif { animation: xg-motif 860ms cubic-bezier(0.22, 0.61, 0.36, 1) 90ms both; }
@keyframes xg-motif {
  from { opacity: 0; transform: translate3d(0, 16px, 0) scale(0.982); }
  to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}

.xg-rule { animation: xg-rule 900ms cubic-bezier(0.22, 0.61, 0.36, 1) 240ms both; }
@keyframes xg-rule {
  from { transform: scaleX(0); opacity: 0; }
  to { transform: scaleX(1); opacity: 1; }
}

.xg-twinkle { animation: xg-twinkle 3.6s ease-in-out infinite; }
@keyframes xg-twinkle { 0%, 100% { opacity: 0.25; } 50% { opacity: 0.95; } }

.xg-pulse { animation: xg-pulse 4.4s ease-in-out infinite; }
@keyframes xg-pulse { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }

.xg-blink { animation: xg-blink 2.8s steps(1, end) infinite; }
@keyframes xg-blink { 0%, 60%, 100% { opacity: 0.3; } 66%, 86% { opacity: 1; } }

.xg-alarm { animation: xg-alarm 1.9s ease-in-out infinite; }
@keyframes xg-alarm { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.95; } }

.xg-bubble { animation: xg-bubble 5s ease-in infinite both; }
@keyframes xg-bubble {
  0% { opacity: 0; transform: translateY(0); }
  16% { opacity: 0.65; }
  100% { opacity: 0; transform: translateY(-58px); }
}

@media (prefers-reduced-motion: reduce) {
  .xg-prologue *,
  .xg-prologue *::before,
  .xg-prologue *::after {
    animation: none !important;
    transition: none !important;
  }
}
`;

/* -------------------------------------------------------------------------- */
/*  Art direction lookup tables                                                */
/* -------------------------------------------------------------------------- */

type ArtKey = ProloguePanel['art'];

const AMBIENT: Record<ArtKey, string> = {
  site: 'radial-gradient(52% 62% at 74% 40%, rgba(34, 211, 238, 0.10), transparent 68%), radial-gradient(46% 52% at 10% 92%, rgba(251, 191, 36, 0.08), transparent 72%)',
  dodo: 'radial-gradient(46% 60% at 76% 44%, rgba(34, 211, 238, 0.12), transparent 68%), radial-gradient(34% 40% at 12% 84%, rgba(251, 191, 36, 0.07), transparent 72%)',
  trial:
    'radial-gradient(48% 62% at 70% 42%, rgba(34, 211, 238, 0.12), transparent 68%), radial-gradient(34% 38% at 88% 10%, rgba(248, 113, 113, 0.09), transparent 70%)',
  tongues:
    'radial-gradient(40% 50% at 80% 24%, rgba(251, 146, 60, 0.10), transparent 70%), radial-gradient(42% 52% at 80% 58%, rgba(103, 232, 249, 0.09), transparent 70%), radial-gradient(40% 46% at 74% 86%, rgba(167, 139, 250, 0.10), transparent 72%)',
  breach:
    'radial-gradient(56% 70% at 74% 38%, rgba(248, 113, 113, 0.16), transparent 66%), radial-gradient(44% 52% at 10% 92%, rgba(248, 113, 113, 0.08), transparent 72%)',
  clutch:
    'radial-gradient(50% 58% at 68% 58%, rgba(251, 191, 36, 0.13), transparent 66%), radial-gradient(54% 62% at 14% 18%, rgba(34, 211, 238, 0.10), transparent 70%)',
};

const MOTIF_GLOW: Record<ArtKey, string> = {
  site: 'radial-gradient(58% 58% at 58% 58%, rgba(251, 191, 36, 0.10), transparent 70%)',
  dodo: 'radial-gradient(58% 58% at 66% 54%, rgba(34, 211, 238, 0.12), transparent 70%)',
  trial: 'radial-gradient(58% 58% at 60% 54%, rgba(34, 211, 238, 0.12), transparent 70%)',
  tongues:
    'radial-gradient(52% 52% at 72% 38%, rgba(251, 146, 60, 0.13), transparent 70%), radial-gradient(52% 52% at 70% 66%, rgba(103, 232, 249, 0.10), transparent 70%), radial-gradient(52% 52% at 62% 88%, rgba(167, 139, 250, 0.13), transparent 72%)',
  breach: 'radial-gradient(62% 62% at 60% 50%, rgba(248, 113, 113, 0.16), transparent 70%)',
  clutch: 'radial-gradient(58% 58% at 56% 66%, rgba(251, 191, 36, 0.14), transparent 68%)',
};

const PANEL_CAPTIONS: Record<string, string> = {
  site: 'Site-501 · west wing, night',
  dodo: 'Trial 14 · specimen tank',
  tongues: 'The reaction · three lineages',
  breach: 'Tube 03 · catastrophic failure',
  clutch: 'The clearing · two days later',
  begin: 'The clearing · the last egg',
};

/* -------------------------------------------------------------------------- */
/*  Shared illustration helpers                                                */
/* -------------------------------------------------------------------------- */

interface Fly {
  x: number;
  y: number;
  r: number;
  color: string;
  delay: string;
}

const Flies: React.FC<{ flies: Fly[] }> = ({ flies }) => (
  <g>
    {flies.map((fly, i) => (
      <g key={i} className="xg-twinkle" style={{ animationDelay: fly.delay }}>
        <circle cx={fly.x} cy={fly.y} r={fly.r * 4.5} fill={fly.color} opacity="0.14" />
        <circle cx={fly.x} cy={fly.y} r={fly.r} fill={fly.color} />
      </g>
    ))}
  </g>
);

interface FernSpec {
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  pairs: number;
  leafLen: number;
}

/** Builds a stylised fern frond: a quadratic spine with paired pinnae. */
function buildFern({ x0, y0, cx, cy, x1, y1, pairs, leafLen }: FernSpec): {
  spine: string;
  leaves: string[];
} {
  const point = (t: number) => ({
    x: (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1,
    y: (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1,
  });
  const tangent = (t: number) => {
    const dx = 2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx);
    const dy = 2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy);
    const length = Math.hypot(dx, dy) || 1;
    return { x: dx / length, y: dy / length };
  };

  const leaves: string[] = [];
  for (let i = 1; i <= pairs; i += 1) {
    const t = i / (pairs + 1);
    const p = point(t);
    const tan = tangent(t);
    const nx = -tan.y;
    const ny = tan.x;
    const size = leafLen * Math.sin(Math.PI * Math.pow(t, 0.72));
    for (const side of [-1, 1]) {
      const tipX = p.x + nx * size * side + tan.x * size * 0.5;
      const tipY = p.y + ny * size * side + tan.y * size * 0.5;
      const vx = tipX - p.x;
      const vy = tipY - p.y;
      const c1x = p.x + vx * 0.42 - vy * 0.16;
      const c1y = p.y + vy * 0.42 + vx * 0.16;
      const c2x = p.x + vx * 0.42 + vy * 0.16;
      const c2y = p.y + vy * 0.42 - vx * 0.16;
      leaves.push(
        `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} Q ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)} Z`
      );
    }
  }

  return { spine: `M ${x0} ${y0} Q ${cx} ${cy} ${x1} ${y1}`, leaves };
}

const Fern: React.FC<{ frond: ReturnType<typeof buildFern>; fill: string; spine?: string }> = ({
  frond,
  fill,
  spine = '#2f5c45',
}) => (
  <g>
    {frond.leaves.map((d, i) => (
      <path key={i} d={d} fill={fill} />
    ))}
    <path d={frond.spine} fill="none" stroke={spine} strokeOpacity="0.32" strokeWidth="1.8" strokeLinecap="round" />
  </g>
);

/* -------------------------------------------------------------------------- */
/*  01 · SITE — a low lab in the trees, one lit window, a fence line           */
/* -------------------------------------------------------------------------- */

const SITE_FENCE: Array<{ x: number; top: number }> = [
  { x: 26, top: 384 },
  { x: 104, top: 389 },
  { x: 182, top: 382 },
  { x: 260, top: 387 },
  { x: 338, top: 384 },
  { x: 416, top: 390 },
  { x: 494, top: 383 },
  { x: 572, top: 386 },
];

const SITE_FLIES: Fly[] = [
  { x: 148, y: 352, r: 1.7, color: '#fde047', delay: '0s' },
  { x: 458, y: 344, r: 1.5, color: '#fde047', delay: '0.9s' },
  { x: 520, y: 412, r: 1.4, color: '#67e8f9', delay: '1.7s' },
  { x: 86, y: 328, r: 1.2, color: '#fde047', delay: '2.4s' },
  { x: 404, y: 300, r: 1.1, color: '#67e8f9', delay: '1.2s' },
  { x: 356, y: 418, r: 1.1, color: '#fde047', delay: '2.9s' },
];

const SiteArt: React.FC = () => (
  <svg viewBox="0 0 600 480" className="h-auto w-full" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="xg-site-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#04110c" />
        <stop offset="52%" stopColor="#0b211a" />
        <stop offset="82%" stopColor="#16382d" />
        <stop offset="100%" stopColor="#0b1b15" />
      </linearGradient>
      <radialGradient id="xg-site-moon" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#d7f5e6" stopOpacity="0.5" />
        <stop offset="100%" stopColor="#d7f5e6" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="xg-site-mist" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#9ad9c2" stopOpacity="0" />
        <stop offset="55%" stopColor="#9ad9c2" stopOpacity="0.12" />
        <stop offset="100%" stopColor="#9ad9c2" stopOpacity="0" />
      </linearGradient>
      <radialGradient id="xg-site-window" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#fde047" stopOpacity="0.55" />
        <stop offset="55%" stopColor="#fbbf24" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="xg-site-window-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fff7cc" />
        <stop offset="55%" stopColor="#fde047" />
        <stop offset="100%" stopColor="#f59e0b" />
      </linearGradient>
      <linearGradient id="xg-site-ground" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#081712" />
        <stop offset="100%" stopColor="#030a07" />
      </linearGradient>
      <filter id="xg-site-soft" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="5" />
      </filter>
    </defs>

    <rect width="600" height="480" fill="url(#xg-site-sky)" />

    {/* moon + stars */}
    <circle cx="470" cy="82" r="86" fill="url(#xg-site-moon)" />
    <circle cx="470" cy="82" r="27" fill="#d7f5e6" opacity="0.16" />
    <g fill="#d7f5e6">
      <circle cx="42" cy="58" r="1" opacity="0.5" />
      <circle cx="96" cy="38" r="0.8" opacity="0.4" />
      <circle cx="156" cy="92" r="1.1" opacity="0.55" />
      <circle cx="212" cy="48" r="0.7" opacity="0.35" />
      <circle cx="278" cy="112" r="0.9" opacity="0.45" />
      <circle cx="332" cy="36" r="1" opacity="0.5" />
      <circle cx="400" cy="118" r="0.7" opacity="0.3" />
      <circle cx="548" cy="52" r="1" opacity="0.45" />
      <circle cx="584" cy="146" r="0.8" opacity="0.35" />
      <circle cx="132" cy="152" r="0.6" opacity="0.3" />
      <circle cx="366" cy="148" r="0.7" opacity="0.3" />
      <circle cx="250" cy="26" r="0.8" opacity="0.4" />
    </g>

    {/* mist band above the tree line */}
    <rect x="0" y="300" width="600" height="100" fill="url(#xg-site-mist)" />

    {/* distant canopy ridges */}
    <path
      d="M 0 318 C 28 300 58 296 86 306 C 112 284 150 280 180 298 C 212 274 250 272 282 292 C 318 266 360 268 392 290 C 426 270 466 274 500 292 C 534 278 570 284 600 298 L 600 480 L 0 480 Z"
      fill="#0a1d17"
      opacity="0.92"
    />
    <path
      d="M 0 348 C 42 330 80 332 116 344 C 156 322 206 322 244 342 C 288 322 336 322 372 340 C 414 324 462 326 500 342 C 540 330 574 334 600 344 L 600 480 L 0 480 Z"
      fill="#07140f"
    />

    {/* framing jungle: top-left canopy + trunk */}
    <g fill="#04100c">
      <ellipse cx="30" cy="36" rx="86" ry="50" />
      <ellipse cx="126" cy="22" rx="62" ry="36" />
      <ellipse cx="4" cy="102" rx="56" ry="42" />
      <ellipse cx="82" cy="88" rx="48" ry="30" />
      <ellipse cx="154" cy="64" rx="36" ry="24" />
      {/* foliage along the left branch */}
      <ellipse cx="126" cy="234" rx="28" ry="13" />
      <ellipse cx="150" cy="244" rx="24" ry="12" />
      <ellipse cx="110" cy="248" rx="22" ry="11" />
      <ellipse cx="138" cy="258" rx="22" ry="10" />
      <ellipse cx="164" cy="260" rx="16" ry="8" />
      <path d="M 158 236 C 178 226 192 214 198 202 C 184 206 166 218 152 230 Z" />
      <path d="M 92 248 C 78 238 66 224 62 210 C 74 214 88 226 100 240 Z" />
    </g>
    <path d="M 22 480 L 26 252 C 28 208 18 172 2 146 L 22 138 C 42 168 52 208 50 250 L 58 480 Z" fill="#05110c" />
    <path d="M 40 288 C 72 262 102 250 134 246" fill="none" stroke="#05110c" strokeWidth="10" strokeLinecap="round" />

    {/* framing jungle: top-right canopy + trunk */}
    <g fill="#04100c">
      <ellipse cx="572" cy="30" rx="76" ry="44" />
      <ellipse cx="506" cy="20" rx="46" ry="28" />
      <ellipse cx="600" cy="98" rx="46" ry="38" />
      <ellipse cx="524" cy="74" rx="36" ry="24" />
      {/* foliage along the right branch */}
      <ellipse cx="486" cy="218" rx="26" ry="12" />
      <ellipse cx="462" cy="228" rx="22" ry="11" />
      <ellipse cx="502" cy="238" rx="22" ry="10" />
      <ellipse cx="476" cy="248" rx="20" ry="9" />
      <ellipse cx="452" cy="244" rx="16" ry="8" />
      <path d="M 458 218 C 440 208 424 198 418 186 C 434 190 450 200 466 212 Z" />
      <path d="M 500 244 C 516 238 532 228 540 216 C 526 218 510 228 494 238 Z" />
    </g>
    <path d="M 566 480 L 560 230 C 558 186 572 150 590 124 L 604 132 C 588 156 580 196 582 238 L 588 480 Z" fill="#05110c" />
    <path d="M 574 262 C 542 238 512 228 480 228" fill="none" stroke="#05110c" strokeWidth="8" strokeLinecap="round" />

    {/* hanging vines */}
    <g fill="none" stroke="#0a1e17" strokeWidth="1.6" strokeLinecap="round">
      <path d="M 118 0 C 112 46 126 82 118 124 C 112 156 122 178 116 200" />
      <path d="M 330 0 C 338 46 326 82 338 124 C 344 150 338 168 344 188" />
      <ellipse cx="121" cy="164" rx="6" ry="3" fill="#0a1e17" stroke="none" transform="rotate(-32 121 164)" />
      <ellipse cx="336" cy="158" rx="6" ry="3" fill="#0a1e17" stroke="none" transform="rotate(28 336 158)" />
    </g>

    {/* the lab building */}
    <g>
      <path
        d="M 212 386 L 212 330 L 256 330 L 256 312 L 262 312 L 262 300 L 344 300 L 344 314 L 352 314 L 352 334 L 398 334 L 398 386 Z"
        fill="#07130f"
        stroke="#1f4537"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M 262 300 L 344 300" stroke="#3a6b57" strokeWidth="1.2" opacity="0.7" />
      <path d="M 212 330 L 256 330 M 256 312 L 262 312" stroke="#3a6b57" strokeWidth="1" opacity="0.45" />

      {/* roof vent + dish + antenna with beacon */}
      <rect x="274" y="288" width="14" height="12" rx="1" fill="#07130f" stroke="#1f4537" />
      <rect x="300" y="284" width="22" height="16" rx="1" fill="#0a1a14" stroke="#1f4537" />
      <path d="M 352 300 L 352 232" stroke="#0c211a" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M 342 254 L 362 254 M 345 266 L 359 266" stroke="#0c211a" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="352" cy="230" r="9" fill="#f87171" opacity="0.2" filter="url(#xg-site-soft)" className="xg-blink" />
      <circle cx="352" cy="230" r="2.6" fill="#f87171" className="xg-blink" />
      <g transform="translate(238 300)">
        <path d="M 0 0 L 0 -18" stroke="#0c211a" strokeWidth="2" />
        <path d="M -14 -26 C -10 -12 10 -12 14 -26" fill="none" stroke="#1f4537" strokeWidth="2" />
        <path d="M 0 -18 L 4 -28" stroke="#1f4537" strokeWidth="1.4" />
      </g>

      {/* dark windows */}
      <rect x="226" y="342" width="24" height="16" rx="1" fill="#08130f" stroke="#21483a" />
      <rect x="362" y="344" width="22" height="14" rx="1" fill="#08130f" stroke="#21483a" />
      <rect x="270" y="356" width="16" height="30" rx="1" fill="#060f0c" stroke="#1c3d31" />

      {/* the one lit window */}
      <circle cx="316" cy="345" r="66" fill="url(#xg-site-window)" />
      <rect x="294" y="334" width="44" height="22" rx="1.5" fill="url(#xg-site-window-fill)" />
      <path d="M 316 334 L 316 356 M 294 345 L 338 345" stroke="#8a4b0b" strokeOpacity="0.55" strokeWidth="1.4" />
      <rect x="292" y="332" width="48" height="26" rx="2" fill="none" stroke="#3a2a12" strokeWidth="1.2" />
      <ellipse cx="316" cy="388" rx="74" ry="9" fill="#fbbf24" opacity="0.12" />
    </g>

    {/* ground + fence line */}
    <path
      d="M 0 392 C 96 380 170 388 250 384 C 340 380 430 388 520 382 C 552 380 580 382 600 384 L 600 480 L 0 480 Z"
      fill="url(#xg-site-ground)"
    />
    <g fill="none" stroke="#315c49" strokeWidth="1.2" opacity="0.5">
      <path d="M 0 396 Q 150 410 300 396 T 600 394" />
      <path d="M 0 410 Q 150 424 300 410 T 600 408" />
      <path d="M 0 424 Q 150 438 300 424 T 600 422" />
    </g>
    {SITE_FENCE.map((post) => (
      <g key={post.x}>
        <rect x={post.x - 2.5} y={post.top} width="5" height={436 - post.top} rx="1.5" fill="#04100c" />
        <path d={`M ${post.x - 3} ${post.top} L ${post.x + 3} ${post.top}`} stroke="#3a6b57" strokeWidth="1" opacity="0.5" />
      </g>
    ))}

    {/* foreground foliage */}
    <g fill="#030c08">
      <path d="M 0 480 L 0 438 C 26 448 52 462 74 480 Z" />
      <path d="M 24 480 C 40 448 66 432 104 426 C 82 446 66 462 60 480 Z" />
      <path d="M 600 480 L 600 436 C 572 448 548 462 530 480 Z" />
      <path d="M 578 480 C 560 448 534 432 498 428 C 520 446 538 464 544 480 Z" />
      <path d="M 118 480 C 122 462 132 450 148 442 C 142 458 138 470 138 480 Z" />
      <path d="M 470 480 C 466 462 456 450 440 442 C 446 458 450 470 450 480 Z" />
    </g>

    <Flies flies={SITE_FLIES} />
  </svg>
);

/* -------------------------------------------------------------------------- */
/*  02 · DODO — a projected bird silhouette, a bubbling tank, a sample vial    */
/* -------------------------------------------------------------------------- */

const DODO_BUBBLES: Array<{ cx: number; cy: number; r: number; delay: string }> = [
  { cx: 430, cy: 336, r: 4, delay: '0s' },
  { cx: 450, cy: 310, r: 3, delay: '1.4s' },
  { cx: 488, cy: 342, r: 5, delay: '2.2s' },
  { cx: 476, cy: 300, r: 2.4, delay: '3.1s' },
];

const DodoArt: React.FC = () => (
  <svg viewBox="0 0 600 480" className="h-auto w-full" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="xg-dodo-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#04100d" />
        <stop offset="48%" stopColor="#081c18" />
        <stop offset="100%" stopColor="#030c09" />
      </linearGradient>
      <radialGradient id="xg-dodo-spot" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="xg-dodo-floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#0a1b17" />
        <stop offset="100%" stopColor="#020806" />
      </linearGradient>
      <linearGradient id="xg-dodo-glass" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#0e2c27" stopOpacity="0.92" />
        <stop offset="50%" stopColor="#0a211d" stopOpacity="0.78" />
        <stop offset="100%" stopColor="#0e2c27" stopOpacity="0.92" />
      </linearGradient>
      <linearGradient id="xg-dodo-liquid" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#17615c" />
        <stop offset="45%" stopColor="#0d3f3d" />
        <stop offset="100%" stopColor="#062221" />
      </linearGradient>
      <radialGradient id="xg-dodo-amber" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.42" />
        <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="xg-dodo-core" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fff3c4" />
        <stop offset="55%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#f97316" />
      </linearGradient>
      <filter id="xg-dodo-soft" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="5" />
      </filter>
    </defs>

    <rect width="600" height="480" fill="url(#xg-dodo-bg)" />
    <ellipse cx="450" cy="200" rx="240" ry="200" fill="url(#xg-dodo-spot)" />

    {/* lab wall seams */}
    <g stroke="#67e8f9" strokeOpacity="0.06" strokeWidth="1">
      <path d="M 360 36 L 360 414" />
      <path d="M 560 36 L 560 414" />
      <path d="M 300 62 L 600 62" />
    </g>

    {/* floor */}
    <path d="M 0 412 L 600 412 L 600 480 L 0 480 Z" fill="url(#xg-dodo-floor)" />
    <path d="M 0 412 L 600 412" stroke="#2c5a49" strokeOpacity="0.4" strokeWidth="1" />

    {/* target-morphology projection ring behind the bird */}
    <g fill="none">
      <circle cx="196" cy="262" r="142" stroke="#67e8f9" strokeOpacity="0.22" strokeWidth="1" strokeDasharray="2 8" />
      <circle cx="196" cy="262" r="126" stroke="#fbbf24" strokeOpacity="0.28" strokeWidth="1" strokeDasharray="1 6" />
      <path
        d="M 62 262 L 78 262 M 314 262 L 330 262 M 196 128 L 196 144 M 196 380 L 196 396"
        stroke="#67e8f9"
        strokeOpacity="0.45"
        strokeWidth="1"
      />
      <path
        d="M 74 160 L 86 172 M 306 352 L 318 364 M 74 364 L 86 352 M 306 172 L 318 160"
        stroke="#67e8f9"
        strokeOpacity="0.32"
        strokeWidth="1"
      />
    </g>

    <ellipse cx="200" cy="410" rx="108" ry="12" fill="#000" opacity="0.55" />

    {/* the dodo they expected */}
    <g>
      {/* tail plumes */}
      <path
        d="M 142 240 C 116 224 98 200 94 170 C 112 178 132 198 150 220 Z"
        fill="#04100c"
        stroke="#2f6a5b"
        strokeOpacity="0.5"
        strokeWidth="1.1"
      />
      <path
        d="M 134 262 C 106 252 84 234 74 210 C 94 212 116 226 138 244 Z"
        fill="#04100c"
        stroke="#2f6a5b"
        strokeOpacity="0.5"
        strokeWidth="1.1"
      />
      <path
        d="M 132 286 C 104 290 78 284 60 268 C 82 260 110 262 134 268 Z"
        fill="#04100c"
        stroke="#2f6a5b"
        strokeOpacity="0.5"
        strokeWidth="1.1"
      />

      {/* legs + toes */}
      <g stroke="#07130f" strokeWidth="10" strokeLinecap="round" fill="none">
        <path d="M 178 358 L 176 400" />
        <path d="M 222 356 L 226 396" />
      </g>
      <g stroke="#0a1a15" strokeWidth="5.5" strokeLinecap="round" fill="none">
        <path d="M 176 401 L 156 409 M 176 401 L 192 411 M 176 401 L 176 414" />
        <path d="M 226 397 L 208 407 M 226 397 L 242 405 M 226 397 L 230 412" />
      </g>

      {/* body, neck, head and hooked beak */}
      <path
        d="M 128 300 C 118 268 128 232 158 212 C 178 199 198 196 212 190 C 214 172 220 154 234 142 C 248 130 270 126 286 134 C 300 141 306 156 302 170 C 300 178 304 182 314 184 L 338 190 C 334 202 326 212 314 218 C 306 224 296 226 286 224 C 278 232 270 244 266 258 C 262 280 266 306 258 330 C 248 358 220 372 190 370 C 160 368 136 344 128 300 Z"
        fill="#04100c"
        stroke="#3b7d6b"
        strokeOpacity="0.55"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* wing */}
      <path
        d="M 162 278 C 182 256 216 252 240 266 C 238 292 216 314 188 322 C 170 318 156 302 162 278 Z"
        fill="#081812"
        stroke="#356f5f"
        strokeOpacity="0.5"
        strokeWidth="1.1"
      />
      <path
        d="M 180 286 C 196 280 214 282 228 290 M 176 300 C 192 296 206 298 216 306"
        stroke="#2f6152"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        fill="none"
      />
      {/* teal rim light along the back, amber along the beak */}
      <path
        d="M 160 214 C 180 201 198 197 212 191 C 214 173 220 155 234 143 C 247 132 267 127 283 134"
        fill="none"
        stroke="#67e8f9"
        strokeOpacity="0.5"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M 302 172 L 334 189" fill="none" stroke="#fbbf24" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
      {/* eye */}
      <circle cx="284" cy="158" r="3.4" fill="#fbbf24" />
      <circle cx="285" cy="157" r="1.1" fill="#fffbe6" />
    </g>

    {/* bubbling specimen tank */}
    <g>
      <path
        d="M 462 92 C 462 62 432 46 396 40 C 356 34 334 24 320 8"
        fill="none"
        stroke="#1e4538"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M 462 92 C 462 62 432 46 396 40 C 356 34 334 24 320 8"
        fill="none"
        stroke="#67e8f9"
        strokeOpacity="0.18"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* lid */}
      <rect x="396" y="92" width="132" height="24" rx="8" fill="#0b1c17" stroke="#2f5d4b" strokeWidth="1.4" />
      <path d="M 436 92 C 436 74 488 74 488 92" fill="none" stroke="#2f5d4b" strokeWidth="4" strokeLinecap="round" />
      <circle cx="410" cy="104" r="2" fill="#3f7661" />
      <circle cx="514" cy="104" r="2" fill="#3f7661" />

      {/* glass body */}
      <rect
        x="402"
        y="114"
        width="120"
        height="286"
        rx="24"
        fill="url(#xg-dodo-glass)"
        stroke="#67e8f9"
        strokeOpacity="0.4"
        strokeWidth="1.4"
      />
      {/* liquid */}
      <path
        d="M 408 186 C 420 180 432 180 442 184 C 454 188 470 188 482 183 C 494 178 504 180 516 186 L 516 378 C 516 390 506 398 494 398 L 430 398 C 418 398 408 390 408 378 Z"
        fill="url(#xg-dodo-liquid)"
      />
      <ellipse cx="462" cy="186" rx="54" ry="8" fill="#67e8f9" fillOpacity="0.16" stroke="#67e8f9" strokeOpacity="0.3" strokeWidth="1" />

      {/* the tank clouded */}
      <path
        d="M 424 344 C 408 322 412 292 434 274 C 430 248 450 226 474 232 C 490 218 512 236 508 258 C 524 274 518 302 498 312 C 492 334 462 344 444 336 C 436 346 428 348 424 344 Z"
        fill="#04120f"
        fillOpacity="0.92"
      />
      <path
        d="M 442 286 C 448 270 466 264 478 274 C 488 282 486 296 474 302 M 456 318 C 468 312 484 314 494 322"
        fill="none"
        stroke="#17453c"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.8"
      />

      {/* bubbles */}
      <g fill="none" stroke="#bdf3ff">
        {DODO_BUBBLES.map((bubble, i) => (
          <circle key={i} cx={bubble.cx} cy={bubble.cy} r={bubble.r} strokeOpacity="0.5" className="xg-bubble" style={{ animationDelay: bubble.delay }} />
        ))}
        <circle cx="438" cy="262" r="2.5" strokeOpacity="0.4" />
        <circle cx="496" cy="272" r="3.5" strokeOpacity="0.45" />
        <circle cx="472" cy="222" r="2.2" strokeOpacity="0.35" />
        <circle cx="420" cy="212" r="2" strokeOpacity="0.3" />
        <circle cx="500" cy="200" r="1.8" strokeOpacity="0.3" />
      </g>

      {/* glass highlights + condensation */}
      <path
        d="M 414 136 C 409 196 409 292 414 358"
        fill="none"
        stroke="#e0fbff"
        strokeOpacity="0.18"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M 508 150 C 511 190 512 230 511 266"
        fill="none"
        stroke="#e0fbff"
        strokeOpacity="0.08"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g fill="#e0fbff" opacity="0.28">
        <circle cx="470" cy="160" r="1.4" />
        <circle cx="486" cy="172" r="1" />
        <circle cx="458" cy="148" r="1" />
        <circle cx="446" cy="196" r="1.2" />
        <circle cx="480" cy="214" r="1" />
      </g>

      {/* base */}
      <rect x="388" y="396" width="148" height="28" rx="9" fill="#0b1c17" stroke="#2f5d4b" strokeWidth="1.4" />
      <circle cx="408" cy="410" r="2.8" fill="#fbbf24" />
      <circle cx="421" cy="410" r="2.8" fill="#67e8f9" />
      <rect x="472" y="404" width="46" height="12" rx="2" fill="#07130f" stroke="#2f5d4b" strokeOpacity="0.7" />
      <path d="M 478 410 L 512 410" stroke="#67e8f9" strokeOpacity="0.35" strokeWidth="1" />
    </g>

    {/* sample vial in the foreground */}
    <g>
      <ellipse cx="82" cy="392" rx="64" ry="60" fill="url(#xg-dodo-amber)" />
      <rect x="68" y="330" width="32" height="98" rx="15" fill="#081b17" fillOpacity="0.9" stroke="#8fe9f5" strokeOpacity="0.45" strokeWidth="1.3" />
      <rect x="72" y="366" width="24" height="58" rx="11" fill="#fbbf24" fillOpacity="0.12" />
      <path d="M 84 372 L 96 384 L 92 400 L 82 410 L 72 398 L 74 382 Z" fill="url(#xg-dodo-core)" />
      <path d="M 84 374 L 84 408 M 76 386 L 92 392" stroke="#fff7d6" strokeOpacity="0.5" strokeWidth="1" fill="none" />
      <rect x="64" y="320" width="40" height="14" rx="4" fill="#17362b" stroke="#2f5d4b" strokeWidth="1.2" />
      <rect x="76" y="312" width="16" height="9" rx="2.5" fill="#17362b" stroke="#2f5d4b" strokeWidth="1.2" />
      <rect x="72" y="344" width="24" height="12" rx="2" fill="#fde68a" fillOpacity="0.18" />
      <path d="M 76 348 L 92 348 M 76 352 L 88 352" stroke="#fde68a" strokeOpacity="0.5" strokeWidth="1.1" />
      <circle cx="84" cy="388" r="22" fill="url(#xg-dodo-amber)" className="xg-pulse" />
      <ellipse cx="84" cy="434" rx="42" ry="6" fill="#fbbf24" opacity="0.08" />
    </g>

    {/* floor reflections + drifting dust */}
    <ellipse cx="462" cy="430" rx="94" ry="8" fill="#22d3ee" opacity="0.06" />
    <g fill="#bdf3ff">
      <circle cx="352" cy="128" r="1.4" opacity="0.4" className="xg-twinkle" />
      <circle cx="372" cy="208" r="1.1" opacity="0.35" className="xg-twinkle" style={{ animationDelay: '1.1s' }} />
      <circle cx="330" cy="302" r="1.3" opacity="0.35" className="xg-twinkle" style={{ animationDelay: '2s' }} />
      <circle cx="128" cy="240" r="1.2" opacity="0.3" className="xg-twinkle" style={{ animationDelay: '0.6s' }} />
    </g>
  </svg>
);

/* -------------------------------------------------------------------------- */
/*  03 · TRIAL — containment tank, a dark shape, crack lines starting          */
/* -------------------------------------------------------------------------- */

const TrialArt: React.FC = () => (
  <svg viewBox="0 0 600 480" className="h-auto w-full" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="xg-trial-bg" cx="50%" cy="42%" r="72%">
        <stop offset="0%" stopColor="#0c2a26" />
        <stop offset="55%" stopColor="#061511" />
        <stop offset="100%" stopColor="#020806" />
      </radialGradient>
      <radialGradient id="xg-trial-alarm" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#f87171" stopOpacity="0.42" />
        <stop offset="100%" stopColor="#f87171" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="xg-trial-glass" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#12332e" stopOpacity="0.95" />
        <stop offset="50%" stopColor="#0b2420" stopOpacity="0.8" />
        <stop offset="100%" stopColor="#12332e" stopOpacity="0.95" />
      </linearGradient>
      <linearGradient id="xg-trial-liquid" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1b6b66" />
        <stop offset="48%" stopColor="#0d4442" />
        <stop offset="100%" stopColor="#062623" />
      </linearGradient>
      <linearGradient id="xg-trial-floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#07130f" />
        <stop offset="100%" stopColor="#020705" />
      </linearGradient>
      <pattern id="xg-trial-hazard" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="7" height="14" fill="#fbbf24" />
      </pattern>
      <filter id="xg-trial-soft" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="4" />
      </filter>
    </defs>

    <rect width="600" height="480" fill="url(#xg-trial-bg)" />
    <circle cx="470" cy="56" r="160" fill="url(#xg-trial-alarm)" className="xg-alarm" />

    {/* observation frame + floor */}
    <circle cx="300" cy="256" r="224" fill="none" stroke="#67e8f9" strokeOpacity="0.07" strokeWidth="1" strokeDasharray="2 9" />
    <g stroke="#67e8f9" strokeOpacity="0.05" strokeWidth="1">
      <path d="M 64 40 L 64 434" />
      <path d="M 536 40 L 536 434" />
    </g>
    <path d="M 0 434 L 600 434 L 600 480 L 0 480 Z" fill="url(#xg-trial-floor)" />
    <path d="M 0 434 L 600 434" stroke="#2c5a49" strokeOpacity="0.35" strokeWidth="1" />
    <ellipse cx="300" cy="444" rx="176" ry="12" fill="#000" opacity="0.55" />
    <ellipse cx="300" cy="444" rx="150" ry="9" fill="#22d3ee" opacity="0.06" />
    <ellipse cx="390" cy="446" rx="46" ry="6" fill="#f87171" opacity="0.1" />

    {/* hoses behind the tank */}
    <g fill="none" strokeLinecap="round">
      <path d="M 176 140 C 130 140 118 172 118 220 C 118 270 100 294 88 322" stroke="#1b4035" strokeWidth="6" />
      <path d="M 176 140 C 130 140 118 172 118 220 C 118 270 100 294 88 322" stroke="#67e8f9" strokeOpacity="0.14" strokeWidth="1.6" />
      <path d="M 424 152 C 468 152 482 184 486 232 C 488 258 502 280 514 296" stroke="#1b4035" strokeWidth="6" />
      <path d="M 424 152 C 468 152 482 184 486 232 C 488 258 502 280 514 296" stroke="#67e8f9" strokeOpacity="0.14" strokeWidth="1.6" />
    </g>

    {/* the containment tank */}
    <g>
      {/* glass */}
      <rect
        x="190"
        y="104"
        width="220"
        height="306"
        rx="30"
        fill="url(#xg-trial-glass)"
        stroke="#67e8f9"
        strokeOpacity="0.42"
        strokeWidth="1.5"
      />

      {/* liquid */}
      <path
        d="M 198 162 C 220 154 250 158 270 162 C 300 168 330 168 360 162 C 376 159 390 160 402 164 L 402 380 C 402 394 390 404 376 404 L 224 404 C 210 404 198 394 198 380 Z"
        fill="url(#xg-trial-liquid)"
      />
      <ellipse cx="300" cy="162" rx="102" ry="9" fill="#67e8f9" fillOpacity="0.14" stroke="#67e8f9" strokeOpacity="0.28" strokeWidth="1" />

      {/* the dark shape */}
      <g>
        <path
          d="M 240 366 C 216 346 214 310 238 288 C 224 260 238 228 268 218 C 272 194 300 180 318 194 C 336 176 368 188 372 216 C 398 228 406 260 390 286 C 414 308 408 350 380 366 C 356 388 304 392 276 380 C 260 388 246 380 240 366 Z"
          fill="#030f0c"
          stroke="#1d4a3d"
          strokeWidth="1.2"
        />
        <path d="M 268 224 C 258 202 266 182 284 172" fill="none" stroke="#030f0c" strokeWidth="13" strokeLinecap="round" />
        <path d="M 318 197 C 320 172 334 160 350 156" fill="none" stroke="#030f0c" strokeWidth="13" strokeLinecap="round" />
        <path d="M 370 222 C 390 208 402 190 400 170" fill="none" stroke="#030f0c" strokeWidth="12" strokeLinecap="round" />
        <path d="M 266 210 C 262 194 270 180 284 174" fill="none" stroke="#2a6050" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
        <path d="M 322 188 C 326 170 338 160 350 158" fill="none" stroke="#2a6050" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
        <path d="M 376 208 C 390 198 400 184 400 172" fill="none" stroke="#2a6050" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
        <path
          d="M 264 306 C 276 288 298 282 316 290 M 306 330 C 324 320 346 322 362 334 M 286 350 C 300 342 318 342 330 350"
          fill="none"
          stroke="#10352c"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* the three lineages, glinting under the glass */}
        <ellipse cx="282" cy="262" rx="6" ry="2.6" fill="#fb923c" fillOpacity="0.8" />
        <ellipse cx="322" cy="248" rx="6" ry="2.6" fill="#67e8f9" fillOpacity="0.75" />
        <ellipse cx="354" cy="270" rx="5.5" ry="2.4" fill="#a78bfa" fillOpacity="0.8" />
        <circle cx="282" cy="262" r="13" fill="#fb923c" opacity="0.16" className="xg-pulse" />
        <circle cx="322" cy="248" r="13" fill="#67e8f9" opacity="0.14" className="xg-pulse" style={{ animationDelay: '1.1s' }} />
        <circle cx="354" cy="270" r="13" fill="#a78bfa" opacity="0.16" className="xg-pulse" style={{ animationDelay: '2s' }} />
      </g>

      {/* bubbles */}
      <g fill="none" stroke="#bdf3ff">
        <circle cx="242" cy="206" r="3" strokeOpacity="0.45" className="xg-bubble" />
        <circle cx="360" cy="198" r="2.6" strokeOpacity="0.4" className="xg-bubble" style={{ animationDelay: '1.6s' }} />
        <circle cx="300" cy="176" r="2" strokeOpacity="0.35" />
        <circle cx="270" cy="184" r="1.8" strokeOpacity="0.35" />
        <circle cx="390" cy="246" r="2.2" strokeOpacity="0.4" />
      </g>

      {/* glass highlights */}
      <path d="M 204 128 C 198 200 198 320 204 386" fill="none" stroke="#e0fbff" strokeOpacity="0.16" strokeWidth="7" strokeLinecap="round" />
      <path d="M 396 140 C 400 190 401 240 400 290" fill="none" stroke="#e0fbff" strokeOpacity="0.07" strokeWidth="3" strokeLinecap="round" />
      <g fill="#e0fbff" opacity="0.25">
        <circle cx="362" cy="132" r="1.2" />
        <circle cx="380" cy="150" r="1" />
        <circle cx="344" cy="118" r="1" />
        <circle cx="390" cy="130" r="1.3" />
      </g>

      {/* crack lines starting at the lower-right */}
      <g fill="none" stroke="#e6fdff" strokeLinecap="round" strokeLinejoin="round">
        <path d="M 378 320 L 360 300 L 366 284 L 356 270" strokeWidth="1.6" strokeOpacity="0.8" />
        <path d="M 380 322 L 398 308 L 404 290" strokeWidth="1.4" strokeOpacity="0.7" />
        <path d="M 372 326 L 386 344 L 380 360 L 388 374" strokeWidth="1.6" strokeOpacity="0.8" />
        <path d="M 366 330 L 348 342 L 344 358" strokeWidth="1.3" strokeOpacity="0.65" />
        <path d="M 380 336 L 396 346 L 404 352" strokeWidth="1.2" strokeOpacity="0.55" />
        <path d="M 356 270 L 348 264 M 356 270 L 362 262" strokeWidth="1.1" strokeOpacity="0.5" />
        <path d="M 388 374 L 380 382 M 388 374 L 394 384" strokeWidth="1" strokeOpacity="0.45" />
      </g>
      <g fill="none" stroke="#f87171" strokeWidth="4" strokeLinecap="round" opacity="0.32" filter="url(#xg-trial-soft)">
        <path d="M 378 320 L 360 300 L 366 284 L 356 270" />
        <path d="M 372 326 L 386 344 L 380 360 L 388 374" />
      </g>
      <g fill="#e6fdff">
        <path d="M 384 314 L 394 302 L 388 320 Z" fillOpacity="0.35" />
        <path d="M 372 338 L 384 348 L 374 350 Z" fillOpacity="0.28" />
        <path d="M 360 320 L 352 310 L 364 312 Z" fillOpacity="0.3" />
      </g>
      <circle cx="378" cy="322" r="11" fill="#f87171" opacity="0.24" className="xg-blink" />

      {/* lid + top fixtures */}
      <rect x="176" y="78" width="248" height="28" rx="10" fill="#0b1c17" stroke="#2f5d4b" strokeWidth="1.5" />
      <circle cx="192" cy="92" r="2.2" fill="#3f7661" />
      <circle cx="408" cy="92" r="2.2" fill="#3f7661" />
      <path d="M 210 88 C 210 48 172 42 136 42" fill="none" stroke="#234c3e" strokeWidth="7" strokeLinecap="round" />
      <path d="M 210 88 C 210 48 172 42 136 42" fill="none" stroke="#67e8f9" strokeOpacity="0.14" strokeWidth="1.6" />
      <g>
        <circle cx="300" cy="64" r="16" fill="#0a1a15" stroke="#2f5d4b" strokeWidth="4" />
        <path d="M 300 48 L 300 80 M 284 64 L 316 64" stroke="#2f5d4b" strokeWidth="3" />
        <circle cx="300" cy="64" r="4" fill="#2f5d4b" />
        <rect x="296" y="76" width="8" height="8" fill="#2f5d4b" />
      </g>
      {/* pressure gauge */}
      <g>
        <circle cx="232" cy="92" r="12" fill="#07130f" stroke="#2f5d4b" strokeWidth="1.4" />
        <path d="M 232 86 L 237 96" stroke="#f87171" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M 223 96 L 226 92 M 240 90 L 237 84" stroke="#67e8f9" strokeOpacity="0.5" strokeWidth="1" />
      </g>
      {/* alarm beacon */}
      <g>
        <rect x="380" y="68" width="16" height="12" rx="2" fill="#0c1c17" stroke="#2f5d4b" />
        <circle cx="388" cy="62" r="26" fill="url(#xg-trial-alarm)" className="xg-alarm" />
        <circle cx="388" cy="62" r="5" fill="#f87171" className="xg-blink" />
      </g>

      {/* base */}
      <rect x="164" y="404" width="272" height="36" rx="10" fill="#0a1a15" stroke="#2c5745" strokeWidth="1.4" />
      <rect x="180" y="414" width="240" height="11" rx="2" fill="url(#xg-trial-hazard)" opacity="0.7" />
      <rect x="270" y="414" width="60" height="11" rx="2" fill="#07130f" stroke="#2c5745" strokeOpacity="0.8" />
      <text
        x="300"
        y="422.4"
        textAnchor="middle"
        fontFamily="'JetBrains Mono', ui-monospace, monospace"
        fontSize="7"
        letterSpacing="2"
        fill="#9ec2ad"
      >
        TUBE 03
      </text>
      <circle cx="178" cy="430" r="2" fill="#3f7661" />
      <circle cx="422" cy="430" r="2" fill="#3f7661" />
    </g>

    <circle cx="436" cy="196" r="1.6" fill="#fdba74" className="xg-twinkle" />
    <circle cx="120" cy="384" r="1.8" fill="#fde047" className="xg-twinkle" style={{ animationDelay: '1.2s' }} />
    <circle cx="486" cy="396" r="1.4" fill="#67e8f9" className="xg-twinkle" style={{ animationDelay: '2.1s' }} />
  </svg>
);

/* -------------------------------------------------------------------------- */
/*  04 · TONGUES — dark mass in the tank, three tongues reaching out           */
/* -------------------------------------------------------------------------- */

interface TongueSegment {
  d: string;
  w: number;
}

const TONGUE_EMBER: TongueSegment[] = [
  { d: 'M 284 258 C 304 248 322 214 342 184', w: 32 },
  { d: 'M 342 184 C 364 152 396 132 430 128', w: 25 },
  { d: 'M 430 128 C 464 124 496 138 516 162', w: 18 },
  { d: 'M 516 162 C 532 180 548 190 566 180', w: 11 },
  { d: 'M 566 180 C 576 174 582 164 584 150', w: 5 },
];

const TONGUE_WIND: TongueSegment[] = [
  { d: 'M 286 298 C 310 304 334 320 360 320', w: 30 },
  { d: 'M 360 320 C 392 320 410 286 444 280', w: 23 },
  { d: 'M 444 280 C 476 274 498 296 516 326', w: 16 },
  { d: 'M 516 326 C 528 346 544 360 562 358', w: 9 },
  { d: 'M 562 358 C 574 356 584 346 588 334', w: 4 },
];

const TONGUE_BROOD: TongueSegment[] = [
  { d: 'M 278 334 C 298 354 322 374 354 384', w: 30 },
  { d: 'M 354 384 C 388 394 416 402 450 416', w: 23 },
  { d: 'M 450 416 C 480 428 506 426 526 406', w: 16 },
  { d: 'M 526 406 C 538 392 544 376 538 358', w: 9 },
  { d: 'M 538 358 C 534 346 526 336 514 330', w: 4 },
];

const joinSegments = (segments: TongueSegment[]) => segments.map((segment) => segment.d).join(' ');
const TONGUE_EMBER_FULL = joinSegments(TONGUE_EMBER);
const TONGUE_WIND_FULL = joinSegments(TONGUE_WIND);
const TONGUE_BROOD_FULL = joinSegments(TONGUE_BROOD);

const TONGUE_SPARKS: Fly[] = [
  { x: 500, y: 96, r: 2.4, color: '#fdba74', delay: '0s' },
  { x: 546, y: 118, r: 1.8, color: '#fb923c', delay: '0.7s' },
  { x: 468, y: 80, r: 1.6, color: '#fdba74', delay: '1.5s' },
  { x: 524, y: 70, r: 1.4, color: '#fde68a', delay: '2.3s' },
  { x: 474, y: 252, r: 2, color: '#67e8f9', delay: '0.4s' },
  { x: 528, y: 302, r: 2.2, color: '#a5f3fc', delay: '1.3s' },
  { x: 414, y: 250, r: 1.6, color: '#67e8f9', delay: '2.1s' },
  { x: 560, y: 300, r: 1.5, color: '#a5f3fc', delay: '2.9s' },
  { x: 486, y: 448, r: 2.2, color: '#c4b5fd', delay: '0.9s' },
  { x: 548, y: 452, r: 1.8, color: '#a78bfa', delay: '1.8s' },
  { x: 580, y: 420, r: 1.5, color: '#ddd6fe', delay: '2.6s' },
  { x: 388, y: 436, r: 1.4, color: '#a78bfa', delay: '3.2s' },
];

const TonguesArt: React.FC = () => (
  <svg viewBox="0 0 600 480" className="h-auto w-full" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="xg-tg-bg" cx="46%" cy="48%" r="74%">
        <stop offset="0%" stopColor="#071b17" />
        <stop offset="56%" stopColor="#04100d" />
        <stop offset="100%" stopColor="#010605" />
      </radialGradient>
      <radialGradient id="xg-tg-glow-ember" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#fb923c" stopOpacity="0.26" />
        <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="xg-tg-glow-wind" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.2" />
        <stop offset="100%" stopColor="#67e8f9" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="xg-tg-glow-brood" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.24" />
        <stop offset="100%" stopColor="#a78bfa" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="xg-tg-tankglow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.2" />
        <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="xg-tg-ember" gradientUnits="userSpaceOnUse" x1="284" y1="258" x2="584" y2="150">
        <stop offset="0%" stopColor="#ea580c" />
        <stop offset="38%" stopColor="#fb923c" />
        <stop offset="76%" stopColor="#fdba74" />
        <stop offset="100%" stopColor="#fde68a" />
      </linearGradient>
      <linearGradient id="xg-tg-wind" gradientUnits="userSpaceOnUse" x1="286" y1="298" x2="588" y2="334">
        <stop offset="0%" stopColor="#0e7490" />
        <stop offset="36%" stopColor="#22d3ee" />
        <stop offset="72%" stopColor="#67e8f9" />
        <stop offset="100%" stopColor="#cffafe" />
      </linearGradient>
      <linearGradient id="xg-tg-brood" gradientUnits="userSpaceOnUse" x1="278" y1="334" x2="514" y2="330">
        <stop offset="0%" stopColor="#6d28d9" />
        <stop offset="36%" stopColor="#8b5cf6" />
        <stop offset="68%" stopColor="#a78bfa" />
        <stop offset="100%" stopColor="#ede9fe" />
      </linearGradient>
      <linearGradient id="xg-tg-glass" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#0f2e29" stopOpacity="0.85" />
        <stop offset="50%" stopColor="#081c18" stopOpacity="0.7" />
        <stop offset="100%" stopColor="#0f2e29" stopOpacity="0.85" />
      </linearGradient>
      <pattern id="xg-tg-hazard" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="7" height="14" fill="#fbbf24" />
      </pattern>
      <filter id="xg-tg-blur" x="-25%" y="-25%" width="150%" height="150%">
        <feGaussianBlur stdDeviation="10" />
      </filter>
    </defs>

    <rect width="600" height="480" fill="url(#xg-tg-bg)" />
    <circle cx="470" cy="140" r="190" fill="url(#xg-tg-glow-ember)" />
    <circle cx="480" cy="320" r="200" fill="url(#xg-tg-glow-wind)" />
    <circle cx="450" cy="440" r="180" fill="url(#xg-tg-glow-brood)" />
    <ellipse cx="212" cy="262" rx="180" ry="210" fill="url(#xg-tg-tankglow)" />
    <circle cx="212" cy="252" r="206" fill="none" stroke="#67e8f9" strokeOpacity="0.06" strokeWidth="1" strokeDasharray="2 9" />

    {/* floor */}
    <path d="M 0 430 C 120 420 200 428 280 428 C 380 426 480 434 600 426 L 600 480 L 0 480 Z" fill="#030b08" />
    <path d="M 0 430 C 120 420 200 428 280 428 C 380 426 480 434 600 426" fill="none" stroke="#2c5a49" strokeOpacity="0.3" strokeWidth="1" />
    <ellipse cx="212" cy="448" rx="158" ry="12" fill="#000" opacity="0.55" />
    <ellipse cx="450" cy="452" rx="110" ry="9" fill="#fb923c" opacity="0.05" />
    <ellipse cx="520" cy="462" rx="70" ry="7" fill="#a78bfa" opacity="0.06" />

    {/* broken tank shell */}
    <path
      d="M 132 92 L 284 92 C 302 92 316 104 318 122 L 322 168 L 308 185 L 322 202 L 306 219 L 322 236 L 308 253 L 322 270 L 307 287 L 322 304 L 308 321 L 322 338 L 316 388 C 312 402 300 412 284 412 L 134 412 C 114 412 100 398 100 378 L 100 128 C 100 106 114 92 132 92 Z"
      fill="url(#xg-tg-glass)"
      stroke="#67e8f9"
      strokeOpacity="0.45"
      strokeWidth="1.5"
    />
    {/* low liquid left in the tube */}
    <path
      d="M 102 352 C 140 364 180 366 214 356 C 250 346 288 350 318 360 L 316 388 C 312 402 300 412 284 412 L 134 412 C 114 412 102 398 102 378 Z"
      fill="#0b3a37"
      fillOpacity="0.55"
    />
    <path
      d="M 102 352 C 140 364 180 366 214 356 C 250 346 288 350 318 360"
      fill="none"
      stroke="#67e8f9"
      strokeOpacity="0.22"
      strokeWidth="1.4"
    />

    {/* the dark mass */}
    <g>
      <path
        d="M 150 348 C 132 318 140 276 168 254 C 158 222 178 192 208 186 C 220 166 250 162 266 180 C 292 182 306 206 300 230 C 316 252 314 284 296 302 C 304 330 290 362 264 374 C 246 392 214 394 192 382 C 170 392 148 372 150 348 Z"
        fill="#020b08"
        stroke="#1c4a3c"
        strokeWidth="1.2"
      />
      {/* dark appendages curling inside the glass */}
      <path d="M 176 256 C 160 232 164 204 184 186" fill="none" stroke="#020b08" strokeWidth="18" strokeLinecap="round" />
      <path d="M 260 200 C 270 180 284 170 300 170" fill="none" stroke="#020b08" strokeWidth="15" strokeLinecap="round" />
      <path d="M 167 242 C 159 222 165 200 182 188" fill="none" stroke="#2a6050" strokeOpacity="0.5" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M 266 190 C 276 176 288 170 300 168" fill="none" stroke="#2a6050" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
      {/* folds catching light */}
      <path
        d="M 180 272 C 180 246 194 224 216 212 M 250 208 C 270 214 284 232 286 254 M 220 300 C 244 292 268 296 284 312 M 200 342 C 224 352 250 350 270 340"
        fill="none"
        stroke="#10352c"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </g>

    {/* three tongues */}
    {/* ember */}
    <g>
      <g filter="url(#xg-tg-blur)" opacity="0.6">
        <path d={TONGUE_EMBER_FULL} fill="none" stroke="url(#xg-tg-ember)" strokeWidth="20" strokeLinecap="round" />
      </g>
      {TONGUE_EMBER.map((segment, i) => (
        <g key={i}>
          <path d={segment.d} fill="none" stroke="url(#xg-tg-ember)" strokeWidth={segment.w} strokeLinecap="round" />
          <path d={segment.d} fill="none" stroke="#fff7ed" strokeOpacity="0.2" strokeWidth={Math.max(1.4, segment.w * 0.27)} strokeLinecap="round" />
        </g>
      ))}
      <circle cx="584" cy="150" r="14" fill="#fb923c" opacity="0.35" />
      <circle cx="584" cy="150" r="3" fill="#fef3c7" opacity="0.9" />
      <path d="M 544 104 C 550 92 560 86 572 86" fill="none" stroke="#fdba74" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
      <path d="M 508 132 C 500 118 504 106 514 98" fill="none" stroke="#fdba74" strokeOpacity="0.35" strokeWidth="1.8" strokeLinecap="round" />
    </g>

    {/* wind */}
    <g>
      <g filter="url(#xg-tg-blur)" opacity="0.55">
        <path d={TONGUE_WIND_FULL} fill="none" stroke="url(#xg-tg-wind)" strokeWidth="20" strokeLinecap="round" />
      </g>
      {TONGUE_WIND.map((segment, i) => (
        <g key={i}>
          <path d={segment.d} fill="none" stroke="url(#xg-tg-wind)" strokeWidth={segment.w} strokeLinecap="round" />
          <path d={segment.d} fill="none" stroke="#ecfeff" strokeOpacity="0.2" strokeWidth={Math.max(1.4, segment.w * 0.27)} strokeLinecap="round" />
        </g>
      ))}
      <circle cx="588" cy="334" r="13" fill="#67e8f9" opacity="0.3" />
      <circle cx="588" cy="334" r="2.6" fill="#ecfeff" opacity="0.9" />
      <path d="M 468 244 C 482 234 498 238 504 252 C 508 262 500 272 488 270" fill="none" stroke="#67e8f9" strokeOpacity="0.45" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M 410 264 C 420 254 432 254 438 262" fill="none" stroke="#67e8f9" strokeOpacity="0.35" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M 534 288 C 544 282 554 284 560 292" fill="none" stroke="#a5f3fc" strokeOpacity="0.4" strokeWidth="1.8" strokeLinecap="round" />
    </g>

    {/* brood */}
    <g>
      <g filter="url(#xg-tg-blur)" opacity="0.58">
        <path d={TONGUE_BROOD_FULL} fill="none" stroke="url(#xg-tg-brood)" strokeWidth="20" strokeLinecap="round" />
      </g>
      {TONGUE_BROOD.map((segment, i) => (
        <g key={i}>
          <path d={segment.d} fill="none" stroke="url(#xg-tg-brood)" strokeWidth={segment.w} strokeLinecap="round" />
          <path d={segment.d} fill="none" stroke="#f5f3ff" strokeOpacity="0.2" strokeWidth={Math.max(1.4, segment.w * 0.27)} strokeLinecap="round" />
        </g>
      ))}
      <circle cx="514" cy="330" r="13" fill="#a78bfa" opacity="0.32" />
      <circle cx="514" cy="330" r="2.6" fill="#f5f3ff" opacity="0.9" />
      {/* spores — one that made more */}
      <g>
        <ellipse cx="550" cy="386" rx="6" ry="7.5" fill="#c4b5fd" fillOpacity="0.85" />
        <circle cx="550" cy="386" r="16" fill="#a78bfa" opacity="0.2" />
        <ellipse cx="574" cy="408" rx="4.5" ry="5.5" fill="#ddd6fe" fillOpacity="0.75" />
        <circle cx="574" cy="408" r="12" fill="#a78bfa" opacity="0.16" />
        <ellipse cx="552" cy="434" rx="4" ry="5" fill="#c4b5fd" fillOpacity="0.7" />
        <circle cx="552" cy="434" r="10" fill="#a78bfa" opacity="0.14" />
        <ellipse cx="584" cy="368" rx="3.2" ry="4" fill="#ede9fe" fillOpacity="0.65" />
      </g>
    </g>

    {/* glowing tongue roots */}
    <g>
      <circle cx="284" cy="258" r="18" fill="#fb923c" opacity="0.28" className="xg-pulse" />
      <circle cx="286" cy="298" r="18" fill="#67e8f9" opacity="0.25" className="xg-pulse" style={{ animationDelay: '0.7s' }} />
      <circle cx="278" cy="334" r="18" fill="#a78bfa" opacity="0.28" className="xg-pulse" style={{ animationDelay: '1.3s' }} />
    </g>

    {/* glass highlights, cracks and shards at the rupture */}
    <path d="M 112 120 C 108 200 108 300 112 380" fill="none" stroke="#d9fbff" strokeOpacity="0.15" strokeWidth="6" strokeLinecap="round" />
    <g fill="none" stroke="#e0fbff" strokeLinecap="round" strokeLinejoin="round">
      <path d="M 314 176 L 296 160 L 298 142" strokeWidth="1.3" strokeOpacity="0.55" />
      <path d="M 306 232 L 288 220 L 280 204" strokeWidth="1.2" strokeOpacity="0.45" />
      <path d="M 306 300 L 288 318 L 286 336" strokeWidth="1.3" strokeOpacity="0.5" />
      <path d="M 310 344 L 296 360 L 300 378" strokeWidth="1.2" strokeOpacity="0.45" />
      <path d="M 322 168 L 344 158 L 336 184 Z M 322 238 L 344 230 L 332 254 Z M 322 304 L 340 318 L 320 322 Z M 318 338 L 340 352 L 314 360 Z" fill="#bdf3ff" fillOpacity="0.24" stroke="#e0fbff" strokeOpacity="0.4" strokeWidth="1" />
    </g>
    {/* glass shards on the floor */}
    <g fill="#bdf3ff" fillOpacity="0.16" stroke="#e0fbff" strokeOpacity="0.28" strokeWidth="0.8">
      <path d="M 350 444 L 372 438 L 360 454 Z" />
      <path d="M 384 438 L 402 444 L 390 452 Z" />
      <path d="M 330 428 L 346 432 L 336 440 Z" />
      <path d="M 414 448 L 428 442 L 424 454 Z" />
    </g>

    {/* lid + base */}
    <g>
      <rect x="86" y="68" width="252" height="28" rx="10" fill="#0b1c17" stroke="#2f5d4b" strokeWidth="1.5" />
      <circle cx="100" cy="82" r="2.2" fill="#3f7661" />
      <circle cx="324" cy="82" r="2.2" fill="#3f7661" />
      <path d="M 212 68 C 212 40 180 30 150 30" fill="none" stroke="#1e4538" strokeWidth="5" strokeLinecap="round" />
      <path d="M 212 68 C 212 40 180 30 150 30" fill="none" stroke="#67e8f9" strokeOpacity="0.14" strokeWidth="1.4" />
      <circle cx="300" cy="80" r="3" fill="#6b4a1c" />
      <circle cx="300" cy="80" r="1.2" fill="#fbbf24" opacity="0.8" />

      <rect x="84" y="410" width="256" height="34" rx="10" fill="#0a1a15" stroke="#2c5745" strokeWidth="1.4" />
      <rect x="100" y="420" width="224" height="11" rx="2" fill="url(#xg-tg-hazard)" opacity="0.7" />
      <rect x="180" y="420" width="64" height="12" rx="2" fill="#07130f" stroke="#2c5745" strokeOpacity="0.8" />
      <text
        x="212"
        y="428.5"
        textAnchor="middle"
        fontFamily="'JetBrains Mono', ui-monospace, monospace"
        fontSize="7.5"
        letterSpacing="2"
        fill="#9ec2ad"
      >
        TUBE 03
      </text>
      <circle cx="98" cy="436" r="2" fill="#3f7661" />
      <circle cx="326" cy="436" r="2" fill="#3f7661" />
    </g>

    <Flies flies={TONGUE_SPARKS} />
  </svg>
);

/* -------------------------------------------------------------------------- */
/*  05 · BREACH — shattered glass fanning outward, red alarm wash              */
/* -------------------------------------------------------------------------- */

interface ShardSpec {
  angle: number;
  r0: number;
  r1: number;
  half: number;
  skew: number;
  o: number;
  tone: 'ice' | 'red';
}

const BREACH_SHARDS: ShardSpec[] = [
  { angle: -168, r0: 58, r1: 178, half: 11, skew: -0.05, o: 0.28, tone: 'ice' },
  { angle: -151, r0: 50, r1: 206, half: 14, skew: 0.05, o: 0.32, tone: 'ice' },
  { angle: -134, r0: 46, r1: 196, half: 10, skew: -0.06, o: 0.26, tone: 'red' },
  { angle: -117, r0: 44, r1: 226, half: 13, skew: 0.04, o: 0.32, tone: 'ice' },
  { angle: -101, r0: 40, r1: 242, half: 15, skew: -0.04, o: 0.38, tone: 'ice' },
  { angle: -86, r0: 42, r1: 236, half: 11, skew: 0.05, o: 0.34, tone: 'red' },
  { angle: -71, r0: 46, r1: 254, half: 16, skew: -0.05, o: 0.4, tone: 'ice' },
  { angle: -57, r0: 44, r1: 246, half: 12, skew: 0.06, o: 0.36, tone: 'ice' },
  { angle: -43, r0: 48, r1: 268, half: 17, skew: -0.04, o: 0.44, tone: 'ice' },
  { angle: -29, r0: 46, r1: 252, half: 10, skew: 0.06, o: 0.34, tone: 'red' },
  { angle: -16, r0: 42, r1: 272, half: 18, skew: 0.03, o: 0.44, tone: 'ice' },
  { angle: -3, r0: 40, r1: 256, half: 11, skew: -0.05, o: 0.36, tone: 'ice' },
  { angle: 10, r0: 44, r1: 274, half: 15, skew: 0.04, o: 0.46, tone: 'red' },
  { angle: 24, r0: 42, r1: 250, half: 12, skew: -0.06, o: 0.36, tone: 'ice' },
  { angle: 38, r0: 46, r1: 262, half: 16, skew: 0.04, o: 0.42, tone: 'ice' },
  { angle: 52, r0: 44, r1: 238, half: 11, skew: -0.05, o: 0.34, tone: 'red' },
  { angle: 66, r0: 48, r1: 216, half: 14, skew: 0.05, o: 0.38, tone: 'ice' },
  { angle: 80, r0: 46, r1: 184, half: 12, skew: -0.04, o: 0.32, tone: 'ice' },
  { angle: 94, r0: 44, r1: 158, half: 13, skew: 0.04, o: 0.28, tone: 'red' },
  { angle: 109, r0: 42, r1: 132, half: 10, skew: -0.05, o: 0.24, tone: 'ice' },
  { angle: 125, r0: 46, r1: 118, half: 11, skew: 0.04, o: 0.22, tone: 'ice' },
  { angle: 142, r0: 44, r1: 120, half: 9, skew: -0.04, o: 0.2, tone: 'red' },
  { angle: 160, r0: 46, r1: 140, half: 12, skew: 0.04, o: 0.24, tone: 'ice' },
  { angle: 177, r0: 44, r1: 164, half: 10, skew: -0.05, o: 0.26, tone: 'ice' },
];

const BREACH_SLIVERS: ShardSpec[] = [
  { angle: -140, r0: 22, r1: 88, half: 6, skew: 0.08, o: 0.5, tone: 'ice' },
  { angle: -98, r0: 24, r1: 104, half: 8, skew: -0.05, o: 0.55, tone: 'ice' },
  { angle: -62, r0: 20, r1: 92, half: 5, skew: 0.06, o: 0.5, tone: 'red' },
  { angle: -20, r0: 22, r1: 110, half: 8, skew: -0.03, o: 0.6, tone: 'ice' },
  { angle: 16, r0: 20, r1: 98, half: 6, skew: 0.05, o: 0.52, tone: 'ice' },
  { angle: 58, r0: 22, r1: 90, half: 7, skew: -0.04, o: 0.5, tone: 'red' },
  { angle: 122, r0: 24, r1: 76, half: 5, skew: 0.06, o: 0.42, tone: 'ice' },
  { angle: 170, r0: 22, r1: 84, half: 6, skew: -0.05, o: 0.42, tone: 'ice' },
];

const BREACH_CENTER = { x: 296, y: 286 };

function shardPoints(shard: ShardSpec, center: { x: number; y: number }): string {
  const a = (shard.angle * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const bx = center.x + cos * shard.r0;
  const by = center.y + sin * shard.r0;
  const tx = center.x + Math.cos(a + shard.skew) * shard.r1;
  const ty = center.y + Math.sin(a + shard.skew) * shard.r1;
  const nx = -sin;
  const ny = cos;
  const p1x = bx + nx * shard.half;
  const p1y = by + ny * shard.half;
  const p2x = bx - nx * shard.half * 0.72;
  const p2y = by - ny * shard.half * 0.72;
  return `${p1x.toFixed(1)},${p1y.toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}`;
}

const BREACH_SPARKS: Fly[] = [
  { x: 420, y: 92, r: 2, color: '#fecaca', delay: '0s' },
  { x: 528, y: 176, r: 2.2, color: '#fecaca', delay: '0.8s' },
  { x: 560, y: 332, r: 1.8, color: '#fde68a', delay: '1.5s' },
  { x: 486, y: 414, r: 1.6, color: '#fecaca', delay: '2.1s' },
  { x: 344, y: 96, r: 1.6, color: '#e6fdff', delay: '2.7s' },
  { x: 236, y: 106, r: 1.4, color: '#fecaca', delay: '1.1s' },
  { x: 148, y: 226, r: 1.5, color: '#e6fdff', delay: '0.4s' },
  { x: 390, y: 356, r: 1.8, color: '#fde68a', delay: '3s' },
];

const BreachArt: React.FC = () => (
  <svg viewBox="0 0 600 480" className="h-auto w-full" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="xg-breach-bg" cx="52%" cy="56%" r="70%">
        <stop offset="0%" stopColor="#1a0c0c" />
        <stop offset="55%" stopColor="#0d0808" />
        <stop offset="100%" stopColor="#050304" />
      </radialGradient>
      <radialGradient id="xg-breach-red" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#f87171" stopOpacity="0.42" />
        <stop offset="55%" stopColor="#ef4444" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="xg-breach-burst" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#e6fdff" stopOpacity="0.6" />
        <stop offset="38%" stopColor="#a5f3fc" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#67e8f9" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="xg-breach-beacon" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#f87171" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#f87171" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="xg-breach-glass" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#12332e" stopOpacity="0.85" />
        <stop offset="50%" stopColor="#0a211d" stopOpacity="0.65" />
        <stop offset="100%" stopColor="#12332e" stopOpacity="0.85" />
      </linearGradient>
      <linearGradient id="xg-breach-floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#0d0808" />
        <stop offset="100%" stopColor="#040203" />
      </linearGradient>
      <pattern id="xg-breach-hazard" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="7" height="14" fill="#fbbf24" />
      </pattern>
      <filter id="xg-breach-soft" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="7" />
      </filter>
    </defs>

    <rect width="600" height="480" fill="url(#xg-breach-bg)" />

    {/* red alarm wash */}
    <circle cx="470" cy="110" r="240" fill="url(#xg-breach-red)" className="xg-alarm" />
    <circle cx="300" cy="300" r="290" fill="url(#xg-breach-red)" opacity="0.7" />
    <ellipse cx="80" cy="452" rx="200" ry="110" fill="url(#xg-breach-red)" opacity="0.55" />
    {/* alarm cone from the beacon */}
    <path d="M 500 78 L 330 0 L 430 0 Z" fill="#f87171" opacity="0.1" />
    <path d="M 500 78 L 600 140 L 600 30 Z" fill="#f87171" opacity="0.08" />

    {/* wall seams + floor */}
    <g stroke="#f87171" strokeOpacity="0.08" strokeWidth="1">
      <path d="M 60 30 L 60 440" />
      <path d="M 556 30 L 556 440" />
      <path d="M 0 96 L 600 96" />
    </g>
    <path d="M 0 438 C 120 428 220 436 300 434 C 400 430 500 438 600 432 L 600 480 L 0 480 Z" fill="url(#xg-breach-floor)" />
    <ellipse cx="296" cy="446" rx="170" ry="13" fill="#000" opacity="0.55" />
    <ellipse cx="296" cy="446" rx="140" ry="10" fill="#f87171" opacity="0.1" />

    {/* broken tube remnants */}
    <g>
      <path d="M 170 408 L 170 164 C 170 144 184 130 204 130 L 310 130 C 330 130 344 144 344 164 L 344 408 Z" fill="#030b08" fillOpacity="0.92" />
      <circle cx="296" cy="286" r="126" fill="url(#xg-breach-burst)" />

      {/* pipes + dangling hoses */}
      <g fill="none" strokeLinecap="round">
        <path d="M 206 140 C 200 112 182 96 160 88" stroke="#1d3a32" strokeWidth="5" />
        <path d="M 320 150 C 330 128 344 118 362 116" stroke="#1d3a32" strokeWidth="4" />
        <path d="M 276 150 C 270 176 282 196 274 214" stroke="#1d3a32" strokeWidth="3.5" />
        <path d="M 244 142 C 236 168 250 186 242 206" stroke="#1d3a32" strokeWidth="3" />
        <path d="M 276 150 C 270 176 282 196 274 214" stroke="#67e8f9" strokeOpacity="0.14" strokeWidth="1" />
      </g>

      {/* shattered glass walls */}
      <g fill="url(#xg-breach-glass)" stroke="#e0fbff" strokeOpacity="0.42" strokeWidth="1.3" strokeLinejoin="round">
        <path d="M 164 408 L 156 272 L 170 258 L 160 238 L 176 220 L 166 196 L 186 176 L 198 190 L 190 214 L 202 234 L 192 258 L 204 280 L 194 306 L 202 330 L 194 408 Z" />
        <path d="M 322 408 L 318 358 L 330 342 L 318 320 L 332 302 L 320 280 L 336 262 L 326 240 L 342 220 L 334 200 L 350 184 L 358 408 Z" />
        <path d="M 178 148 L 192 132 L 214 126 L 204 144 L 214 158 L 194 164 L 184 158 Z" fillOpacity="0.5" />
        <path d="M 318 148 L 334 134 L 352 130 L 346 148 L 356 160 L 336 162 L 326 154 Z" fillOpacity="0.4" />
      </g>

      {/* base */}
      <rect x="144" y="404" width="232" height="34" rx="9" fill="#0b1714" stroke="#3b4c44" strokeWidth="1.4" />
      <rect x="160" y="414" width="200" height="11" rx="2" fill="url(#xg-breach-hazard)" opacity="0.55" />
      <rect x="232" y="414" width="60" height="12" rx="2" fill="#050d0a" stroke="#3b4c44" strokeOpacity="0.8" />
      <text
        x="262"
        y="422.5"
        textAnchor="middle"
        fontFamily="'JetBrains Mono', ui-monospace, monospace"
        fontSize="7.5"
        letterSpacing="2"
        fill="#e2b7b7"
      >
        TUBE 03
      </text>
      <circle cx="158" cy="430" r="2" fill="#5a6a60" />
      <circle cx="362" cy="430" r="2" fill="#5a6a60" />
    </g>

    {/* shards fanning outward */}
    <g>
      {BREACH_SHARDS.map((shard, i) => {
        const isIce = shard.tone === 'ice';
        return (
          <path
            key={i}
            d={`M ${shardPoints(shard, BREACH_CENTER)} Z`}
            transform="translate(0 0)"
            fill={isIce ? '#bdf3ff' : '#fecaca'}
            fillOpacity={shard.o * 0.46}
            stroke={isIce ? '#e6fdff' : '#fee2e2'}
            strokeOpacity={Math.min(0.9, shard.o * 1.15)}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        );
      })}
      {BREACH_SLIVERS.map((shard, i) => {
        const isIce = shard.tone === 'ice';
        return (
          <path
            key={`sliver-${i}`}
            d={`M ${shardPoints(shard, BREACH_CENTER)} Z`}
            fill={isIce ? '#d9fbff' : '#fee2e2'}
            fillOpacity={shard.o * 0.6}
            stroke="#ffffff"
            strokeOpacity={Math.min(0.95, shard.o * 1.2)}
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        );
      })}
    </g>

    {/* burst core glow + sparks */}
    <circle cx="296" cy="286" r="38" fill="#e6fdff" opacity="0.24" filter="url(#xg-breach-soft)" />
    <circle cx="296" cy="286" r="5" fill="#ffffff" opacity="0.65" />
    <g fill="#f87171" opacity="0.4">
      <path d="M 384 208 L 470 176" stroke="#fecaca" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M 402 300 L 500 308" stroke="#fecaca" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M 372 356 L 448 402" stroke="#fecaca" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M 262 190 L 214 128" stroke="#fecaca" strokeWidth="1.2" strokeLinecap="round" />
    </g>

    {/* floor debris */}
    <g fill="#bdf3ff" fillOpacity="0.18" stroke="#e6fdff" strokeOpacity="0.32" strokeWidth="0.8">
      <path d="M 150 452 L 168 444 L 160 462 Z" />
      <path d="M 206 458 L 224 450 L 216 468 Z" />
      <path d="M 388 460 L 406 452 L 398 470 Z" />
      <path d="M 442 452 L 458 444 L 454 460 Z" />
      <path d="M 520 458 L 534 450 L 530 466 Z" />
    </g>

    {/* alarm beacon */}
    <g>
      <rect x="488" y="64" width="24" height="28" rx="4" fill="#101211" stroke="#4a2a2a" strokeWidth="1.3" />
      <path d="M 500 92 L 500 108 M 490 108 L 510 108" stroke="#3a2a2a" strokeWidth="2" strokeLinecap="round" />
      <circle cx="500" cy="78" r="46" fill="url(#xg-breach-beacon)" className="xg-alarm" />
      <circle cx="500" cy="78" r="7" fill="#f87171" className="xg-blink" />
      <circle cx="500" cy="78" r="2.6" fill="#fecaca" />
      <g fill="none" stroke="#f87171">
        <circle cx="500" cy="78" r="22" strokeOpacity="0.26" strokeWidth="1.2" className="xg-alarm" />
        <circle cx="500" cy="78" r="38" strokeOpacity="0.12" strokeWidth="1" className="xg-alarm" />
      </g>
    </g>

    <Flies flies={BREACH_SPARKS} />
  </svg>
);

/* -------------------------------------------------------------------------- */
/*  06 · CLUTCH — a nest in ferns in a clearing, faint warm glow                */
/* -------------------------------------------------------------------------- */

const CLUTCH_FERN_LEFT_OUTER = buildFern({ x0: 40, y0: 488, cx: 8, cy: 366, x1: 150, y1: 294, pairs: 12, leafLen: 42 });
const CLUTCH_FERN_LEFT_INNER = buildFern({ x0: 98, y0: 490, cx: 86, cy: 414, x1: 214, y1: 356, pairs: 10, leafLen: 31 });
const CLUTCH_FERN_RIGHT_OUTER = buildFern({ x0: 560, y0: 488, cx: 592, cy: 366, x1: 450, y1: 294, pairs: 12, leafLen: 42 });
const CLUTCH_FERN_RIGHT_INNER = buildFern({ x0: 502, y0: 490, cx: 514, cy: 414, x1: 386, y1: 356, pairs: 10, leafLen: 31 });

const CLUTCH_FLIES: Fly[] = [
  { x: 208, y: 318, r: 1.8, color: '#fde047', delay: '0s' },
  { x: 392, y: 326, r: 1.9, color: '#fde047', delay: '0.9s' },
  { x: 444, y: 392, r: 1.5, color: '#fde047', delay: '1.7s' },
  { x: 164, y: 410, r: 1.4, color: '#fde047', delay: '2.5s' },
  { x: 470, y: 300, r: 1.3, color: '#67e8f9', delay: '1.2s' },
  { x: 248, y: 430, r: 1.4, color: '#fde047', delay: '3.1s' },
  { x: 350, y: 446, r: 1.5, color: '#fde047', delay: '0.5s' },
  { x: 128, y: 352, r: 1.2, color: '#67e8f9', delay: '2.2s' },
];

const ClutchArt: React.FC = () => (
  <svg viewBox="0 0 600 480" className="h-auto w-full" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="xg-clutch-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#04110d" />
        <stop offset="46%" stopColor="#0a2019" />
        <stop offset="78%" stopColor="#0b2119" />
        <stop offset="100%" stopColor="#061410" />
      </linearGradient>
      <radialGradient id="xg-clutch-moon" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#bff3e0" stopOpacity="0.45" />
        <stop offset="100%" stopColor="#bff3e0" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="xg-clutch-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.42" />
        <stop offset="42%" stopColor="#fb923c" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="xg-clutch-egg-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.5" />
        <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="xg-clutch-beam" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#bff3e0" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#bff3e0" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="xg-clutch-egg-hero" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0%" stopColor="#fffbe8" />
        <stop offset="35%" stopColor="#fde68a" />
        <stop offset="72%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#f97316" />
      </linearGradient>
      <linearGradient id="xg-clutch-egg-dim" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0%" stopColor="#fff0cd" />
        <stop offset="48%" stopColor="#eeb85f" />
        <stop offset="100%" stopColor="#a25d26" />
      </linearGradient>
      <linearGradient id="xg-clutch-ground" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#071610" />
        <stop offset="64%" stopColor="#06130f" />
        <stop offset="100%" stopColor="#020a07" />
      </linearGradient>
      <linearGradient id="xg-clutch-mist" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#9ad9c2" stopOpacity="0" />
        <stop offset="55%" stopColor="#9ad9c2" stopOpacity="0.1" />
        <stop offset="100%" stopColor="#9ad9c2" stopOpacity="0" />
      </linearGradient>
      <filter id="xg-clutch-soft" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="6" />
      </filter>
    </defs>

    <rect width="600" height="480" fill="url(#xg-clutch-sky)" />

    {/* moon, stars, light shaft */}
    <circle cx="432" cy="82" r="92" fill="url(#xg-clutch-moon)" />
    <circle cx="432" cy="82" r="26" fill="#d7f5e6" opacity="0.14" />
    <g fill="#d7f5e6">
      <circle cx="70" cy="48" r="1" opacity="0.4" />
      <circle cx="140" cy="80" r="0.8" opacity="0.35" />
      <circle cx="212" cy="42" r="1" opacity="0.45" />
      <circle cx="290" cy="70" r="0.8" opacity="0.35" />
      <circle cx="352" cy="36" r="0.9" opacity="0.4" />
      <circle cx="508" cy="46" r="1" opacity="0.4" />
      <circle cx="560" cy="106" r="0.8" opacity="0.35" />
      <circle cx="480" cy="130" r="0.7" opacity="0.3" />
      <circle cx="186" cy="142" r="0.7" opacity="0.3" />
    </g>
    <path d="M 432 100 L 310 392 L 510 392 Z" fill="url(#xg-clutch-beam)" opacity="0.6" />

    {/* distant canopy + mist */}
    <path
      d="M 0 322 C 40 306 80 306 112 318 C 150 298 190 300 224 316 C 262 298 306 298 340 314 C 380 294 430 296 466 314 C 504 300 550 304 600 316 L 600 480 L 0 480 Z"
      fill="#071a14"
    />
    <rect x="0" y="308" width="600" height="92" fill="url(#xg-clutch-mist)" />
    <path
      d="M 0 352 C 50 338 96 340 138 350 C 184 334 232 334 272 348 C 320 336 370 338 410 350 C 456 338 510 340 552 350 C 572 346 588 346 600 348 L 600 480 L 0 480 Z"
      fill="#05130e"
    />

    {/* Site-501 ruins at the clearing's edge */}
    <g>
      <path d="M 78 352 L 78 332 L 104 326 L 104 352 Z" fill="#081712" />
      <path
        d="M 104 352 L 104 262 C 104 242 112 226 126 216 L 136 232 L 148 212 L 160 230 L 170 218 C 186 228 198 244 200 262 L 200 352 Z"
        fill="#091a14"
        stroke="#214838"
        strokeOpacity="0.45"
        strokeWidth="1"
      />
      <path d="M 122 352 L 122 274 C 122 254 136 240 154 240 C 172 240 184 254 184 274 L 184 352 Z" fill="#040f0b" />
      <path d="M 198 352 L 198 330 L 228 322 L 232 352 Z" fill="#081712" />
      <g fill="none" stroke="#123326" strokeWidth="2.4" strokeLinecap="round">
        <path d="M 132 218 C 136 240 128 258 134 278" />
        <path d="M 158 214 C 166 236 160 254 166 272" />
        <path d="M 178 272 C 190 286 194 302 192 320" />
      </g>
      <g fill="#0f2a1f">
        <ellipse cx="136" cy="284" rx="6" ry="3" transform="rotate(-28 136 284)" />
        <ellipse cx="163" cy="270" rx="6" ry="3" transform="rotate(24 163 270)" />
        <ellipse cx="192" cy="318" rx="5" ry="2.6" transform="rotate(38 192 318)" />
      </g>
    </g>

    {/* darker canopy mass edging the clearing */}
    <g fill="#04110c">
      <path d="M 0 0 L 150 0 C 132 28 108 44 76 50 C 88 76 82 104 64 128 C 44 112 20 104 0 104 Z" />
      <path d="M 600 0 L 452 0 C 470 28 494 44 526 50 C 514 76 520 104 538 128 C 558 112 580 104 600 104 Z" />
    </g>
    <g fill="none" stroke="#0a2119" strokeWidth="1.6" strokeLinecap="round">
      <path d="M 124 0 C 118 40 128 70 120 104 C 116 124 122 138 118 152" />
      <path d="M 470 0 C 478 44 466 76 474 112 C 478 134 472 148 476 162" />
    </g>

    {/* clearing floor */}
    <path
      d="M 0 388 C 80 368 160 374 230 380 C 300 386 372 378 444 374 C 510 370 560 376 600 382 L 600 480 L 0 480 Z"
      fill="url(#xg-clutch-ground)"
    />
    <ellipse cx="300" cy="414" rx="190" ry="42" fill="#fbbf24" opacity="0.05" />

    {/* broad foreground leaves framing the clearing */}
    <g fill="#06160f">
      <path d="M 0 480 C 0 404 30 342 96 300 C 82 366 68 428 62 480 Z" />
      <path d="M 600 480 C 600 404 570 342 504 300 C 518 366 532 428 538 480 Z" />
    </g>
    <g fill="none" stroke="#143629" strokeOpacity="0.6" strokeWidth="1.6">
      <path d="M 20 474 C 26 410 48 356 92 314" />
      <path d="M 580 474 C 574 410 552 356 508 314" />
    </g>

    {/* outer ferns */}
    <Fern frond={CLUTCH_FERN_LEFT_OUTER} fill="#0b241a" />
    <Fern frond={CLUTCH_FERN_RIGHT_OUTER} fill="#0b241a" />

    {/* warm radiance pooling in the nest */}
    <ellipse cx="300" cy="368" rx="196" ry="110" fill="url(#xg-clutch-glow)" className="xg-pulse" />
    <ellipse cx="300" cy="404" rx="150" ry="36" fill="#fbbf24" opacity="0.08" />

    {/* nest shadow + bowl */}
    <ellipse cx="300" cy="424" rx="134" ry="19" fill="#000" opacity="0.5" />
    <ellipse cx="300" cy="382" rx="118" ry="38" fill="#0b1a12" />
    <ellipse cx="300" cy="386" rx="96" ry="27" fill="#06120d" />

    {/* back twigs */}
    <g fill="none" strokeLinecap="round">
      <path d="M 196 372 C 232 350 270 342 300 342 C 340 342 374 352 404 374" stroke="#5b4729" strokeWidth="4" />
      <path d="M 204 384 C 240 364 276 356 304 356 C 344 356 380 366 402 386" stroke="#3f3120" strokeWidth="3.5" />
      <path d="M 236 356 C 258 376 286 392 318 400" stroke="#3a2e1c" strokeWidth="2.6" />
      <path d="M 372 360 C 350 380 320 394 288 404" stroke="#3a2e1c" strokeWidth="2.6" />
      <path d="M 194 372 C 176 366 164 356 158 344" stroke="#5b4729" strokeWidth="3.5" />
      <path d="M 406 374 C 424 366 438 354 446 340" stroke="#5b4729" strokeWidth="3.5" />
    </g>

    {/* the clutch — three dim eggs and the one that glows */}
    <g>
      <ellipse cx="300" cy="354" rx="74" ry="58" fill="url(#xg-clutch-egg-glow)" className="xg-pulse" />

      {/* back egg */}
      <g transform="rotate(12 322 342)" opacity="0.8">
        <ellipse cx="322" cy="342" rx="15" ry="20" fill="url(#xg-clutch-egg-dim)" />
        <circle cx="318" cy="336" r="1.4" fill="#8a4a1c" opacity="0.5" />
        <circle cx="326" cy="346" r="1.2" fill="#8a4a1c" opacity="0.45" />
      </g>

      {/* left egg */}
      <g transform="rotate(-16 262 362)">
        <ellipse cx="262" cy="362" rx="19" ry="26" fill="url(#xg-clutch-egg-dim)" />
        <ellipse cx="255" cy="350" rx="8" ry="12" fill="#fffbe8" opacity="0.24" />
        <circle cx="258" cy="356" r="1.8" fill="#8a4a1c" opacity="0.42" />
        <circle cx="268" cy="368" r="1.6" fill="#8a4a1c" opacity="0.38" />
        <circle cx="260" cy="374" r="1.3" fill="#8a4a1c" opacity="0.34" />
      </g>

      {/* right egg */}
      <g transform="rotate(18 340 364)">
        <ellipse cx="340" cy="364" rx="18" ry="25" fill="url(#xg-clutch-egg-dim)" />
        <ellipse cx="334" cy="352" rx="7" ry="11" fill="#fffbe8" opacity="0.24" />
        <circle cx="336" cy="358" r="1.6" fill="#8a4a1c" opacity="0.42" />
        <circle cx="346" cy="370" r="1.5" fill="#8a4a1c" opacity="0.38" />
      </g>

      {/* the last egg — you */}
      <g>
        <ellipse cx="300" cy="356" rx="48" ry="44" fill="#fbbf24" opacity="0.16" filter="url(#xg-clutch-soft)" />
        <ellipse cx="300" cy="352" rx="23" ry="31" fill="url(#xg-clutch-egg-hero)" />
        <path
          d="M 288 334 C 292 326 300 322 308 323"
          fill="none"
          stroke="#fffbe8"
          strokeOpacity="0.75"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="292" cy="340" r="2" fill="#b45309" opacity="0.5" />
        <circle cx="306" cy="348" r="1.6" fill="#b45309" opacity="0.45" />
        <circle cx="296" cy="362" r="1.8" fill="#b45309" opacity="0.45" />
        <circle cx="310" cy="332" r="1.4" fill="#b45309" opacity="0.4" />
        <circle cx="302" cy="372" r="1.3" fill="#b45309" opacity="0.4" />
      </g>
    </g>

    {/* front twigs weaving over the eggs */}
    <g fill="none" strokeLinecap="round">
      <path d="M 192 380 C 230 402 270 414 302 414 C 342 414 382 400 412 380" stroke="#4a3a24" strokeWidth="5" />
      <path d="M 214 396 C 250 416 280 422 300 422 C 330 422 360 414 388 396" stroke="#2f2618" strokeWidth="4" />
      <path d="M 210 368 C 250 384 280 396 310 400" stroke="#4a3a24" strokeWidth="3" />
      <path d="M 392 368 C 356 386 326 396 296 402" stroke="#5b4729" strokeWidth="3" />
      <path d="M 192 380 C 230 402 270 414 302 414" stroke="#fbbf24" strokeOpacity="0.22" strokeWidth="2" />
      <path d="M 206 388 C 236 372 260 364 288 360" stroke="#6b5634" strokeWidth="2.4" />
      <path d="M 396 388 C 366 372 342 364 314 360" stroke="#6b5634" strokeWidth="2.4" />
    </g>

    {/* inner ferns framing the nest */}
    <Fern frond={CLUTCH_FERN_LEFT_INNER} fill="#0e2b1f" />
    <Fern frond={CLUTCH_FERN_RIGHT_INNER} fill="#0e2b1f" />

    {/* a soft bloom of warmth over the nest */}
    <ellipse cx="300" cy="366" rx="150" ry="92" fill="url(#xg-clutch-glow)" opacity="0.32" />

    {/* foreground grass */}
    <g fill="#030d09">
      <path d="M 0 480 L 0 452 C 22 460 40 468 56 480 Z" />
      <path d="M 600 480 L 600 450 C 576 460 558 468 542 480 Z" />
      <path d="M 108 480 C 114 466 124 456 138 450 C 132 462 128 472 128 480 Z" />
      <path d="M 488 480 C 482 466 472 456 458 450 C 464 462 468 472 468 480 Z" />
    </g>

    <Flies flies={CLUTCH_FLIES} />
  </svg>
);

/* -------------------------------------------------------------------------- */
/*  Prologue overlay                                                           */
/* -------------------------------------------------------------------------- */

const ART_COMPONENTS: Record<ArtKey, React.FC> = {
  site: SiteArt,
  dodo: DodoArt,
  trial: TrialArt,
  tongues: TonguesArt,
  breach: BreachArt,
  clutch: ClutchArt,
};

export const Prologue: React.FC<PrologueProps> = ({
  open,
  onClose,
  onFinished,
  panels,
  finishLabel = 'Begin',
}) => {
  const list = panels ?? PROLOGUE_PANELS;
  const total = list.length;
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const finishedRef = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Reset to the first panel once the sequence closes, so re-opening starts fresh.
  useEffect(() => {
    if (open) return;
    setIndex(0);
    setDirection('forward');
    finishedRef.current = false;
  }, [open]);

  // Move focus into the dialog on open so Enter/Space act on the sequence, not the title.
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      rootRef.current?.focus({ preventScroll: true });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    // With an onFinished handler the parent owns what happens next (next stage or close).
    if (onFinished) onFinished();
    else onClose();
  }, [onFinished, onClose]);

  const goNext = useCallback(() => {
    if (index >= total - 1) {
      finish();
      return;
    }
    setDirection('forward');
    setIndex((current) => Math.min(current + 1, total - 1));
  }, [index, total, finish]);

  const goBack = useCallback(() => {
    if (index <= 0) return;
    setDirection('back');
    setIndex(index - 1);
  }, [index]);

  const goTo = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(total - 1, target));
      if (clamped === index) return;
      setDirection(clamped > index ? 'forward' : 'back');
      setIndex(clamped);
    },
    [index, total]
  );

  const skip = useCallback(() => {
    onClose();
  }, [onClose]);

  // Capture-phase key handler: runs before the game's window listeners while open.
  // Only keys the prologue actually uses are claimed, and only while it is open.
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const { key, code } = event;
      const root = rootRef.current;

      // Keep Tab cycling inside the dialog so focus never lands on the title screen underneath.
      if (key === 'Tab' || code === 'Tab') {
        if (!root) return;
        const focusables = Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled])'));
        if (focusables.length === 0) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const activeEl = document.activeElement;
        const inside = activeEl instanceof HTMLElement && root.contains(activeEl);
        event.stopPropagation();
        if (event.shiftKey ? !inside || activeEl === first || activeEl === root : !inside || activeEl === last) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
        return;
      }

      const isAdvance =
        key === 'ArrowRight' ||
        code === 'ArrowRight' ||
        key === ' ' ||
        code === 'Space' ||
        key === 'Enter' ||
        code === 'Enter' ||
        code === 'NumpadEnter';
      const isBack = key === 'ArrowLeft' || code === 'ArrowLeft';
      const isEscape = key === 'Escape' || code === 'Escape';
      if (!isAdvance && !isBack && !isEscape) return;

      // Keyboard-focused prologue buttons activate on Enter/Space. We claim the key and click
      // the focused control ourselves so the event never bubbles out to the game's listeners.
      const active = document.activeElement;
      const buttonHasFocus =
        active instanceof HTMLElement && active.tagName === 'BUTTON' && !!root?.contains(active);
      if (
        buttonHasFocus &&
        (key === 'Enter' || key === ' ' || code === 'Enter' || code === 'NumpadEnter' || code === 'Space')
      ) {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) {
          (active as HTMLButtonElement).click();
        }
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (isEscape) {
        skip();
        return;
      }
      if (isBack) {
        goBack();
        return;
      }
      if (event.repeat) return;
      goNext();
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, goNext, goBack, skip]);

  if (!open || total === 0) return null;

  const safeIndex = Math.min(index, total - 1);
  const panel = list[safeIndex] ?? list[0];
  const isClearing = panel.art === 'clutch';
  const accent = isClearing ? '#67e8f9' : '#fbbf24';
  const isLast = safeIndex === total - 1;
  const Art = ART_COMPONENTS[panel.art];
  const caption = PANEL_CAPTIONS[panel.id] ?? 'Site-501';

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="prologue-title"
      data-testid="prologue"
      className="xg-prologue fixed inset-0 z-[70] flex h-full w-full flex-col overflow-hidden bg-[#030a07] text-[#eef5f0] outline-none select-none"
    >
      <style>{PROLOGUE_CSS}</style>

      {/* atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_95%_at_50%_0%,#0a1b15_0%,#050f0b_46%,#020705_100%)]"
      />
      <div
        key={`ambient-${panel.id}`}
        aria-hidden="true"
        className="xg-ambient pointer-events-none absolute inset-0"
        style={{ background: AMBIENT[panel.art] }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage: 'radial-gradient(rgba(173, 226, 203, 0.07) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
          maskImage: 'radial-gradient(ellipse 80% 70% at 50% 46%, rgba(0, 0, 0, 0.85), transparent 78%)',
          WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 46%, rgba(0, 0, 0, 0.85), transparent 78%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 80% at 50% 46%, transparent 38%, rgba(1, 5, 3, 0.5) 84%, rgba(1, 4, 2, 0.88) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#020705] via-[#020705]/70 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#020705]/85 via-[#020705]/30 to-transparent"
      />

      {/* header: brand + skip */}
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-4 px-5 pt-5 max-[360px]:pt-3 sm:px-8 md:px-10 md:pt-7 lg:px-14">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="flex shrink-0 items-center gap-[3px]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#fb923c]" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#67e8f9]" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#a78bfa]" />
          </span>
          <span className="truncate font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.28em] text-[#9ec2ad] sm:text-[11px]">
            Site-501
            <span className="hidden min-[380px]:inline">
              {' '}
              <span className="text-[#4b755c]">/</span> Prologue
            </span>
          </span>
        </div>

        <button
          type="button"
          data-testid="prologue-skip"
          aria-keyshortcuts="Escape"
          onClick={(event) => {
            event.currentTarget.blur();
            skip();
          }}
          className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-2.5 py-1.5 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9ec2ad] transition-colors hover:border-white/20 hover:bg-white/[0.06] hover:text-[#f0fdf4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] sm:px-3 sm:text-[11px]"
        >
          Skip
          <kbd
            aria-hidden="true"
            className="rounded border border-white/15 bg-white/[0.04] px-1.5 py-0.5 font-mono-tabular text-[9px] font-medium tracking-[0.12em] text-[#c6dfd0]"
          >
            Esc
          </kbd>
        </button>
      </header>

      {/* stage */}
      <main className="xg-main relative z-10 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-5 py-4 max-[360px]:py-2.5 sm:px-8 sm:py-6 md:px-10 md:py-8 lg:px-14">
        <div className="flex min-h-full w-full items-center">
          <div
            key={panel.id}
            data-dir={direction}
            data-testid="prologue-panel"
            data-panel-id={panel.id}
            className="xg-panel mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-5 max-[360px]:gap-3 sm:gap-8 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:gap-8 xl:gap-14"
          >
          {/* text */}
          <div className="order-2 min-w-0 md:order-1" aria-live="polite" aria-atomic="true">
            <div className="xg-rise flex items-center gap-3" style={{ animationDelay: '70ms' }}>
              <span
                aria-hidden="true"
                className="h-px w-7 shrink-0 sm:w-9"
                style={{ background: `linear-gradient(90deg, ${accent}, transparent)` }}
              />
              <span
                data-testid="prologue-kicker"
                className="font-mono-tabular text-[10px] font-semibold uppercase leading-none tracking-[0.3em] sm:text-[11px]"
                style={{ color: accent }}
              >
                {panel.kicker}
              </span>
            </div>

            <h2
              id="prologue-title"
              data-testid="prologue-title"
              className="xg-rise mt-4 bg-gradient-to-br from-[#f9fdfa] via-[#eef8f1] to-[#a6d4bd] bg-clip-text font-display text-[clamp(1.9rem,5vw,4.25rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-transparent text-balance sm:mt-5"
              style={{ animationDelay: '130ms' }}
            >
              {panel.title}
            </h2>

            <div
              aria-hidden="true"
              className="xg-rule mt-5 h-px w-24 origin-left sm:mt-6"
              style={{ background: `linear-gradient(90deg, ${accent}, rgba(255, 255, 255, 0.04) 70%, transparent)` }}
            />

            <div className="mt-5 space-y-2.5 sm:mt-6 sm:space-y-3.5">
              {panel.lines.map((line, lineIndex) => (
                <p
                  key={lineIndex}
                  className={`xg-rise text-pretty ${
                    lineIndex === 0
                      ? 'text-[15px] leading-relaxed text-[#d5e7dc] sm:text-[17px]'
                      : 'text-sm leading-relaxed text-[#9dbfa9] sm:text-[15px]'
                  }`}
                  style={{ animationDelay: `${260 + lineIndex * 90}ms` }}
                >
                  {line}
                </p>
              ))}
            </div>
          </div>

          {/* illustration */}
          <div className="xg-motif order-1 min-w-0 md:order-2">
            <div className="relative mx-auto w-full max-w-[250px] max-[360px]:max-w-[190px] sm:max-w-[360px] md:max-w-[420px] lg:max-w-[460px] xl:max-w-[540px]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full opacity-80 blur-2xl"
                style={{ background: MOTIF_GLOW[panel.art] }}
              />
              <div className="relative">
                <Art />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-2 -top-2 h-4 w-4 border-l border-t border-[#67e8f9]/25 sm:-left-3 sm:-top-3 sm:h-5 sm:w-5"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-2 -top-2 h-4 w-4 border-r border-t border-[#67e8f9]/25 sm:-right-3 sm:-top-3 sm:h-5 sm:w-5"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-2 -left-2 h-4 w-4 border-b border-l border-[#67e8f9]/25 sm:-bottom-3 sm:-left-3 sm:h-5 sm:w-5"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-2 -right-2 h-4 w-4 border-b border-r border-[#67e8f9]/25 sm:-bottom-3 sm:-right-3 sm:h-5 sm:w-5"
                />
              </div>
            </div>

            <div className="mx-auto mt-4 hidden w-full max-w-[360px] items-center justify-between gap-3 border-t border-white/[0.06] pt-3 font-mono-tabular text-[9px] uppercase tracking-[0.22em] text-[#71967f] sm:flex md:max-w-[420px] lg:max-w-[460px] xl:max-w-[540px]">
              <span className="min-w-0">
                Fig. {String(safeIndex + 1).padStart(2, '0')} — {caption}
              </span>
              <span aria-hidden="true" className="hidden shrink-0 text-[#4b6b58] lg:inline">
                Site-501
              </span>
            </div>
          </div>
        </div>
        </div>
      </main>

      {/* footer: controls + progress */}
      <footer className="relative z-10 shrink-0 px-5 pb-3 max-[360px]:pb-2 sm:px-8 sm:pb-5 md:px-10 md:pb-7 lg:px-14">
        <div className="mx-auto w-full max-w-6xl">
          <div
            aria-hidden="true"
            className="mb-3 h-px w-full bg-gradient-to-r from-transparent via-white/10 to-transparent sm:mb-4 md:mb-5"
          />
          <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 md:grid-cols-[1fr_auto_1fr] md:gap-6">
            {/* back */}
            <div className="order-1 flex justify-start">
              <button
                type="button"
                data-testid="prologue-back"
                aria-keyshortcuts="ArrowLeft"
                disabled={safeIndex === 0}
                onClick={(event) => {
                  event.currentTarget.blur();
                  goBack();
                }}
                className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-[#2d5742] bg-[#11241c] px-4 py-2.5 text-sm font-semibold text-[#d9efe2] transition-colors hover:bg-[#193529] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] disabled:cursor-default disabled:opacity-35 disabled:hover:bg-[#11241c] sm:px-5"
              >
                <span aria-hidden="true">←</span> Back
              </button>
            </div>

            {/* progress */}
            <div className="order-3 col-span-2 flex flex-col items-center gap-1.5 md:order-2 md:col-span-1">
              <div data-testid="prologue-progress" className="flex items-center gap-3">
                <div className="flex items-center gap-0.5" role="group" aria-label="Prologue progress">
                  {list.map((item, dotIndex) => {
                    const active = dotIndex === safeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={`Go to panel ${dotIndex + 1} of ${total}: ${item.title}`}
                        aria-current={active ? 'step' : undefined}
                        data-testid={`prologue-dot-${dotIndex}`}
                        onClick={(event) => {
                          event.currentTarget.blur();
                          goTo(dotIndex);
                        }}
                        className="group flex h-6 cursor-pointer items-center rounded-sm px-0.5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#67e8f9]"
                      >
                        <span
                          aria-hidden="true"
                          className={`block h-1.5 rounded-full transition-all duration-300 ${
                            active
                              ? 'w-7'
                              : 'w-1.5 bg-[#3d5f4c] group-hover:bg-[#7fa78f]'
                          }`}
                          style={
                            active
                              ? { backgroundColor: accent, boxShadow: `0 0 12px ${accent}66` }
                              : undefined
                          }
                        />
                      </button>
                    );
                  })}
                </div>
                <span
                  data-testid="prologue-count"
                  className="font-mono-tabular text-[10px] tracking-[0.18em] text-[#71967f] sm:text-[11px]"
                >
                  <span className="text-[#f0fdf4]">{String(safeIndex + 1).padStart(2, '0')}</span>
                  <span className="text-[#486754]"> / </span>
                  {String(total).padStart(2, '0')}
                </span>
              </div>
              <span
                aria-hidden="true"
                className="hidden font-mono-tabular text-[9px] uppercase tracking-[0.24em] text-[#5b816b] md:block"
              >
                ← → Navigate · Esc Skip
              </span>
            </div>

            {/* next / begin */}
            <div className="order-2 flex items-center justify-end gap-4 md:order-3">
              <button
                type="button"
                data-testid="prologue-next"
                aria-keyshortcuts="ArrowRight Space Enter"
                onClick={(event) => {
                  event.currentTarget.blur();
                  goNext();
                }}
                className="group inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#22d3ee] px-5 py-2.5 font-display text-[15px] font-bold tracking-wide text-[#051519] shadow-[0_6px_24px_rgba(34,211,238,0.25)] transition-colors hover:bg-[#67e8f9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] sm:px-6 sm:py-3 sm:text-base"
              >
                {isLast ? finishLabel : 'Next'}{' '}
                <span aria-hidden="true" className="inline-block transition-transform duration-200 group-hover:translate-x-0.5">
                  →
                </span>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
