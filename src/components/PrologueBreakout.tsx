import React, { useEffect, useRef, useState } from 'react';
import { SoundEngine } from '../game/audio';
import {
  RECORDED_SCREAM_IDS,
  allProfessorClipIds,
  caughtClip,
  eatenClip,
  murmurClips,
  professorVoicePack,
  recordedScreamId,
  screamClip,
  yellClips,
  type ClippedVoiceLine,
  type RecordedScreamType,
} from '../game/voiceLines';

export interface PrologueBreakoutProps {
  open: boolean;
  /** Called exactly once: escape complete, Skip clicked, or Escape pressed. */
  onDone: () => void;
}

/* -------------------------------------------------------------------------- */
/*  Story data + art direction                                                 */
/* -------------------------------------------------------------------------- */

type Beat = 'tube' | 'hunt' | 'escape';

interface ProfessorSpec {
  id: string;
  name: string;
  quote: string;
  accent: string;
  x: number;
  y: number;
  speed: number;
  tangent: number;
  skin: string;
  hair: string;
  coat: string;
  glasses: boolean;
}

const PROFESSOR_SPECS: ProfessorSpec[] = [
  {
    id: 'halden',
    name: 'Dr. Halden',
    quote: 'It does not read as a seed…',
    accent: '#fbbf24',
    x: 690,
    y: 258,
    speed: 158,
    tangent: 1,
    skin: '#e7c3a0',
    hair: '#d9d4cc',
    coat: '#eef1ea',
    glasses: true,
  },
  {
    id: 'osei',
    name: 'Dr. Osei',
    quote: 'The dodo was never the mission.',
    accent: '#67e8f9',
    x: 962,
    y: 262,
    speed: 166,
    tangent: -1,
    skin: '#7a4a2e',
    hair: '#1c1512',
    coat: '#e9eee7',
    glasses: false,
  },
  {
    id: 'park',
    name: 'Dr. Park',
    quote: 'Tube 3 is gone from the inside.',
    accent: '#a78bfa',
    x: 574,
    y: 566,
    speed: 172,
    tangent: 1,
    skin: '#e6c09b',
    hair: '#171412',
    coat: '#f0f3ec',
    glasses: false,
  },
  {
    id: 'lindqvist',
    name: 'Dr. Lindqvist',
    quote: 'Subject is in the trees.',
    accent: '#fb923c',
    x: 1060,
    y: 400,
    speed: 162,
    tangent: -1,
    skin: '#e9c9ae',
    hair: '#8a6a4a',
    coat: '#edf0e9',
    glasses: false,
  },
];

export interface BreakoutToast {
  id: number;
  name: string;
  quote: string;
  accent: string;
  /** performance.now() when the professor was eaten — drives per-toast expiry. */
  at: number;
}

export interface BreakoutBanner {
  id: number;
  text: string;
  sub: string;
  tone: 'alarm' | 'escape';
}

/** A professor's spoken line, shown as a small caption bubble near the speaker. */
export interface BreakoutSpeech {
  id: number;
  name: string;
  text: string;
  accent: string;
  /** Viewport-space anchor (CSS px) for the bubble's bottom-centre. */
  x: number;
  y: number;
  kind: 'murmur' | 'yell' | 'scream';
  shout: boolean;
  /** performance.now() when spoken — drives per-bubble expiry. */
  at: number;
}

const CSS_TOKENS = {
  amber: '#fbbf24',
  teal: '#67e8f9',
  ember: '#fb923c',
  violet: '#a78bfa',
  red: '#f87171',
  green: '#86efac',
  coat: '#eef1e9',
  ink: '#09120e',
} as const;

const LINEAGE: readonly string[] = [CSS_TOKENS.ember, CSS_TOKENS.teal, CSS_TOKENS.violet];
const TONGUE_SIDE: readonly number[] = [-1, 0, 1];

const WORLD_W = 1200;
const WORLD_H = 680;
const WALL = 28;
const TAU = Math.PI * 2;
const PLAYER_RADIUS = 22;
const PLAYER_SPEED = 240;
const TUBE = { x: 250, y: 368, radius: 100, hold: 77 };
const BEACON = { x: TUBE.x + Math.cos(-0.82) * 107, y: TUBE.y + Math.sin(-0.82) * 107 };
const EXIT_GAP = { y0: 300, y1: 384 };
const LASER_X = 1126;
const EXIT_TRIGGER_X = 1136;
const BITE_RANGE = 88;
const CONTACT_RANGE = 45;
const AUTO_BITE_COOLDOWN = 0.45;
const ATTACK_COOLDOWN = 0.3;
const ATTACK_DUR = 0.28;
const GRAB_DUR = 0.58;
const TOAST_MS = 3000;
const BANNER_MS = 1700;
const SPEECH_MS = 1600;
/** World distance at which a fleeing professor is close enough to yell at the player. */
const YELL_RANGE = 270;

interface Obstacle {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'bench' | 'tank' | 'island' | 'rack' | 'control';
}

const OBSTACLES: Obstacle[] = [
  { id: 'specimen-tank', x: 452, y: 30, w: 300, h: 56, kind: 'tank' },
  // Glass control room under the HUD: keeps professors from hiding behind the objective card.
  { id: 'control-room', x: 28, y: 28, w: 400, h: 160, kind: 'control' },
  { id: 'bench-b', x: 786, y: 142, w: 240, h: 56, kind: 'bench' },
  { id: 'island', x: 512, y: 474, w: 196, h: 54, kind: 'island' },
  // Tucked into the bottom-right corner so professors can't be cornered behind it.
  { id: 'rack', x: 1072, y: 566, w: 96, h: 80, kind: 'rack' },
  { id: 'bench-c', x: 96, y: 552, w: 200, h: 54, kind: 'bench' },
];

const BROKEN_RING_ARCS: Array<{ a0: number; a1: number; r: number; w: number }> = [
  { a0: -2.98, a1: -2.3, r: 110, w: 9 },
  { a0: -2.02, a1: -1.32, r: 110, w: 9 },
  { a0: -0.62, a1: 0.04, r: 110, w: 8 },
  { a0: 0.98, a1: 1.52, r: 110, w: 8 },
  { a0: 2.42, a1: 2.96, r: 110, w: 9 },
];

const BROKEN_FLOOR_SHARDS: Array<{ x: number; y: number; a: number; s: number }> = [
  { x: 356, y: 452, a: 0.5, s: 11 },
  { x: 138, y: 446, a: 2.2, s: 9 },
  { x: 360, y: 294, a: -0.4, s: 8 },
  { x: 150, y: 298, a: 2.9, s: 10 },
  { x: 270, y: 492, a: 1.2, s: 9 },
  { x: 404, y: 384, a: 0.1, s: 7 },
  { x: 108, y: 380, a: 3.4, s: 8 },
];

/* -------------------------------------------------------------------------- */
/*  Small math / draw helpers                                                  */
/* -------------------------------------------------------------------------- */

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const angleDelta = (from: number, to: number) => {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
/** Deterministic-ish blink pattern for small LED details. */
const thetaBlink = (t: number, seed: number) => Math.sin(t * (1.7 + (seed % 5) * 0.6) + seed * 2.3) > 0.1;

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pathRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string
) {
  pathRoundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  stroke: string,
  width = 1
) {
  pathRoundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

/* -------------------------------------------------------------------------- */
/*  Scoped CSS: modal entrance, banner, toast. Reduced-motion safe.            */
/* -------------------------------------------------------------------------- */

const BREAKOUT_CSS = `
.pbk-root { animation: pbk-root-in 320ms ease-out both; }
@keyframes pbk-root-in { from { opacity: 0; } to { opacity: 1; } }
.pbk-intro-scrim {
  background: radial-gradient(ellipse 72% 64% at 50% 48%, rgba(2, 8, 6, 0.46) 0%, rgba(2, 8, 6, 0.72) 58%, rgba(1, 4, 2, 0.88) 100%);
  animation: pbk-fade-in 260ms ease-out both;
}
@keyframes pbk-fade-in { from { opacity: 0; } to { opacity: 1; } }
.pbk-intro-card { animation: pbk-card-in 380ms cubic-bezier(0.22, 0.61, 0.36, 1) both; }
@keyframes pbk-card-in {
  from { opacity: 0; transform: translate3d(0, 16px, 0) scale(0.985); }
  to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}
.pbk-toast { animation: pbk-toast-in 260ms cubic-bezier(0.22, 0.61, 0.36, 1) both; }
@keyframes pbk-toast-in {
  from { opacity: 0; transform: translate3d(0, 12px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
.pbk-banner { animation: pbk-banner 1700ms cubic-bezier(0.2, 0.7, 0.3, 1) both; }
@keyframes pbk-banner {
  0% { opacity: 0; transform: translate3d(0, 14px, 0) scale(0.93); }
  12% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
  76% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
  100% { opacity: 0; transform: translate3d(0, -8px, 0) scale(1.03); }
}
.pbk-banner-alarm {
  color: #fde68a;
  text-shadow: 0 0 26px rgba(248, 113, 113, 0.8), 0 0 70px rgba(251, 191, 36, 0.45), 0 2px 0 rgba(0, 0, 0, 0.5);
}
.pbk-banner-escape {
  color: #bbf7d0;
  text-shadow: 0 0 26px rgba(52, 211, 153, 0.75), 0 0 70px rgba(134, 239, 172, 0.45), 0 2px 0 rgba(0, 0, 0, 0.5);
}
.pbk-fade-overlay {
  opacity: 0;
  transition: opacity 800ms linear;
  background: radial-gradient(ellipse at 62% 52%, #5fe3a8 0%, #2bb377 34%, #12643f 68%, #062b1b 100%);
}
.pbk-escaping .pbk-fade-overlay { opacity: 1; }
.pbk-speech {
  position: absolute;
  z-index: 55;
  max-width: min(264px, 74vw);
  pointer-events: none;
  transform: translate(-50%, -100%);
  animation: pbk-speech-in 200ms cubic-bezier(0.22, 0.61, 0.36, 1) both;
}
@keyframes pbk-speech-in {
  from { opacity: 0; transform: translate(-50%, calc(-100% + 7px)) scale(0.96); }
  to { opacity: 1; transform: translate(-50%, -100%) scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .pbk-root,
  .pbk-root *,
  .pbk-root *::before,
  .pbk-root *::after {
    animation: none !important;
    transition: none !important;
  }
}
`;

/* -------------------------------------------------------------------------- */
/*  Breakout component                                                         */
/* -------------------------------------------------------------------------- */

interface BreakoutCallbacks {
  onBeat: (beat: Beat) => void;
  onIntegrity: (value: number) => void;
  onEaten: (id: string) => void;
  onIntroChange: (open: boolean) => void;
  onToast: (toast: BreakoutToast) => void;
  onBanner: (banner: BreakoutBanner) => void;
  onSpeech: (speech: BreakoutSpeech) => void;
  onDone: () => void;
}

interface BreakoutApi {
  dismissIntro: () => void;
  skip: () => void;
  destroy: () => void;
}

export const PrologueBreakout: React.FC<PrologueBreakoutProps> = ({ open, onDone }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<BreakoutApi | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const [beat, setBeat] = useState<Beat>('tube');
  const [integrity, setIntegrity] = useState(100);
  const [eatenIds, setEatenIds] = useState<string[]>([]);
  const [toasts, setToasts] = useState<BreakoutToast[]>([]);
  const [banner, setBanner] = useState<BreakoutBanner | null>(null);
  const [speech, setSpeech] = useState<BreakoutSpeech[]>([]);
  const [introOpen, setIntroOpen] = useState(true);

  // Clear stale HUD once closed so a re-open starts clean.
  useEffect(() => {
    if (open) return;
    setBeat('tube');
    setIntegrity(100);
    setEatenIds([]);
    setToasts([]);
    setBanner(null);
    setSpeech([]);
    setIntroOpen(true);
  }, [open]);

  // Toasts stack (newest first) and expire individually, so rapid catches never lose a line.
  useEffect(() => {
    if (!open || toasts.length === 0) return;
    const timer = window.setInterval(() => {
      const now = performance.now();
      setToasts((prev) => {
        const next = prev.filter((toast) => now - toast.at < TOAST_MS);
        return next.length === prev.length ? prev : next;
      });
    }, 140);
    return () => window.clearInterval(timer);
  }, [open, toasts.length]);

  // Banner auto-dismiss (matches the 1700ms CSS animation).
  useEffect(() => {
    if (!open || !banner) return;
    const timer = window.setTimeout(
      () => setBanner((current) => (current && current.id === banner.id ? null : current)),
      BANNER_MS
    );
    return () => window.clearTimeout(timer);
  }, [open, banner]);

  // Speech captions (murmurs, fleeing yells, the shatter screams) live ~1.6s each.
  useEffect(() => {
    if (!open || speech.length === 0) return;
    const timer = window.setInterval(() => {
      const now = performance.now();
      setSpeech((prev) => {
        const next = prev.filter((bubble) => now - bubble.at < SPEECH_MS);
        return next.length === prev.length ? prev : next;
      });
    }, 120);
    return () => window.clearInterval(timer);
  }, [open, speech.length]);

  // Game lifecycle.
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;

    setBeat('tube');
    setIntegrity(100);
    setEatenIds([]);
    setToasts([]);
    setBanner(null);
    setSpeech([]);
    setIntroOpen(true);

    // One audio engine per open breakout. It carries the professors' voices + one-shot SFX;
    // voice/SFX nodes go straight to the master bus, so we park its ambient bus at zero
    // (phase 'gameover' is the silent profile) and let the game engine's frozen room tone
    // remain the only background bed while the breakout is up.
    const audio = new SoundEngine();
    audio.preloadVoiceClips([...allProfessorClipIds(), ...RECORDED_SCREAM_IDS]);
    audio.updateAmbient(0, {
      biomeId: 'canopy',
      weatherKind: 'clear',
      weatherIntensity: 0,
      phase: 'gameover',
      modalFrozen: true,
    });

    const game = createBreakoutGame(canvas, root, audio, {
      onBeat: setBeat,
      onIntegrity: setIntegrity,
      onEaten: (id) => setEatenIds((prev) => (prev.includes(id) ? prev : [...prev, id])),
      onIntroChange: setIntroOpen,
      onToast: (toast) => setToasts((prev) => [...prev.slice(-2), toast]),
      onBanner: setBanner,
      onSpeech: (bubble) => setSpeech((prev) => [...prev.slice(-5), bubble]),
      onDone: () => onDoneRef.current(),
    });
    apiRef.current = game;
    return () => {
      if (apiRef.current === game) apiRef.current = null;
      game.destroy();
      audio.dispose();
    };
  }, [open]);

  if (!open) return null;

  const eaten = eatenIds.length;
  const objective = beat === 'tube' ? 'BREAK THE TUBE' : beat === 'hunt' ? `EAT THE PROFESSORS ${eaten}/4` : 'GET OUT';
  const tubePips = Math.ceil(integrity / 20);

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Prologue breakout"
      data-testid="prologue-breakout"
      className="pbk-root fixed inset-0 z-[70] flex h-full w-full flex-col overflow-hidden bg-[#030a07] text-[#eef5f0] outline-none select-none"
    >
      <style>{BREAKOUT_CSS}</style>

      {/* static backdrop behind the letterboxed arena (cheap, compositor-only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background: 'radial-gradient(ellipse 95% 85% at 50% 46%, #0b1d17 0%, #061310 46%, #020806 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 opacity-50"
        style={{
          backgroundImage: 'radial-gradient(rgba(173, 226, 203, 0.08) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
          maskImage: 'radial-gradient(ellipse 80% 70% at 50% 46%, rgba(0, 0, 0, 0.85), transparent 78%)',
          WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 46%, rgba(0, 0, 0, 0.85), transparent 78%)',
        }}
      />

      {/* The canvas is sized to the fitted 1200x680 arena (letterboxed by CSS) in resize(). */}
      <canvas
        ref={canvasRef}
        data-testid="breakout-canvas"
        aria-hidden="true"
        className="absolute z-[1] cursor-crosshair touch-none shadow-[0_0_90px_rgba(0,0,0,0.55)]"
        style={{ left: 0, top: 0, width: '100%', height: '100%' }}
      />

      {/* full-viewport green escape wash; fades over 0.8s via CSS when .pbk-escaping is set */}
      <div aria-hidden="true" className="pbk-fade-overlay pointer-events-none absolute inset-0 z-40" />

      {/* soft vignette + HUD legibility scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[5]"
        style={{
          background:
            'radial-gradient(ellipse 92% 82% at 50% 48%, transparent 44%, rgba(1, 5, 3, 0.42) 86%, rgba(1, 4, 2, 0.78) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-[6] h-32 bg-gradient-to-b from-[#020705]/80 via-[#020705]/25 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[6] h-28 bg-gradient-to-t from-[#020705]/85 via-[#020705]/[0.35] to-transparent"
      />

      {/* HUD */}
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4 md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div
            data-testid="breakout-hud"
            className="min-w-0 rounded-xl border border-[#67e8f9]/[0.15] bg-[#04100b]/[0.88] px-3 py-2.5 shadow-[0_12px_34px_rgba(0,0,0,0.5)] sm:px-4 sm:py-3"
          >
            <div className="flex items-center gap-2 font-mono-tabular text-[9px] font-semibold uppercase leading-none tracking-[0.26em] text-[#fbbf24] sm:text-[10px]">
              <span aria-hidden="true" className="flex items-center gap-[3px]">
                <span className="h-1 w-1 rounded-full bg-[#fb923c]" />
                <span className="h-1 w-1 rounded-full bg-[#67e8f9]" />
                <span className="h-1 w-1 rounded-full bg-[#a78bfa]" />
              </span>
              SITE-501 · TRIAL 14
            </div>
            <div className="mt-2 font-mono-tabular text-[8px] font-semibold uppercase tracking-[0.24em] text-[#7ea18b] sm:text-[9px]">
              Objective
            </div>
            <div
              data-testid="breakout-objective"
              aria-live="polite"
              className="font-display text-[17px] font-extrabold uppercase leading-[1.05] tracking-[-0.01em] text-[#f6fbf7] sm:text-[21px]"
            >
              {objective}
            </div>

            {beat === 'tube' ? (
              <div className="mt-2.5">
                <div className="flex items-center justify-between gap-4 font-mono-tabular text-[8px] uppercase tracking-[0.2em] text-[#9ec2ad] sm:text-[9px]">
                  <span>Glass integrity</span>
                  <span data-testid="breakout-integrity" className="font-semibold text-[#fbbf24]">
                    {integrity}%
                  </span>
                </div>
                <div data-testid="breakout-pips" className="mt-1.5 flex gap-1" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span
                      key={i}
                      className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                        i < tubePips ? 'bg-[#fbbf24]' : 'bg-[#fbbf24]/[0.15]'
                      }`}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-2.5">
                <div
                  data-testid="breakout-pips"
                  className="flex items-center gap-1.5"
                  role="group"
                  aria-label={`Professors eaten: ${eaten} of 4`}
                >
                  {PROFESSOR_SPECS.map((spec) => {
                    const done = eatenIds.includes(spec.id);
                    return (
                      <span
                        key={spec.id}
                        data-testid={`breakout-pip-${spec.id}`}
                        title={spec.name}
                        className={`h-2 w-2 rounded-full transition-all duration-300 ${
                          done ? 'scale-110' : 'bg-white/[0.15]'
                        }`}
                        style={done ? { backgroundColor: spec.accent, boxShadow: `0 0 10px ${spec.accent}88` } : undefined}
                      />
                    );
                  })}
                  <span className="ml-1 font-mono-tabular text-[9px] tracking-[0.12em] text-[#c6dfd0] sm:text-[10px]">
                    {eaten}/4
                  </span>
                </div>
                <div
                  data-testid="breakout-names"
                  className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono-tabular text-[8px] uppercase tracking-[0.12em] sm:text-[9px]"
                >
                  {PROFESSOR_SPECS.map((spec, idx) => {
                    const done = eatenIds.includes(spec.id);
                    return (
                      <React.Fragment key={spec.id}>
                        {idx > 0 && (
                          <span aria-hidden="true" className="text-[#3f5d4c]">
                            ·
                          </span>
                        )}
                        <span className={done ? 'text-[#4b6b58] line-through' : 'text-[#b6d2c0]'}>{spec.name}</span>
                      </React.Fragment>
                    );
                  })}
                </div>
                {eaten >= 4 && (
                  <div
                    data-testid="breakout-hunt-complete"
                    className="mt-2 font-mono-tabular text-[8px] font-semibold uppercase tracking-[0.18em] text-[#86efac] sm:text-[9px]"
                  >
                    EAT THE PROFESSORS 4/4
                  </div>
                )}
                {eaten >= 4 && (
                  <div
                    data-testid="breakout-exit-hint"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-[#34d399]/40 bg-[#34d399]/10 px-2 py-1 font-mono-tabular text-[9px] font-semibold uppercase tracking-[0.2em] text-[#86efac] sm:text-[10px]"
                  >
                    INTO THE TREES →
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="breakout-skip"
            aria-keyshortcuts="Escape"
            onClick={(event) => {
              event.currentTarget.blur();
              apiRef.current?.skip();
            }}
            className="pointer-events-auto inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-[#04100b]/[0.88] px-2.5 py-2 font-mono-tabular text-[9px] font-semibold uppercase tracking-[0.2em] text-[#c6dfd0] transition-colors hover:border-white/25 hover:bg-[#0c1c16] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] sm:px-3 sm:text-[10px]"
          >
            Skip
            <kbd
              aria-hidden="true"
              className="rounded border border-white/[0.15] bg-white/[0.04] px-1.5 py-0.5 font-mono-tabular text-[8px] font-medium tracking-[0.1em] text-[#c6dfd0] sm:text-[9px]"
            >
              Esc
            </kbd>
          </button>
        </div>

        <div className="flex w-full flex-col items-center gap-2 sm:gap-2.5">
          {toasts.length > 0 && (
            <div className="flex w-full flex-col items-center gap-1.5" aria-live="polite">
              {[...toasts].reverse().map((toast, index) => (
                <div
                  key={toast.id}
                  data-testid={index === 0 ? 'breakout-toast' : 'breakout-toast-old'}
                  role="status"
                  className="pbk-toast pointer-events-none w-full max-w-[520px] rounded-xl border border-white/10 bg-[#04100b]/[0.92] px-3.5 py-2 shadow-[0_16px_40px_rgba(0,0,0,0.55)] sm:px-4 sm:py-2.5"
                  style={{ borderLeftColor: toast.accent, borderLeftWidth: 2 }}
                >
                  <div className="flex items-center gap-2 font-mono-tabular text-[8px] font-semibold uppercase tracking-[0.26em] text-[#fbbf24] sm:text-[9px]">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: toast.accent }} />
                    {toast.name} — caught
                  </div>
                  <div className="mt-0.5 font-display text-[15px] font-bold leading-snug text-[#f4fbf6] sm:text-[16px]">
                    “{toast.quote}”
                  </div>
                </div>
              ))}
            </div>
          )}
          <div
            data-testid="breakout-hint"
            className="pointer-events-none rounded-full border border-white/[0.07] bg-[#04100b]/75 px-3 py-1.5 text-center font-mono-tabular text-[8px] leading-relaxed tracking-[0.14em] text-[#9ec2ad] sm:text-[9px] md:text-[10px]"
          >
            WASD / arrows — move · Space / click — attack · Skip — skip
          </div>
        </div>
      </div>

      {/* Professor speech captions: real DOM text (accessible + testable), anchored near the speaker. */}
      {speech.map((bubble) => (
        <div
          key={bubble.id}
          data-testid="breakout-speech"
          data-speaker={bubble.name}
          data-kind={bubble.kind}
          role="status"
          aria-live="polite"
          className="pbk-speech"
          style={{ left: `${bubble.x}px`, top: `${bubble.y}px` }}
        >
          <div
            className="pointer-events-none rounded-xl border bg-[#04100b]/[0.93] px-2.5 py-1.5 shadow-[0_10px_26px_rgba(0,0,0,0.55)]"
            style={{
              borderColor: bubble.shout ? `${bubble.accent}99` : `${bubble.accent}55`,
              boxShadow: bubble.shout
                ? `0 0 22px ${bubble.accent}33, 0 10px 26px rgba(0, 0, 0, 0.55)`
                : undefined,
            }}
          >
            <div
              className="flex items-center gap-1.5 font-mono-tabular text-[8px] font-semibold uppercase leading-none tracking-[0.22em]"
              style={{ color: bubble.accent }}
            >
              <span aria-hidden="true" className="h-1 w-1 rounded-full" style={{ backgroundColor: bubble.accent }} />
              {bubble.name}
            </div>
            <div className="mt-1 font-display text-[12px] font-bold leading-snug text-[#f6fbf7] sm:text-[13px]">
              {bubble.text}
            </div>
          </div>
          <span
            aria-hidden="true"
            className="mx-auto -mt-px block h-1.5 w-1.5 rotate-45 border-b border-r bg-[#04100b]"
            style={{ borderColor: bubble.shout ? `${bubble.accent}99` : `${bubble.accent}55` }}
          />
        </div>
      ))}

      {/* Intro card: above the canvas, below the HUD so Skip stays clickable. */}
      {introOpen && (
        <div
          data-testid="breakout-intro"
          className="pbk-intro-scrim absolute inset-0 z-10 flex items-center justify-center px-4 py-16 sm:px-6"
        >
          <div className="pbk-intro-card relative max-h-[calc(100dvh-5.5rem)] w-full max-w-[560px] overflow-y-auto rounded-2xl border border-[#67e8f9]/20 bg-[#07130f]/95 px-5 py-5 shadow-[0_34px_90px_rgba(0,0,0,0.72)] sm:px-8 sm:py-7">
            <div
              aria-hidden="true"
              className="absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-[#67e8f9]/50 to-transparent sm:inset-x-8"
            />
            <div className="flex items-center gap-2 font-mono-tabular text-[8px] font-semibold uppercase tracking-[0.28em] text-[#fbbf24] sm:text-[9px]">
              <span aria-hidden="true" className="flex items-center gap-[3px]">
                <span className="h-1 w-1 rounded-full bg-[#fb923c]" />
                <span className="h-1 w-1 rounded-full bg-[#67e8f9]" />
                <span className="h-1 w-1 rounded-full bg-[#a78bfa]" />
              </span>
              SITE-501 · TRIAL 14
            </div>
            <h2 className="mt-2.5 font-display text-[clamp(1.45rem,3.4vw,2.35rem)] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#f7fcf9]">
              TRIAL 14 — you are what came out of the tube.
            </h2>
            <p className="mt-3 max-w-[48ch] text-[13px] leading-relaxed text-[#b9d3c2] sm:text-sm">
              One clean sample. One dodo that never came back. Now there is a dark mass in the glass with three
              tongues — and four professors on the wrong side of the ring. Break out before they find the door.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-[#fbbf24]/25 bg-[#fbbf24]/[0.06] px-3 py-2.5">
              <span className="font-mono-tabular text-[8px] font-semibold uppercase tracking-[0.24em] text-[#fbbf24] sm:text-[9px]">
                Objective
              </span>
              <span className="font-display text-base font-extrabold tracking-tight text-[#fde68a] sm:text-lg">
                BREAK THE TUBE
              </span>
              <span className="ml-auto font-mono-tabular text-[8px] uppercase tracking-[0.18em] text-[#9ec2ad] sm:text-[9px]">
                Space / click — 5 hits
              </span>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
              <button
                type="button"
                data-testid="breakout-start"
                onClick={(event) => {
                  event.currentTarget.blur();
                  apiRef.current?.dismissIntro();
                }}
                className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#22d3ee] px-5 py-2.5 font-display text-[15px] font-bold tracking-wide text-[#051519] shadow-[0_6px_24px_rgba(34,211,238,0.3)] transition-colors hover:bg-[#67e8f9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] sm:px-6 sm:py-3 sm:text-base"
              >
                Break out
                <span aria-hidden="true" className="inline-block">
                  →
                </span>
              </button>
              <span className="font-mono-tabular text-[8px] uppercase tracking-[0.18em] text-[#7ea18b] sm:text-[9px]">
                or press{' '}
                <kbd className="rounded border border-white/[0.15] bg-white/[0.04] px-1.5 py-0.5 text-[#c6dfd0]">Enter</kbd>{' '}
                /{' '}
                <kbd className="rounded border border-white/[0.15] bg-white/[0.04] px-1.5 py-0.5 text-[#c6dfd0]">Space</kbd>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Big alarm / escape banner */}
      {banner && (
        <div
          data-testid="breakout-banner"
          role="status"
          aria-live="assertive"
          className="pointer-events-none absolute inset-x-0 top-[24%] z-50 flex flex-col items-center gap-1.5 px-4 text-center sm:top-[26%]"
        >
          <div
            className={`pbk-banner font-display text-[clamp(2rem,7vw,4.6rem)] font-extrabold uppercase leading-[0.95] tracking-[-0.02em] ${
              banner.tone === 'alarm' ? 'pbk-banner-alarm' : 'pbk-banner-escape'
            }`}
          >
            {banner.text}
          </div>
          <div className="font-mono-tabular text-[9px] font-semibold uppercase tracking-[0.34em] text-[#f4e6c8] sm:text-[11px]">
            {banner.sub}
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Canvas game engine (single rAF loop; all state local to the factory)       */
/* -------------------------------------------------------------------------- */

type ProfPhase = 'idle' | 'flee' | 'cower' | 'grabbed' | 'eaten';

interface Prof extends ProfessorSpec {
  radius: number;
  phase: ProfPhase;
  cowerT: number;
  cowerCooldown: number;
  panicT: number;
  /** Brief burst of speed right after a colleague is eaten (they scatter). */
  alertT: number;
  facing: number;
  bob: number;
  grabFromX: number;
  grabFromY: number;
}

interface Crack {
  pts: Array<{ x: number; y: number }>;
  w: number;
}

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  life: number;
  max: number;
  tone: 'ice' | 'amber' | 'red';
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

interface Chomp {
  x: number;
  y: number;
  t: number;
  color: string;
}

interface TongueGeo {
  rx: number;
  ry: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  half: number;
  ext: number;
  color: string;
}

interface DustMote {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  color: string;
}

interface ProjectileAttack {
  t: number;
  dur: number;
  aim: number;
  grabId: string | null;
  kind: 'glass' | 'whip' | 'grab';
}

interface GrabState {
  profId: string;
  t: number;
  dur: number;
  fromX: number;
  fromY: number;
}

/** A professor voice clip queued on game time (so pauses pause the voices too). */
interface VoiceEvent {
  at: number;
  profId: string;
  /** Clip id under public/voices/ (e.g. halden_murmur_1). */
  clipId: string;
  text: string;
  distance: number;
  kind: 'murmur' | 'yell' | 'scream';
}

/**
 * A recorded scream layer queued on game time (no caption): the dragged-in "scream"
 * that starts a beat after the capture and carries into the chomp. The capture shriek
 * and the dying wail are played straight away in startGrab / the eaten block.
 */
interface ScreamLayer {
  at: number;
  profId: string;
  type: RecordedScreamType;
  gain: number;
  distance: number;
}

function normalizeKey(event: KeyboardEvent): string | null {
  switch (event.code) {
    case 'Space':
      return 'Space';
    case 'Enter':
    case 'NumpadEnter':
      return 'Enter';
    case 'Escape':
      return 'Escape';
    case 'ArrowUp':
    case 'ArrowDown':
    case 'ArrowLeft':
    case 'ArrowRight':
      return event.code;
    case 'KeyW':
      return 'KeyW';
    case 'KeyA':
      return 'KeyA';
    case 'KeyS':
      return 'KeyS';
    case 'KeyD':
      return 'KeyD';
    default:
      break;
  }
  const key = event.key;
  if (key === ' ' || key === 'Spacebar') return 'Space';
  if (key === 'Enter') return 'Enter';
  if (key === 'Escape' || key === 'Esc') return 'Escape';
  if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') return key;
  if (key.length === 1) {
    const lower = key.toLowerCase();
    if (lower === 'w') return 'KeyW';
    if (lower === 'a') return 'KeyA';
    if (lower === 's') return 'KeyS';
    if (lower === 'd') return 'KeyD';
  }
  return null;
}

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

function createBreakoutGame(
  canvas: HTMLCanvasElement,
  root: HTMLElement,
  audio: SoundEngine,
  cb: BreakoutCallbacks
): BreakoutApi {
  const maybeCtx = canvas.getContext('2d', { alpha: false });
  if (!maybeCtx) {
    let done = false;
    return {
      dismissIntro: () => {},
      skip: () => {
        if (!done) {
          done = true;
          cb.onDone();
        }
      },
      destroy: () => {},
    };
  }
  const mainCtx: CanvasRenderingContext2D = maybeCtx;
  let ctx: CanvasRenderingContext2D = mainCtx;
  let staticBg: HTMLCanvasElement | null = null;

  /* ----------------------------- reduced motion ---------------------------- */
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = mq.matches;
  const onReducedChange = () => {
    reduced = mq.matches;
  };
  mq.addEventListener?.('change', onReducedChange);

  /* -------------------------------- state ---------------------------------- */
  let finished = false;
  let destroyed = false;
  let running = true;
  let raf = 0;
  let lastNow = 0;
  let time = 0;
  let intro = true;
  let phase: 'tube' | 'hunt' | 'escape' | 'escaping' = 'tube';
  let integrity = 100;
  let hits = 0;
  let eatenCount = 0;
  let exitUnlocked = false;
  let escapeT = 0;
  let shake = 0;
  let flash = 0;
  let flashRgb = '255, 200, 120';
  let toastSeq = 0;
  let bannerSeq = 0;
  let speechSeq = 0;
  let murmurTimer = 0.45;
  let fleeYellTimer = 0;
  let lastMurmurSpeaker = '';
  const lastLineByKey: Record<string, string> = {};
  const voiceQueue: VoiceEvent[] = [];
  const screamQueue: ScreamLayer[] = [];
  let attackCooldown = 0;
  let contactCooldown = 0;
  let attack: ProjectileAttack | null = null;
  let grab: GrabState | null = null;
  let mouseDown = false;
  let ro: ResizeObserver | null = null;
  const keys = new Set<string>();
  const pointer = { x: TUBE.x + 150, y: TUBE.y, active: false };

  const player = { x: TUBE.x, y: TUBE.y, aim: 0, radius: PLAYER_RADIUS };

  let cracks: Crack[] = [];
  let shards: Shard[] = [];
  let sparks: Spark[] = [];
  let chomps: Chomp[] = [];
  const trails: Array<Array<{ x: number; y: number }>> = [[], [], []];

  const professors: Prof[] = PROFESSOR_SPECS.map((spec) => ({
    ...spec,
    radius: 16,
    phase: 'idle',
    cowerT: 0,
    cowerCooldown: rand(1.6, 3.4),
    panicT: 0,
    alertT: 0,
    facing: 0,
    bob: rand(0, TAU),
    grabFromX: spec.x,
    grabFromY: spec.y,
  }));

  const view = { cssW: 1, cssH: 1, dpr: 1, scale: 1, offX: 0, offY: 0 };

  // Decorative floor grime / scratches + drifting dust, seeded for a stable scene.
  const rng = makeRng(50109802);
  const grime: Array<{ x: number; y: number; w: number; a: number; kind: 'dot' | 'line' }> = [];
  for (let i = 0; i < 46; i += 1) {
    grime.push({
      x: WALL + 14 + rng() * (WORLD_W - WALL * 2 - 28),
      y: WALL + 14 + rng() * (WORLD_H - WALL * 2 - 28),
      w: rng() * 26 + 6,
      a: rng() * 0.05 + 0.015,
      kind: rng() > 0.6 ? 'line' : 'dot',
    });
  }
  const dust: DustMote[] = [];
  for (let i = 0; i < 22; i += 1) {
    dust.push({
      x: WALL + rng() * (WORLD_W - WALL * 2),
      y: WALL + rng() * (WORLD_H - WALL * 2),
      r: 0.8 + rng() * 1.4,
      phase: rng() * TAU,
      speed: 0.12 + rng() * 0.28,
      color: rng() > 0.55 ? '#67e8f9' : '#fde047',
    });
  }

  /* ------------------------------ glow sprites ----------------------------- */
  // Pre-rendered radial falloffs + a cached static lab background keep the per-frame cost
  // to blits and a handful of dynamic shapes, which matters a lot at DPR 2.
  const makeGlowSprite = (rgb: string) => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g2 = c.getContext('2d');
    if (g2) {
      const g = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, `rgba(${rgb}, 1)`);
      g.addColorStop(0.55, `rgba(${rgb}, 0.38)`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      g2.fillStyle = g;
      g2.fillRect(0, 0, 128, 128);
    }
    return c;
  };
  const glowTealSprite = makeGlowSprite('103, 232, 249');
  const glowAmberSprite = makeGlowSprite('251, 191, 36');
  const glowRedSprite = makeGlowSprite('248, 113, 113');
  const glowGreenSprite = makeGlowSprite('52, 211, 153');
  const glowPaleSprite = makeGlowSprite('190, 240, 255');

  function drawGlowSprite(sprite: HTMLCanvasElement, x: number, y: number, radius: number, alpha: number) {
    const a = clamp(alpha, 0, 1);
    if (a <= 0.003) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  /* ------------------------------- layout ---------------------------------- */
  // Fit the 1200x680 arena inside the dialog, letterboxed by CSS. Sizing the canvas to the
  // arena rect (instead of the whole viewport) keeps portrait/odd aspect ratios cheap and lets
  // the static CSS backdrop frame the scene.
  function resize() {
    const host = root.getBoundingClientRect();
    const availW = Math.max(1, host.width);
    const availH = Math.max(1, host.height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const scale = Math.min(availW / WORLD_W, availH / WORLD_H);
    const arenaW = WORLD_W * scale;
    const arenaH = WORLD_H * scale;
    const left = (availW - arenaW) / 2;
    const top = (availH - arenaH) / 2;
    view.cssW = arenaW;
    view.cssH = arenaH;
    view.dpr = dpr;
    view.scale = scale;
    view.offX = 0;
    view.offY = 0;
    canvas.style.left = `${left}px`;
    canvas.style.top = `${top}px`;
    canvas.style.width = `${arenaW}px`;
    canvas.style.height = `${arenaH}px`;
    const pw = Math.max(1, Math.round(arenaW * dpr));
    const ph = Math.max(1, Math.round(arenaH * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
  }

  function toWorld(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.offX) / (view.scale || 1),
      y: (clientY - rect.top - view.offY) / (view.scale || 1),
    };
  }

  /* ------------------------------ game helpers ----------------------------- */
  function finish() {
    if (finished || destroyed) return;
    finished = true;
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    voiceQueue.length = 0;
    screamQueue.length = 0;
    keys.clear();
    mouseDown = false;
    cb.onDone();
  }

  function dismissIntro() {
    if (!intro) return;
    intro = false;
    cb.onIntroChange(false);
    // First user gesture: unlock the voice engine and let the lab wake up.
    audio.unlock();
    murmurTimer = 0.35 + Math.random() * 0.3;
    keys.clear();
    mouseDown = false;
    root.focus({ preventScroll: true });
  }

  function moveVector() {
    const x =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const y =
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    if (x === 0 && y === 0) return { x: 0, y: 0 };
    const len = Math.hypot(x, y);
    return { x: x / len, y: y / len };
  }

  function resolveObstacles(body: { x: number; y: number }, radius: number) {
    for (let pass = 0; pass < 2; pass += 1) {
      for (const ob of OBSTACLES) {
        const cx = clamp(body.x, ob.x, ob.x + ob.w);
        const cy = clamp(body.y, ob.y, ob.y + ob.h);
        let dx = body.x - cx;
        let dy = body.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= radius * radius) continue;
        if (d2 > 0.0001) {
          const d = Math.sqrt(d2);
          body.x = cx + (dx / d) * radius;
          body.y = cy + (dy / d) * radius;
        } else {
          const left = body.x - ob.x;
          const right = ob.x + ob.w - body.x;
          const top = body.y - ob.y;
          const bottom = ob.y + ob.h - body.y;
          const m = Math.min(left, right, top, bottom);
          if (m === left) body.x = ob.x - radius;
          else if (m === right) body.x = ob.x + ob.w + radius;
          else if (m === top) body.y = ob.y - radius;
          else body.y = ob.y + ob.h + radius;
        }
      }
    }
  }

  function clampWalls(body: { x: number; y: number }, radius: number, exitOpen: boolean) {
    body.x = clamp(body.x, WALL + radius, WORLD_W - WALL - radius);
    body.y = clamp(body.y, WALL + radius, WORLD_H - WALL - radius);
    const inLane = body.y > EXIT_GAP.y0 + radius && body.y < EXIT_GAP.y1 - radius;
    if (inLane) {
      const maxX = exitOpen ? WORLD_W - WALL - radius + 10 : LASER_X - radius - 4;
      body.x = clamp(body.x, WALL + radius, maxX);
    }
  }

  function spawnSparks(x: number, y: number, count: number, colors: string[], speed: number, life: number, size: number) {
    const n = reduced ? Math.max(2, Math.ceil(count * 0.35)) : count;
    for (let i = 0; i < n; i += 1) {
      const a = rand(0, TAU);
      const sp = rand(speed * 0.3, speed);
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        max: rand(life * 0.55, life),
        size: rand(size * 0.55, size),
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
    if (sparks.length > 260) sparks.splice(0, sparks.length - 260);
  }

  function addCracks(baseAngle: number) {
    for (let b = 0; b < 2; b += 1) {
      const pts: Array<{ x: number; y: number }> = [];
      let r = TUBE.radius - 4;
      let a = baseAngle + rand(-0.42, 0.42);
      pts.push({ x: TUBE.x + Math.cos(a) * r, y: TUBE.y + Math.sin(a) * r });
      const steps = 4 + Math.floor(Math.random() * 3);
      for (let i = 0; i < steps; i += 1) {
        r -= rand(9, 17);
        a += rand(-0.28, 0.28);
        const nx = -Math.sin(a);
        const ny = Math.cos(a);
        const off = rand(-7, 7);
        pts.push({ x: TUBE.x + Math.cos(a) * r + nx * off, y: TUBE.y + Math.sin(a) * r + ny * off });
      }
      cracks.push({ pts, w: rand(1.2, 2.2) });
      if (b === 0 && Math.random() < 0.85) {
        const from = pts[2 + Math.floor(Math.random() * 2)] ?? pts[0];
        const fa = a + rand(0.4, 0.85) * (Math.random() < 0.5 ? -1 : 1);
        let fr = Math.hypot(from.x - TUBE.x, from.y - TUBE.y);
        const fork = [{ x: from.x, y: from.y }];
        for (let k = 0; k < 3; k += 1) {
          fr -= rand(7, 12);
          fork.push({ x: TUBE.x + Math.cos(fa + rand(-0.16, 0.16)) * fr, y: TUBE.y + Math.sin(fa + rand(-0.16, 0.16)) * fr });
        }
        cracks.push({ pts: fork, w: rand(0.9, 1.5) });
      }
    }
    if (cracks.length > 26) cracks = cracks.slice(cracks.length - 26);
  }

  /* ------------------------------- voices ---------------------------------- */
  function voicePan(prof: Prof) {
    // Pan by the speaker's place across the arena, clamped away from hard L/R.
    return clamp((prof.x / WORLD_W) * 2 - 1, -0.9, 0.9);
  }

  function pickClip(lines: ClippedVoiceLine[], key: string): ClippedVoiceLine {
    let line = lines[Math.floor(Math.random() * lines.length)];
    for (let guard = 0; guard < 4 && line && line.id === lastLineByKey[key]; guard += 1) {
      line = lines[Math.floor(Math.random() * lines.length)];
    }
    if (line) lastLineByKey[key] = line.id;
    return line;
  }

  function showSpeech(prof: Prof, text: string, kind: BreakoutSpeech['kind']) {
    const rect = canvas.getBoundingClientRect();
    const scale = rect.width / WORLD_W || 1;
    const rawX = rect.left + prof.x * scale;
    const rawY = rect.top + (prof.y - 44) * scale - 6;
    const marginX = Math.min(132, window.innerWidth * 0.26);
    const x = clamp(rawX, marginX, Math.max(marginX, window.innerWidth - marginX));
    const y = clamp(rawY, 74, Math.max(74, window.innerHeight - 96));
    speechSeq += 1;
    cb.onSpeech({
      id: speechSeq,
      name: prof.name,
      text,
      accent: prof.accent,
      x,
      y,
      kind,
      shout: kind !== 'murmur',
      at: performance.now(),
    });
  }

  /** Queue a professor voice clip on game time so pauses pause the voices too. */
  function queueVoice(prof: Prof, line: ClippedVoiceLine, kind: BreakoutSpeech['kind'], delay: number, distance: number) {
    voiceQueue.push({
      at: time + delay,
      profId: prof.id,
      clipId: line.id,
      text: line.text,
      distance,
      kind,
    });
  }

  /** Play every queued voice whose game-time has arrived. */
  function flushVoices() {
    for (let i = voiceQueue.length - 1; i >= 0; i -= 1) {
      const ev = voiceQueue[i];
      if (ev.at > time) continue;
      voiceQueue.splice(i, 1);
      const prof = professors.find((p) => p.id === ev.profId);
      if (!prof) continue;
      const pack = professorVoicePack(prof.id);
      if (!pack) continue;
      const pan = voicePan(prof);
      audio.playVoiceClip(ev.clipId, {
        pan,
        distance: ev.distance,
        gain: ev.kind === 'murmur' ? 0.95 : ev.kind === 'scream' ? 1.5 : 1.15,
        fallback: {
          pitch: pack.fallbackPitch,
          pan,
          distance: ev.distance,
          mode: ev.kind === 'murmur' ? 'speak' : 'shout',
          syllables: 3,
        },
      });
      showSpeech(prof, ev.text, ev.kind);
    }
  }

  /** Queue a recorded scream layer on game time (so pauses pause the screams too). */
  function queueScream(prof: Prof, type: RecordedScreamType, delay: number, gain: number, distance: number) {
    screamQueue.push({ at: time + delay, profId: prof.id, type, gain, distance });
  }

  /** Play every queued recorded scream whose game-time has arrived. */
  function flushScreams() {
    for (let i = screamQueue.length - 1; i >= 0; i -= 1) {
      const ev = screamQueue[i];
      if (ev.at > time) continue;
      screamQueue.splice(i, 1);
      const prof = professors.find((p) => p.id === ev.profId);
      if (!prof || prof.phase === 'eaten') continue;
      const pack = professorVoicePack(prof.id);
      const pan = voicePan(prof);
      audio.playVoiceClip(recordedScreamId(prof.id, ev.type), {
        pan,
        distance: ev.distance,
        gain: ev.gain,
        bright: true,
        fallback: pack
          ? { pitch: pack.fallbackPitch, pan, distance: ev.distance, mode: 'shout', syllables: 2 }
          : undefined,
      });
    }
  }

  function updateVoiceCues(dt: number) {
    if (phase === 'tube') {
      // Pre-shatter lab murmurs: one nervous professor at a time, every ~2.2–4.2s.
      // They stop once the glass is nearly gone so the shatter chorus lands clean.
      murmurTimer -= dt;
      if (murmurTimer <= 0) {
        if (integrity > 40) {
          const alive = professors.filter((p) => p.phase !== 'eaten' && p.phase !== 'grabbed');
          const fresh = alive.filter((p) => p.id !== lastMurmurSpeaker);
          const pool = fresh.length > 0 ? fresh : alive;
          const speaker = pool[Math.floor(Math.random() * pool.length)];
          if (speaker) {
            const pack = professorVoicePack(speaker.id);
            if (pack) {
              queueVoice(speaker, pickClip(murmurClips(pack), `murmur:${speaker.id}`), 'murmur', 0, 0.3);
            }
            lastMurmurSpeaker = speaker.id;
            murmurTimer = rand(2.2, 4.2);
          }
        } else {
          murmurTimer = 0.35;
        }
      }
    } else if (phase === 'hunt') {
      // Fleeing yells: only when the player is closing in on the nearest survivor.
      fleeYellTimer -= dt;
      if (fleeYellTimer <= 0) {
        let nearest: Prof | null = null;
        let nearestD = Infinity;
        for (const p of professors) {
          if (p.phase === 'eaten' || p.phase === 'grabbed') continue;
          const d = Math.hypot(p.x - player.x, p.y - player.y);
          if (d < nearestD) {
            nearestD = d;
            nearest = p;
          }
        }
        const busyBiting = grab !== null || attack?.kind === 'grab';
        if (nearest && nearestD <= YELL_RANGE && nearest.panicT <= 0 && !busyBiting && voiceQueue.length === 0) {
          const pack = professorVoicePack(nearest.id);
          if (pack) {
            queueVoice(
              nearest,
              pickClip(yellClips(pack), `yell:${nearest.id}`),
              'yell',
              0,
              clamp(nearestD / 620, 0.12, 0.7)
            );
          }
          fleeYellTimer = rand(1.4, 2.2);
        } else {
          fleeYellTimer = 0.35;
        }
      }
    }
  }

  function shatter() {
    phase = 'hunt';
    cb.onBeat('hunt');
    bannerSeq += 1;
    cb.onBanner({
      id: bannerSeq,
      text: 'CONTAINMENT FAILED',
      sub: 'SUBJECT UNCONTAINED — THEY ARE RUNNING',
      tone: 'alarm',
    });
    shake = 16;
    flash = 0.6;
    flashRgb = '220, 250, 255';
    const shardCount = reduced ? 14 : 36;
    for (let i = 0; i < shardCount; i += 1) {
      const a = (i / shardCount) * TAU + rand(-0.14, 0.14);
      const r = TUBE.radius + rand(-8, 8);
      const sp = rand(170, 520);
      shards.push({
        x: TUBE.x + Math.cos(a) * r,
        y: TUBE.y + Math.sin(a) * r,
        vx: Math.cos(a) * sp + rand(-40, 40),
        vy: Math.sin(a) * sp + rand(-40, 40),
        rot: rand(0, TAU),
        vr: rand(-9, 9),
        size: rand(7, 19),
        life: 0,
        max: rand(1.6, 2.9),
        tone: i % 6 === 0 ? 'amber' : i % 9 === 0 ? 'red' : 'ice',
      });
    }
    spawnSparks(TUBE.x, TUBE.y, reduced ? 10 : 40, ['#e0fbff', '#67e8f9', '#fbbf24'], 420, 0.75, 2.8);
    for (const p of professors) {
      if (p.phase !== 'eaten') {
        p.phase = 'idle';
        p.panicT = 0.85;
        p.cowerT = 0;
      }
    }
    grab = null;
    attackCooldown = 0.25;
    // Glass + low thump, then all four voices land as a staggered chorus (~0–240ms).
    audio.playPounceLand();
    voiceQueue.length = 0;
    screamQueue.length = 0;
    const stagger = [0, 0.08, 0.16, 0.24];
    professors.forEach((p, index) => {
      if (p.phase === 'eaten') return;
      const pack = professorVoicePack(p.id);
      if (!pack) return;
      queueVoice(p, screamClip(pack), 'scream', stagger[index % stagger.length], 0.2);
    });
    murmurTimer = 1e9;
    fleeYellTimer = 1.2 + Math.random() * 0.3;
  }

  function hitGlass(aim: number) {
    hits += 1;
    integrity = Math.max(0, 100 - hits * 20);
    cb.onIntegrity(integrity);
    audio.playSplinter();
    const hitAngle = aim + rand(-0.32, 0.32);
    addCracks(hitAngle);
    shake = Math.max(shake, 6 + hits * 1.1);
    flash = Math.max(flash, 0.22);
    flashRgb = '255, 196, 120';
    const hx = TUBE.x + Math.cos(hitAngle) * (TUBE.radius - 7);
    const hy = TUBE.y + Math.sin(hitAngle) * (TUBE.radius - 7);
    spawnSparks(hx, hy, reduced ? 5 : 10, ['#e0fbff', '#67e8f9', '#fbbf24'], 160, 0.45, 2.2);
    if (integrity <= 0) shatter();
  }

  function findBiteTarget(): Prof | null {
    let best: Prof | null = null;
    let bestD = BITE_RANGE;
    for (const p of professors) {
      if (p.phase === 'eaten' || p.phase === 'grabbed') continue;
      const d = Math.hypot(p.x - player.x, p.y - player.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function startGrab(prof: Prof) {
    const ang = Math.atan2(prof.y - player.y, prof.x - player.x);
    prof.phase = 'grabbed';
    prof.grabFromX = prof.x;
    prof.grabFromY = prof.y;
    grab = { profId: prof.id, t: 0, dur: GRAB_DUR, fromX: prof.x, fromY: prof.y };
    attack = { t: 0, dur: GRAB_DUR, aim: ang, grabId: prof.id, kind: 'grab' };
    player.aim = ang;
    attackCooldown = GRAB_DUR;
    contactCooldown = AUTO_BITE_COOLDOWN;
    spawnSparks(prof.x, prof.y, reduced ? 3 : 6, [prof.accent, '#ffffff'], 150, 0.3, 2);
    // The capture: the TTS word ("No!", "Wait!", "Get off!"), the recorded shriek
    // right on top of it, and the recorded dragged-in scream queued ~160 ms later so
    // the screaming runs on into the chomp. Raw layers over the words, bright and
    // close, all through the voice limiter.
    const caughtPack = professorVoicePack(prof.id);
    if (caughtPack) {
      const pan = voicePan(prof);
      audio.playVoiceClip(caughtClip(caughtPack).id, {
        pan,
        distance: 0.04,
        gain: 1.9,
        fallback: { pitch: caughtPack.fallbackPitch, pan, distance: 0.04, mode: 'shout', syllables: 2 },
      });
      audio.playVoiceClip(recordedScreamId(prof.id, 'shriek'), {
        pan,
        distance: 0.04,
        gain: 1.9,
        bright: true,
        fallback: { pitch: caughtPack.fallbackPitch, pan, distance: 0.04, mode: 'shout', syllables: 2 },
      });
      queueScream(prof, 'scream', 0.16, 1.8, 0.05);
    }
    fleeYellTimer = Math.max(fleeYellTimer, 1.05);
    for (let i = voiceQueue.length - 1; i >= 0; i -= 1) {
      if (voiceQueue[i].profId === prof.id) voiceQueue.splice(i, 1);
    }
  }

  function performAttack() {
    if (attackCooldown > 0 || grab) return;
    audio.playSlash();
    if (phase === 'tube') {
      attack = { t: 0, dur: 0.3, aim: player.aim, grabId: null, kind: 'glass' };
      attackCooldown = 0.3;
      hitGlass(player.aim);
      return;
    }
    const target = findBiteTarget();
    if (target) {
      startGrab(target);
      return;
    }
    attack = { t: 0, dur: ATTACK_DUR, aim: player.aim, grabId: null, kind: 'whip' };
    attackCooldown = ATTACK_COOLDOWN;
    spawnSparks(
      player.x + Math.cos(player.aim) * 52,
      player.y + Math.sin(player.aim) * 52,
      reduced ? 2 : 4,
      ['#67e8f9', '#fb923c', '#a78bfa'],
      100,
      0.25,
      1.7
    );
  }

  function enterEscape() {
    if (phase === 'escape' || phase === 'escaping') return;
    phase = 'escape';
    exitUnlocked = true;
    cb.onBeat('escape');
    spawnSparks(1128, 342, reduced ? 8 : 24, ['#86efac', '#34d399', '#e0fbff'], 200, 0.75, 2.3);
    shake = Math.max(shake, 4);
    flash = Math.max(flash, 0.16);
    flashRgb = '150, 255, 190';
  }

  function startEscapeFade() {
    if (phase !== 'escape') return;
    phase = 'escaping';
    escapeT = 0;
    keys.clear();
    mouseDown = false;
    attack = null;
    grab = null;
    bannerSeq += 1;
    cb.onBanner({ id: bannerSeq, text: 'INTO THE TREES', sub: 'YOU ARE OUT', tone: 'escape' });
    root.classList.add('pbk-escaping');
    voiceQueue.length = 0;
    screamQueue.length = 0;
    audio.playLeap();
    spawnSparks(player.x, player.y, reduced ? 8 : 20, ['#86efac', '#34d399', '#e0fbff'], 230, 0.75, 2.1);
  }

  function pushToast(prof: Prof) {
    toastSeq += 1;
    cb.onToast({ id: toastSeq, name: prof.name, quote: prof.quote, accent: prof.accent, at: performance.now() });
  }

  /* ------------------------------- attacks --------------------------------- */
  function updateGrab(dt: number) {
    if (attack) {
      attack.t += dt;
      if (attack.t >= attack.dur) attack = null;
    }
    if (!grab) return;
    grab.t += dt;
    const prof = professors.find((p) => p.id === grab!.profId);
    const p = clamp(grab.t / grab.dur, 0, 1);
    if (prof && prof.phase === 'grabbed') {
      const pull = smoothstep(0.12, 0.62, p);
      const aim = attack?.aim ?? player.aim;
      const tx = player.x + Math.cos(aim) * 4;
      const ty = player.y + Math.sin(aim) * 4;
      prof.x = lerp(prof.grabFromX, tx, pull);
      prof.y = lerp(prof.grabFromY, ty, pull);
      prof.facing = Math.atan2(player.y - prof.y, player.x - prof.x);
      if (p >= 0.62) {
        prof.phase = 'eaten';
        grab = null;
        eatenCount += 1;
        cb.onEaten(prof.id);
        pushToast(prof);
        audio.playResidentGulp();
        // The chomp: the TTS dying word and the recorded long dying wail (bright,
        // close) land on top of the gulp; the dragged-in scream is still ringing under.
        const eatenPack = professorVoicePack(prof.id);
        if (eatenPack) {
          const pan = voicePan(prof);
          audio.playVoiceClip(eatenClip(eatenPack).id, {
            pan,
            distance: 0.03,
            gain: 2.0,
            fallback: { pitch: eatenPack.fallbackPitch, pan, distance: 0.03, mode: 'shout', syllables: 3 },
          });
          audio.playVoiceClip(recordedScreamId(prof.id, 'dying'), {
            pan,
            distance: 0.03,
            gain: 2.3,
            bright: true,
            fallback: { pitch: eatenPack.fallbackPitch, pan, distance: 0.03, mode: 'shout', syllables: 3 },
          });
        }
        fleeYellTimer = Math.max(fleeYellTimer, 1.05);
        shake = Math.max(shake, 9);
        flash = Math.max(flash, 0.22);
        flashRgb = '255, 170, 90';
        chomps.push({ x: player.x, y: player.y, t: 0, color: prof.accent });
        spawnSparks(prof.x, prof.y, reduced ? 6 : 18, [prof.accent, '#fff1d6', '#fbbf24'], 220, 0.5, 2.4);
        // The rest scatter for a moment, so they don't stand around to be eaten in a row.
        for (const other of professors) {
          if (other.phase === 'eaten' || other.phase === 'grabbed' || other.id === prof.id) continue;
          other.alertT = 0.8;
          other.panicT = 0;
          other.cowerT = 0;
          other.phase = 'flee';
          other.cowerCooldown = Math.max(other.cowerCooldown, 1.6);
        }
        if (eatenCount >= professors.length) enterEscape();
        return;
      }
    } else if (!prof) {
      grab = null;
      return;
    }
    if (grab && grab.t >= grab.dur) grab = null;
  }

  function updateProfessors(dt: number) {
    for (const p of professors) {
      if (p.phase === 'eaten' || p.phase === 'grabbed') continue;
      p.bob += dt;
      p.alertT = Math.max(0, p.alertT - dt);
      if (phase !== 'hunt') {
        p.phase = 'idle';
        const target = Math.atan2(TUBE.y - p.y, TUBE.x - p.x);
        p.facing += angleDelta(p.facing, target) * (1 - Math.exp(-2 * dt));
        continue;
      }
      if (p.panicT > 0) {
        p.panicT = Math.max(0, p.panicT - dt);
        p.phase = 'idle';
        const target = Math.atan2(player.y - p.y, player.x - p.x);
        p.facing += angleDelta(p.facing, target) * (1 - Math.exp(-6 * dt));
        continue;
      }
      const dx = p.x - player.x;
      const dy = p.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      if (p.phase === 'cower') {
        p.cowerT -= dt;
        const target = Math.atan2(player.y - p.y, player.x - p.x);
        p.facing += angleDelta(p.facing, target) * (1 - Math.exp(-5 * dt));
        if (p.cowerT <= 0) {
          p.phase = 'flee';
          p.cowerCooldown = rand(2.2, 4.2);
        }
        continue;
      }
      p.cowerCooldown -= dt;
      // Freeze in fear now and then (never while the thing is right on top of them, or mid-scatter).
      if (p.cowerCooldown <= 0 && d > 120 && p.alertT <= 0) {
        p.phase = 'cower';
        p.cowerT = rand(0.36, 0.58);
        continue;
      }
      p.phase = 'flee';
      let ux = dx / d;
      let uy = dy / d;
      const m = 74;
      if (p.x < m) ux += ((m - p.x) / m) * 0.9;
      if (p.x > WORLD_W - WALL - m) ux -= ((p.x - (WORLD_W - WALL - m)) / m) * 0.9;
      if (p.y < m + 20) uy += ((m + 20 - p.y) / m) * 0.9;
      if (p.y > WORLD_H - WALL - m) uy -= ((p.y - (WORLD_H - WALL - m)) / m) * 0.9;
      for (const ob of OBSTACLES) {
        const cx = clamp(p.x, ob.x, ob.x + ob.w);
        const cy = clamp(p.y, ob.y, ob.y + ob.h);
        const ox = p.x - cx;
        const oy = p.y - cy;
        const od = Math.hypot(ox, oy);
        if (od < 46) {
          if (od > 0.01) {
            const push = ((46 - od) / 46) * 1.35;
            ux += (ox / od) * push;
            uy += (oy / od) * push;
          } else {
            ux += 1;
          }
        }
      }
      if (d < 200) {
        const tx = -uy * p.tangent;
        const ty = ux * p.tangent;
        ux += tx * 0.26;
        uy += ty * 0.26;
      }
      const len = Math.hypot(ux, uy) || 1;
      ux /= len;
      uy /= len;
      const speed = p.speed * (d < 220 ? 1.1 : 1) * (p.alertT > 0 ? 1.42 : 1);
      p.x += ux * speed * dt;
      p.y += uy * speed * dt;
      resolveObstacles(p, p.radius);
      clampWalls(p, p.radius, false);
      p.facing += angleDelta(p.facing, Math.atan2(uy, ux)) * (1 - Math.exp(-10 * dt));
    }

    // Keep fleeing professors from stacking on top of each other (and their name tags).
    for (let i = 0; i < professors.length; i += 1) {
      const a = professors[i];
      if (a.phase === 'eaten' || a.phase === 'grabbed') continue;
      for (let j = i + 1; j < professors.length; j += 1) {
        const b = professors[j];
        if (b.phase === 'eaten' || b.phase === 'grabbed') continue;
        let sx = b.x - a.x;
        let sy = b.y - a.y;
        let sd = Math.hypot(sx, sy);
        if (sd >= 36) continue;
        if (sd < 0.01) {
          sx = 1;
          sy = 0;
          sd = 1;
        }
        const push = (36 - sd) * 0.5;
        a.x -= (sx / sd) * push;
        a.y -= (sy / sd) * push;
        b.x += (sx / sd) * push;
        b.y += (sy / sd) * push;
        resolveObstacles(a, a.radius);
        resolveObstacles(b, b.radius);
        clampWalls(a, a.radius, false);
        clampWalls(b, b.radius, false);
      }
    }
  }

  function updateParticles(dt: number) {
    for (let i = shards.length - 1; i >= 0; i -= 1) {
      const s = shards[i];
      s.life += dt;
      if (s.life >= s.max) {
        shards.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.exp(-1.9 * dt);
      s.vy *= Math.exp(-1.9 * dt);
      s.rot += s.vr * dt;
      if (s.x < WALL + 6) {
        s.x = WALL + 6;
        s.vx = Math.abs(s.vx) * 0.45;
      } else if (s.x > WORLD_W - WALL - 6) {
        s.x = WORLD_W - WALL - 6;
        s.vx = -Math.abs(s.vx) * 0.45;
      }
      if (s.y < WALL + 6) {
        s.y = WALL + 6;
        s.vy = Math.abs(s.vy) * 0.45;
      } else if (s.y > WORLD_H - WALL - 6) {
        s.y = WORLD_H - WALL - 6;
        s.vy = -Math.abs(s.vy) * 0.45;
      }
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.life += dt;
      if (s.life >= s.max) {
        sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.exp(-3.1 * dt);
      s.vy *= Math.exp(-3.1 * dt);
    }
    for (let i = chomps.length - 1; i >= 0; i -= 1) {
      chomps[i].t += dt;
      if (chomps[i].t >= 0.42) chomps.splice(i, 1);
    }
  }

  function tongueGeometry(i: number): TongueGeo {
    const color = LINEAGE[i];
    const side = TONGUE_SIDE[i];
    const aim = player.aim;
    const rootBase = player.radius * 0.72;
    const rx = player.x + Math.cos(aim + side * 0.42) * rootBase;
    const ry = player.y + Math.sin(aim + side * 0.42) * rootBase;
    let tipX: number;
    let tipY: number;
    let ctrlX: number;
    let ctrlY: number;
    let half = 4.2;
    let ext = 0;
    if (attack) {
      const p = clamp(attack.t / attack.dur, 0, 1);
      const nx = -Math.sin(attack.aim);
      const ny = Math.cos(attack.aim);
      if (attack.kind === 'grab') {
        const prof = professors.find((pr) => pr.id === attack!.grabId);
        ext = p < 0.14 ? easeOutCubic(p / 0.14) : p < 0.66 ? 1 : 1 - smoothstep(0.66, 0.98, p);
        const tAng = attack.aim + side * 0.22;
        if (prof && prof.phase === 'grabbed') {
          tipX = lerp(rx, prof.x - Math.sin(tAng) * side * 5, ext);
          tipY = lerp(ry, prof.y + Math.cos(tAng) * side * 5, ext);
        } else {
          const len = 34 + 80 * ext;
          tipX = player.x + Math.cos(tAng) * len;
          tipY = player.y + Math.sin(tAng) * len;
        }
        ctrlX = (rx + tipX) / 2 + nx * side * 14 + Math.cos(attack.aim) * 10;
        ctrlY = (ry + tipY) / 2 + ny * side * 14 + Math.sin(attack.aim) * 10;
        half = 7.4;
      } else {
        ext = Math.pow(Math.sin(Math.PI * p), 0.62);
        const swing = Math.sin(p * 8 + i * 1.4) * 0.1;
        const tAng = attack.aim + side * 0.28 + swing;
        const reach = 98 + i * 12;
        tipX = rx + Math.cos(tAng) * reach * ext;
        tipY = ry + Math.sin(tAng) * reach * ext;
        ctrlX = (rx + tipX) / 2 + nx * (side * 18 + Math.sin(p * 10 + i * 2) * 14 * ext);
        ctrlY = (ry + tipY) / 2 + ny * (side * 18 + Math.sin(p * 10 + i * 2) * 14 * ext);
        half = 6.6;
      }
    } else {
      const idleAng = aim + side * 0.62 + Math.sin(time * 1.8 + i * 2.1) * 0.22;
      const len = 26 + i * 3 + Math.sin(time * 2.3 + i * 1.9) * 4;
      tipX = player.x + Math.cos(idleAng) * (rootBase + len);
      tipY = player.y + Math.sin(idleAng) * (rootBase + len);
      ctrlX = (rx + tipX) / 2 - Math.sin(idleAng) * side * 7;
      ctrlY = (ry + tipY) / 2 + Math.cos(idleAng) * side * 7;
      half = 4.4;
    }
    return { rx, ry, cx: ctrlX, cy: ctrlY, tx: tipX, ty: tipY, half, ext, color };
  }

  function updateTrails(dt: number) {
    void dt;
    if (attack) {
      for (let i = 0; i < 3; i += 1) {
        const g = tongueGeometry(i);
        const trail = trails[i];
        trail.unshift({ x: g.tx, y: g.ty });
        if (trail.length > 7) trail.pop();
        if (g.ext > 0.5 && Math.random() < (reduced ? 0.12 : 0.42)) {
          sparks.push({
            x: g.tx + rand(-4, 4),
            y: g.ty + rand(-4, 4),
            vx: rand(-40, 40),
            vy: rand(-40, 40),
            life: 0,
            max: rand(0.2, 0.4),
            size: rand(1, 2.2),
            color: g.color,
          });
        }
      }
    } else {
      for (let i = 0; i < 3; i += 1) {
        if (trails[i].length > 0) trails[i].pop();
      }
    }
  }

  /* --------------------------------- update -------------------------------- */
  function update(dt: number) {
    time += dt;
    attackCooldown = Math.max(0, attackCooldown - dt);
    contactCooldown = Math.max(0, contactCooldown - dt);
    shake *= Math.exp(-7.5 * dt);
    if (shake < 0.05) shake = 0;
    flash = Math.max(0, flash - dt * 2.6);

    if (phase === 'escaping') {
      escapeT += dt;
      updateParticles(dt);
      if (escapeT >= 0.8) finish();
      return;
    }

    if (intro) {
      updateParticles(dt);
      return;
    }

    // --- aim -------------------------------------------------------------
    const move = moveVector();
    let targetAim = player.aim;
    if (pointer.active) {
      const dx = pointer.x - player.x;
      const dy = pointer.y - player.y;
      if (dx * dx + dy * dy > 36) targetAim = Math.atan2(dy, dx);
    } else if (move.x !== 0 || move.y !== 0) {
      targetAim = Math.atan2(move.y, move.x);
    }
    player.aim += angleDelta(player.aim, targetAim) * (1 - Math.exp(-18 * dt));

    // --- movement --------------------------------------------------------
    const grabbing = grab !== null;
    const speed = PLAYER_SPEED * (grabbing ? 0.32 : 1);
    const vx = move.x * speed;
    const vy = move.y * speed;
    if (phase === 'tube') {
      const nx = player.x + vx * dt;
      const ny = player.y + vy * dt;
      const dx = nx - TUBE.x;
      const dy = ny - TUBE.y;
      const d = Math.hypot(dx, dy);
      if (d > TUBE.hold) {
        const k = TUBE.hold / d;
        player.x = TUBE.x + dx * k;
        player.y = TUBE.y + dy * k;
      } else {
        player.x = nx;
        player.y = ny;
      }
    } else {
      player.x += vx * dt;
      player.y += vy * dt;
      resolveObstacles(player, PLAYER_RADIUS);
      clampWalls(player, PLAYER_RADIUS, exitUnlocked);
      if (
        phase === 'escape' &&
        exitUnlocked &&
        player.x >= EXIT_TRIGGER_X &&
        player.y > EXIT_GAP.y0 + PLAYER_RADIUS &&
        player.y < EXIT_GAP.y1 - PLAYER_RADIUS
      ) {
        startEscapeFade();
        return;
      }
    }

    // --- attack input ----------------------------------------------------
    const attackHeld = keys.has('Space') || mouseDown;
    if (attackHeld && attackCooldown <= 0 && !grab) {
      performAttack();
    }

    // --- attack / grab timeline ------------------------------------------
    updateGrab(dt);

    // --- professor AI ----------------------------------------------------
    updateProfessors(dt);

    // --- contact forgiveness: a touch auto-bites after a short cooldown ---
    if (phase === 'hunt' && !grab && contactCooldown <= 0) {
      let near: Prof | null = null;
      let nearD = CONTACT_RANGE;
      for (const p of professors) {
        if (p.phase === 'eaten' || p.phase === 'grabbed') continue;
        const d = Math.hypot(p.x - player.x, p.y - player.y);
        if (d < nearD) {
          nearD = d;
          near = p;
        }
      }
      if (near) {
        contactCooldown = AUTO_BITE_COOLDOWN;
        startGrab(near);
      }
    }

    // --- trails + particles ----------------------------------------------
    updateTrails(dt);
    updateParticles(dt);

    // --- voices: lab murmurs, fleeing yells, queued shouts ----------------
    updateVoiceCues(dt);
    flushVoices();
    flushScreams();
  }

  /* ---------------------------------- draw --------------------------------- */
  function drawFloor() {
    // Static lab floor — baked once into the cached background.
    const floorBase = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    floorBase.addColorStop(0, '#0a1815');
    floorBase.addColorStop(0.55, '#081411');
    floorBase.addColorStop(1, '#050f0c');
    ctx.fillStyle = floorBase;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // tiled laboratory floor
    const tile = 60;
    ctx.save();
    ctx.beginPath();
    ctx.rect(WALL, WALL, WORLD_W - WALL * 2, WORLD_H - WALL * 2);
    ctx.clip();
    for (let gy = WALL; gy < WORLD_H - WALL; gy += tile) {
      for (let gx = WALL; gx < WORLD_W - WALL; gx += tile) {
        const ix = Math.round((gx - WALL) / tile);
        const iy = Math.round((gy - WALL) / tile);
        if ((ix + iy) % 2 === 0) {
          ctx.fillStyle = 'rgba(180, 235, 215, 0.018)';
          ctx.fillRect(gx, gy, tile, tile);
        }
      }
    }
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = WALL; gx <= WORLD_W - WALL; gx += tile) {
      ctx.moveTo(gx, WALL);
      ctx.lineTo(gx, WORLD_H - WALL);
    }
    for (let gy = WALL; gy <= WORLD_H - WALL; gy += tile) {
      ctx.moveTo(WALL, gy);
      ctx.lineTo(WORLD_W - WALL, gy);
    }
    ctx.stroke();

    // grime + scuffs
    for (const g of grime) {
      if (g.kind === 'dot') {
        ctx.fillStyle = `rgba(180, 220, 200, ${g.a})`;
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.w * 0.16 + 0.6, 0, TAU);
        ctx.fill();
      } else {
        ctx.strokeStyle = `rgba(180, 220, 200, ${g.a})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y);
        ctx.lineTo(g.x + g.w, g.y + g.w * 0.18);
        ctx.stroke();
      }
    }

    // ghost stencil lettering on the floor
    ctx.save();
    ctx.translate(724, 348);
    ctx.rotate(-0.05);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(170, 225, 205, 0.035)';
    ctx.font = "800 92px 'Bricolage Grotesque', system-ui, sans-serif";
    ctx.fillText('TRIAL 14', 0, 0);
    ctx.fillStyle = 'rgba(170, 225, 205, 0.055)';
    ctx.font = "600 12px 'JetBrains Mono', monospace";
    ctx.fillText('C O N T A I N M E N T   L E V E L   2', 0, 58);
    ctx.restore();

    // hazard ring floor markings around the tube
    ctx.save();
    ctx.translate(TUBE.x, TUBE.y);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, 128, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.restore();
  }

  // Dynamic light pools + lamp flicker + drifting dust (drawn over the cached floor).
  function drawLights(t: number) {
    const flickerA = reduced ? 1 : 0.88 + 0.12 * Math.sin(t * 2.1) * Math.sin(t * 0.7);
    const flickerB = reduced ? 1 : Math.sin(t * 13.7) > -0.55 ? 1 : 0.38;
    drawGlowSprite(glowTealSprite, 350, 300, 300, 0.075 * flickerA * 0.95);
    drawGlowSprite(glowTealSprite, 860, 420, 330, 0.062 * flickerB * 0.95);
    drawGlowSprite(glowPaleSprite, 640, 140, 250, 0.05 * 0.9);
    drawGlowSprite(glowAmberSprite, 1020, 260, 260, 0.045 * 0.9);

    for (const d of dust) {
      const a = 0.12 + 0.18 * (0.5 + 0.5 * Math.sin(t * (reduced ? 0.3 : 0.9) + d.phase));
      ctx.fillStyle = d.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(d.x + Math.sin(t * d.speed + d.phase) * 16, d.y + Math.cos(t * d.speed * 0.8 + d.phase) * 10, d.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawMonitor(x: number, y: number, w: number, h: number, t: number, accent: string, phaseSeed: number) {
    fillRoundRect(ctx, x, y, w, h, 3, '#04100d');
    strokeRoundRect(ctx, x, y, w, h, 3, 'rgba(103, 232, 249, 0.28)', 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, y + 2, w - 4, h - 4);
    ctx.clip();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let k = 0; k <= 14; k += 1) {
      const px = x + 3 + (k / 14) * (w - 6);
      const py = y + h * 0.58 + Math.sin(t * 2.6 + k * 0.9 + phaseSeed) * h * 0.22;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = accent;
    for (let k = 0; k < 3; k += 1) {
      const bw = ((Math.sin(t * 0.8 + k * 1.7 + phaseSeed) * 0.5 + 0.5) * 0.55 + 0.2) * (w - 8);
      ctx.fillRect(x + 4, y + 4 + k * 3, bw, 1.4);
    }
    ctx.restore();
  }

  function drawObstacle(ob: Obstacle, t: number, variant: number) {
    const { x, y, w, h } = ob;
    ctx.save();
    // contact shadow
    fillRoundRect(ctx, x + 5, y + 8, w, h, 11, 'rgba(0, 0, 0, 0.42)');
    if (ob.kind === 'control') {
      // Raised glass control room along the top-left wall. The HUD anchors over its
      // top-left corner, so this fixture doubles as the HUD's dead zone.
      fillRoundRect(ctx, x, y, w, h, 12, '#0b1915');
      strokeRoundRect(ctx, x, y, w, h, 12, '#24483a', 1.6);
      fillRoundRect(ctx, x + 8, y + 8, w - 16, h - 16, 8, '#071512');
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 8, y + 8, w - 16, h - 16);
      ctx.clip();
      // inner tile lines
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = x + 48; gx < x + w - 8; gx += 40) {
        ctx.moveTo(gx, y + 8);
        ctx.lineTo(gx, y + h - 8);
      }
      for (let gy = y + 48; gy < y + h - 8; gy += 40) {
        ctx.moveTo(x + 8, gy);
        ctx.lineTo(x + w - 8, gy);
      }
      ctx.stroke();

      // console desk along the lower band
      const dx0 = x + 14;
      const dy0 = y + h - 72;
      const dw = w - 28;
      fillRoundRect(ctx, dx0 + 3, dy0 + 6, dw, 54, 8, 'rgba(0, 0, 0, 0.35)');
      fillRoundRect(ctx, dx0, dy0, dw, 54, 8, '#10241e');
      strokeRoundRect(ctx, dx0, dy0, dw, 54, 8, '#2b5343', 1.2);
      fillRoundRect(ctx, dx0 + 5, dy0 + 5, dw - 10, 44, 5, '#07130f');
      const monCount = 4;
      const mw = (dw - 26 - (monCount - 1) * 8) / monCount;
      for (let k = 0; k < monCount; k += 1) {
        const mx = dx0 + 13 + k * (mw + 8);
        const alert = k === 2;
        drawMonitor(mx, dy0 + 10, mw, 25, t, alert ? '#f87171' : k === 3 ? '#fbbf24' : '#67e8f9', k * 1.3 + 2.4);
        fillRoundRect(ctx, mx, dy0 + 38, mw, 6, 2, '#0b1915');
        ctx.strokeStyle = 'rgba(158, 194, 173, 0.14)';
        ctx.lineWidth = 0.8;
        for (let q = 1; q < 5; q += 1) {
          ctx.beginPath();
          ctx.moveTo(mx + (q / 5) * mw, dy0 + 39);
          ctx.lineTo(mx + (q / 5) * mw, dy0 + 43);
          ctx.stroke();
        }
      }

      // tube-status readout panel at the right edge (visible beside the HUD on desktop)
      fillRoundRect(ctx, x + w - 78, y + 14, 64, 62, 6, '#081713');
      strokeRoundRect(ctx, x + w - 78, y + 14, 64, 62, 6, 'rgba(103, 232, 249, 0.3)', 1.1);
      ctx.fillStyle = 'rgba(103, 232, 249, 0.7)';
      ctx.font = "700 8px 'JetBrains Mono', monospace";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TUBE 03', x + w - 46, y + 25);
      for (let k = 0; k < 4; k += 1) {
        const barW = 34 * (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * (0.9 + k * 0.23) + k * 1.7)));
        ctx.fillStyle = k === 3 ? 'rgba(248, 113, 113, 0.72)' : 'rgba(103, 232, 249, 0.5)';
        ctx.fillRect(x + w - 74, y + 35 + k * 8, barW, 3.2);
      }
      ctx.fillStyle = 'rgba(251, 191, 36, 0.75)';
      ctx.font = "600 7px 'JetBrains Mono', monospace";
      ctx.fillText('CONTAINMENT CONTROL', x + w - 46, y + 69);

      // glass mullions
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 152, y + 8);
      ctx.lineTo(x + 152, y + h - 8);
      ctx.moveTo(x + 292, y + 8);
      ctx.lineTo(x + 292, y + h - 8);
      ctx.stroke();
      ctx.restore();

      // hazard strip along the desk lip
      ctx.fillStyle = 'rgba(251, 191, 36, 0.5)';
      for (let k = 0; k < 14; k += 1) {
        ctx.beginPath();
        ctx.moveTo(x + 22 + k * 29, y + h - 12);
        ctx.lineTo(x + 34 + k * 29, y + h - 12);
        ctx.lineTo(x + 40 + k * 29, y + h - 18);
        ctx.lineTo(x + 28 + k * 29, y + h - 18);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    if (ob.kind === 'tank') {
      // wall-mounted specimen tank
      fillRoundRect(ctx, x - 6, y - 24, w + 12, h + 46, 12, '#0b1814');
      strokeRoundRect(ctx, x - 6, y - 24, w + 12, h + 46, 12, '#264a3c', 1.4);
      const tg = ctx.createRadialGradient(x + w / 2, y + 16, 0, x + w / 2, y + 16, 190);
      tg.addColorStop(0, 'rgba(103, 232, 249, 0.16)');
      tg.addColorStop(0.55, 'rgba(103, 232, 249, 0.06)');
      tg.addColorStop(1, 'rgba(103, 232, 249, 0)');
      ctx.fillStyle = tg;
      ctx.fillRect(x - 40, y - 50, w + 80, 180);
      // glass cylinder
      fillRoundRect(ctx, x + 8, y - 18, w - 16, h + 16, 15, '#082a28');
      fillRoundRect(ctx, x + 12, y - 6, w - 24, h, 11, '#0d4440');
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 12, y - 6, w - 24, h);
      ctx.clip();
      // the sample SCP-50109802
      const bob = Math.sin(t * 1.3) * 3;
      const gx = x + w / 2;
      const gy = y + 22 + bob;
      const g = ctx.createRadialGradient(gx, gy, 1, gx, gy, 42);
      g.addColorStop(0, 'rgba(224, 251, 255, 0.65)');
      g.addColorStop(0.5, 'rgba(103, 232, 249, 0.22)');
      g.addColorStop(1, 'rgba(103, 232, 249, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(gx - 46, gy - 46, 92, 92);
      ctx.fillStyle = '#d9fbff';
      ctx.beginPath();
      ctx.moveTo(gx, gy - 12);
      ctx.lineTo(gx + 8, gy - 2);
      ctx.lineTo(gx + 4, gy + 10);
      ctx.lineTo(gx - 6, gy + 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.75)';
      ctx.beginPath();
      ctx.arc(gx - 1, gy - 1, 2.2, 0, TAU);
      ctx.fill();
      // bubbles
      for (let k = 0; k < 4; k += 1) {
        const bt = (t * (0.24 + k * 0.05) + k * 0.27) % 1;
        const bx = x + 34 + k * 68 + Math.sin(t * 1.4 + k) * 6;
        const by = y + h - bt * (h - 2);
        ctx.strokeStyle = `rgba(189, 243, 255, ${0.15 + 0.3 * (1 - bt)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(bx, by, 2.2 + k * 0.5, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
      // glass highlight + meniscus
      ctx.strokeStyle = 'rgba(224, 251, 255, 0.24)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + 22, y - 8);
      ctx.quadraticCurveTo(x + 16, y + 18, x + 22, y + 40);
      ctx.stroke();
      // label plate
      fillRoundRect(ctx, x + w / 2 - 66, y + h + 2, 132, 17, 5, '#06120f');
      strokeRoundRect(ctx, x + w / 2 - 66, y + h + 2, 132, 17, 5, 'rgba(251, 191, 36, 0.35)', 1);
      ctx.fillStyle = '#fbbf24';
      ctx.font = "700 9.5px 'JetBrains Mono', monospace";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SCP-50109802', x + w / 2, y + h + 11);
      // end caps + LEDs
      fillRoundRect(ctx, x - 2, y + 8, 12, 30, 4, '#12231d');
      fillRoundRect(ctx, x + w - 10, y + 8, 12, 30, 4, '#12231d');
      ctx.fillStyle = thetaBlink(t, 0) ? '#fbbf24' : '#5a4520';
      ctx.beginPath();
      ctx.arc(x + 4, y + 44, 2.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = thetaBlink(t, 1) ? '#67e8f9' : '#2a4d4a';
      ctx.beginPath();
      ctx.arc(x + w - 4, y + 44, 2.2, 0, TAU);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (ob.kind === 'rack') {
      fillRoundRect(ctx, x, y, w, h, 9, '#0e1d18');
      strokeRoundRect(ctx, x, y, w, h, 9, '#2a4e3f', 1.2);
      for (let k = 0; k < 3; k += 1) {
        const uy = y + 7 + k * 22;
        fillRoundRect(ctx, x + 7, uy, w - 14, 17, 4, '#08130f');
        strokeRoundRect(ctx, x + 7, uy, w - 14, 17, 4, 'rgba(103, 232, 249, 0.18)', 1);
        for (let d = 0; d < 5; d += 1) {
          const on = thetaBlink(t, k * 3 + d);
          ctx.fillStyle = on ? (d === 2 ? '#fbbf24' : '#67e8f9') : 'rgba(103, 232, 249, 0.18)';
          ctx.beginPath();
          ctx.arc(x + 16 + d * 9, uy + 8.5, 1.8, 0, TAU);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 62, uy + 6);
        ctx.lineTo(x + w - 12, uy + 6);
        ctx.moveTo(x + 62, uy + 11);
        ctx.lineTo(x + w - 16, uy + 11);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(158, 194, 173, 0.5)';
      ctx.font = "600 8px 'JetBrains Mono', monospace";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DATA', x + w / 2, y + h - 6);
      ctx.restore();
      return;
    }

    // benches + center island
    fillRoundRect(ctx, x, y, w, h, 9, '#10231d');
    strokeRoundRect(ctx, x, y, w, h, 9, '#2a4e3f', 1.2);
    fillRoundRect(ctx, x + 5, y + 5, w - 10, h - 10, 6, '#07130f');
    // top surface sheen
    ctx.strokeStyle = 'rgba(158, 240, 210, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 7);
    ctx.lineTo(x + w - 14, y + 7);
    ctx.stroke();

    if (ob.kind === 'island') {
      // centrifuge + sample tray
      const cx = x + 44;
      const cy = y + 28;
      ctx.fillStyle = '#0c1c17';
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#2d5847';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#67e8f9';
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 12, t * 2.2, t * 2.2 + 2.4);
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (let k = 0; k < 5; k += 1) {
        ctx.fillStyle = k % 2 === 0 ? 'rgba(251, 191, 36, 0.65)' : 'rgba(103, 232, 249, 0.6)';
        ctx.beginPath();
        ctx.arc(x + 92 + k * 15, y + 20 + (k % 2) * 13, 4, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(200, 240, 230, 0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      fillRoundRect(ctx, x + 84, y + 38, 86, 8, 3, '#0b1a16');
      strokeRoundRect(ctx, x + 84, y + 38, 86, 8, 3, 'rgba(103, 232, 249, 0.2)', 1);
      ctx.fillStyle = 'rgba(158, 194, 173, 0.55)';
      ctx.font = "600 8px 'JetBrains Mono', monospace";
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('SAMPLE PREP', x + 118, y + 30);
    } else {
      const screens = ob.w > 220 ? 3 : 2;
      const sw = ob.w > 220 ? (w - 34 - (screens - 1) * 8) / screens : 78;
      for (let s = 0; s < screens; s += 1) {
        const sx = x + 10 + s * (sw + 8);
        const alert = variant === 1 && s === 1;
        drawMonitor(sx, y + 10, sw, 26, t, alert ? '#f87171' : s === 2 ? '#a78bfa' : '#67e8f9', s * 1.7 + variant);
      }
      // keyboards
      for (let s = 0; s < screens; s += 1) {
        const sx = x + 10 + s * (sw + 8);
        fillRoundRect(ctx, sx, y + 40, sw, 7, 2, '#0b1915');
        ctx.strokeStyle = 'rgba(158, 194, 173, 0.16)';
        ctx.lineWidth = 0.8;
        for (let k = 1; k < 5; k += 1) {
          ctx.beginPath();
          ctx.moveTo(sx + (k / 5) * sw, y + 41);
          ctx.lineTo(sx + (k / 5) * sw, y + 46);
          ctx.stroke();
        }
      }
      // little LED cluster + hazard strip
      ctx.fillStyle = thetaBlink(t, variant) ? '#fbbf24' : '#5a4520';
      ctx.beginPath();
      ctx.arc(x + w - 12, y + 9, 2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
      for (let k = 0; k < 6; k += 1) {
        ctx.beginPath();
        ctx.moveTo(x + 10 + k * 11, y + h - 2.5);
        ctx.lineTo(x + 16 + k * 11, y + h - 2.5);
        ctx.lineTo(x + 19 + k * 11, y + h - 7);
        ctx.lineTo(x + 13 + k * 11, y + h - 7);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawProps(t: number) {
    // ---- outer walls with an exit gap on the right ----
    const wallTop = ctx.createLinearGradient(0, 0, 0, WALL);
    wallTop.addColorStop(0, '#0e1e19');
    wallTop.addColorStop(1, '#07120f');
    ctx.fillStyle = wallTop;
    ctx.fillRect(0, 0, WORLD_W, WALL);
    ctx.fillRect(0, 0, WALL, WORLD_H);
    ctx.fillRect(0, WORLD_H - WALL, WORLD_W, WALL);
    ctx.fillRect(WORLD_W - WALL, 0, WALL, EXIT_GAP.y0);
    ctx.fillRect(WORLD_W - WALL, EXIT_GAP.y1, WALL, WORLD_H - EXIT_GAP.y1);

    // inner lip highlight + seams
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(WALL, WALL);
    ctx.lineTo(WORLD_W - WALL, WALL);
    ctx.moveTo(WALL, WALL);
    ctx.lineTo(WALL, WORLD_H - WALL);
    ctx.moveTo(WALL, WORLD_H - WALL);
    ctx.lineTo(WORLD_W - WALL, WORLD_H - WALL);
    ctx.moveTo(WORLD_W - WALL, WALL);
    ctx.lineTo(WORLD_W - WALL, EXIT_GAP.y0);
    ctx.moveTo(WORLD_W - WALL, EXIT_GAP.y1);
    ctx.lineTo(WORLD_W - WALL, WORLD_H - WALL);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let sx = 120; sx < WORLD_W; sx += 120) {
      ctx.moveTo(sx, 2);
      ctx.lineTo(sx, WALL - 2);
      ctx.moveTo(sx, WORLD_H - WALL + 2);
      ctx.lineTo(sx, WORLD_H - 2);
    }
    for (let sy = 120; sy < WORLD_H; sy += 120) {
      ctx.moveTo(2, sy);
      ctx.lineTo(WALL - 2, sy);
      ctx.moveTo(WORLD_W - WALL + 2, sy);
      ctx.lineTo(WORLD_W - 2, sy);
    }
    ctx.stroke();
    // wall vents + amber strip lights
    for (let k = 0; k < 5; k += 1) {
      const lx = 130 + k * 240;
      ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
      ctx.fillRect(lx, WORLD_H - WALL + 10, 34, 3);
      ctx.fillStyle = 'rgba(103, 232, 249, 0.12)';
      ctx.fillRect(lx + 52, WORLD_H - WALL + 10, 20, 3);
    }
    // hazard stripes flanking the exit on the right wall
    for (let k = 0; k < 4; k += 1) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.42)';
      const yy = EXIT_GAP.y0 - 26 - k * 12;
      ctx.beginPath();
      ctx.moveTo(WORLD_W - WALL + 3, yy);
      ctx.lineTo(WORLD_W - 3, yy - 8);
      ctx.lineTo(WORLD_W - 3, yy - 3);
      ctx.lineTo(WORLD_W - WALL + 3, yy + 5);
      ctx.closePath();
      ctx.fill();
      const y2 = EXIT_GAP.y1 + 14 + k * 12;
      ctx.beginPath();
      ctx.moveTo(WORLD_W - WALL + 3, y2);
      ctx.lineTo(WORLD_W - 3, y2 - 8);
      ctx.lineTo(WORLD_W - 3, y2 - 3);
      ctx.lineTo(WORLD_W - WALL + 3, y2 + 5);
      ctx.closePath();
      ctx.fill();
    }

    // ---- obstacles ----
    for (const ob of OBSTACLES) {
      if (ob.kind === 'bench') {
        drawObstacle(ob, t, ob.id === 'bench-b' ? 1 : 0);
      } else {
        drawObstacle(ob, t, 0);
      }
    }
  }

  function drawExit(t: number) {
    const unlocked = exitUnlocked;
    const pulse = 0.72 + 0.28 * Math.sin(t * 3.2);
    // green light spilling into the room once the way is open
    drawGlowSprite(glowGreenSprite, 1160, 342, 240, unlocked ? 0.47 * pulse : 0.088);

    // the doorway itself: a slice of jungle beyond the wall
    ctx.save();
    ctx.beginPath();
    ctx.rect(WORLD_W - WALL + 2, EXIT_GAP.y0 + 2, WALL - 4, EXIT_GAP.y1 - EXIT_GAP.y0 - 4);
    ctx.clip();
    const grad = ctx.createLinearGradient(WORLD_W - WALL, 0, WORLD_W, 0);
    if (unlocked) {
      grad.addColorStop(0, '#1d8a5b');
      grad.addColorStop(0.5, '#2fbf7f');
      grad.addColorStop(1, '#8af0b6');
    } else {
      grad.addColorStop(0, '#0b1a15');
      grad.addColorStop(1, '#08120f');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(WORLD_W - WALL, EXIT_GAP.y0, WALL, EXIT_GAP.y1 - EXIT_GAP.y0);
    // jungle leaf silhouettes
    ctx.fillStyle = unlocked ? 'rgba(6, 52, 33, 0.8)' : 'rgba(4, 16, 12, 0.9)';
    for (let k = 0; k < 4; k += 1) {
      const ly = EXIT_GAP.y0 + 16 + k * 22;
      ctx.beginPath();
      ctx.ellipse(WORLD_W - 4, ly, 24, 9, -0.5 + k * 0.28, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // door frame
    ctx.strokeStyle = unlocked ? 'rgba(134, 239, 172, 0.8)' : 'rgba(120, 150, 138, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(WORLD_W - WALL + 1, EXIT_GAP.y0);
    ctx.lineTo(WORLD_W - 1, EXIT_GAP.y0);
    ctx.moveTo(WORLD_W - WALL + 1, EXIT_GAP.y1);
    ctx.lineTo(WORLD_W - 1, EXIT_GAP.y1);
    ctx.stroke();

    // lane chevrons on the floor
    for (let k = 0; k < 3; k += 1) {
      const cx = 1062 + k * 28;
      ctx.strokeStyle = unlocked ? `rgba(134, 239, 172, ${0.55 + 0.3 * pulse})` : 'rgba(251, 191, 36, 0.2)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, 328);
      ctx.lineTo(cx + 12, 342);
      ctx.lineTo(cx, 356);
      ctx.stroke();
    }

    // laser barrier (locked) or bright open shimmer (unlocked)
    if (!unlocked) {
      ctx.save();
      const lf = 0.6 + 0.4 * Math.sin(t * 5.5);
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k += 1) {
        ctx.strokeStyle = `rgba(248, 113, 113, ${0.14 * lf})`;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(LASER_X - 3 + k * 3, EXIT_GAP.y0 + 8);
        ctx.lineTo(LASER_X - 3 + k * 3, EXIT_GAP.y1 - 8);
        ctx.stroke();
      }
      ctx.restore();
      for (let k = 0; k < 2; k += 1) {
        ctx.strokeStyle = `rgba(248, 113, 113, ${0.7 + 0.3 * lf})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(LASER_X, EXIT_GAP.y0 + 6 + k * 6);
        ctx.lineTo(LASER_X, EXIT_GAP.y1 - 6 - k * 6);
        ctx.stroke();
      }
      ctx.fillStyle = '#f87171';
      for (const ey of [EXIT_GAP.y0 + 6, EXIT_GAP.y1 - 6]) {
        ctx.beginPath();
        ctx.arc(LASER_X, ey, 4, 0, TAU);
        ctx.fill();
      }
    } else {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(134, 239, 172, ${0.25 * pulse})`;
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(1128, 312);
      ctx.lineTo(1128, 372);
      ctx.stroke();
      ctx.restore();
    }

    // in-world exit sign above the door
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.fillStyle = unlocked ? '#86efac' : 'rgba(248, 144, 144, 0.85)';
    ctx.fillText(unlocked ? 'INTO THE TREES →' : 'EXIT — LOCKED', WORLD_W - WALL - 10, EXIT_GAP.y0 - 12);
  }

  function drawTubeBase(t: number) {
    const intact = phase === 'tube';
    ctx.save();
    // glow under the containment ring
    if (intact) {
      const urgency = 1 - integrity / 100;
      drawGlowSprite(glowTealSprite, TUBE.x, TUBE.y, 190, 0.16);
      drawGlowSprite(
        glowRedSprite,
        TUBE.x,
        TUBE.y,
        280,
        0.6 * (0.16 + urgency * 0.55 * (0.7 + 0.3 * Math.sin(t * 5)))
      );
    } else {
      drawGlowSprite(glowRedSprite, TUBE.x, TUBE.y, 280, 0.6 * (0.2 + 0.1 * Math.sin(t * 4.2)));
    }

    // base plate ring
    ctx.fillStyle = '#0c1a16';
    ctx.beginPath();
    ctx.arc(TUBE.x, TUBE.y, 118, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(TUBE.x, TUBE.y, 118, 0, TAU);
    ctx.stroke();

    if (intact) {
      // interior glass fill + inner floor
      const inner = ctx.createRadialGradient(TUBE.x - 20, TUBE.y - 26, 10, TUBE.x, TUBE.y, TUBE.radius);
      inner.addColorStop(0, 'rgba(19, 60, 52, 0.55)');
      inner.addColorStop(0.6, 'rgba(9, 34, 29, 0.7)');
      inner.addColorStop(1, 'rgba(5, 20, 17, 0.9)');
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.arc(TUBE.x, TUBE.y, TUBE.radius, 0, TAU);
      ctx.fill();
      // hazard ticks around the base
      ctx.save();
      ctx.translate(TUBE.x, TUBE.y);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.32)';
      ctx.lineWidth = 3;
      for (let k = 0; k < 12; k += 1) {
        const a = (k / 12) * TAU + 0.12;
        ctx.beginPath();
        ctx.arc(0, 0, 116, a, a + 0.16);
        ctx.stroke();
      }
      // clamp bolts
      for (let k = 0; k < 8; k += 1) {
        const a = (k / 8) * TAU + 0.4;
        ctx.fillStyle = '#1b352c';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 111, Math.sin(a) * 111, 5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(160, 220, 200, 0.35)';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 111 - 1, Math.sin(a) * 111 - 1, 1.6, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    } else {
      // scorched floor + shattered base remnants
      ctx.fillStyle = 'rgba(2, 8, 6, 0.55)';
      ctx.beginPath();
      ctx.arc(TUBE.x, TUBE.y, 96, 0, TAU);
      ctx.fill();
      const scorch = ctx.createRadialGradient(TUBE.x, TUBE.y, 20, TUBE.x, TUBE.y, 150);
      scorch.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
      scorch.addColorStop(0.7, 'rgba(0, 0, 0, 0.2)');
      scorch.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = scorch;
      ctx.beginPath();
      ctx.arc(TUBE.x, TUBE.y, 152, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.translate(TUBE.x, TUBE.y);
      for (const arc of BROKEN_RING_ARCS) {
        ctx.strokeStyle = '#17342b';
        ctx.lineWidth = arc.w;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.arc(0, 0, arc.r, arc.a0, arc.a1);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.22)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, arc.r - arc.w * 0.35, arc.a0, arc.a1);
        ctx.stroke();
      }
      // floor glass debris
      for (const s of BROKEN_FLOOR_SHARDS) {
        ctx.save();
        ctx.translate(s.x - TUBE.x, s.y - TUBE.y);
        ctx.rotate(s.a);
        ctx.fillStyle = 'rgba(189, 243, 255, 0.26)';
        ctx.strokeStyle = 'rgba(230, 253, 255, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -s.s);
        ctx.lineTo(s.s * 0.72, s.s * 0.55);
        ctx.lineTo(-s.s * 0.58, s.s * 0.48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      // hazard ticks (still visible, dimmer)
      ctx.save();
      ctx.translate(TUBE.x, TUBE.y);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.16)';
      ctx.lineWidth = 3;
      for (let k = 0; k < 12; k += 1) {
        const a = (k / 12) * TAU + 0.12;
        ctx.beginPath();
        ctx.arc(0, 0, 116, a, a + 0.16);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawBeacon(t: number) {
    const urgency = phase === 'tube' ? 1 - integrity / 100 : 1;
    const blink = 0.55 + 0.45 * Math.sin(t * (4 + urgency * 5));
    ctx.save();
    drawGlowSprite(glowRedSprite, BEACON.x, BEACON.y, 50, 0.85 * (0.45 + 0.5 * blink));
    // housing
    ctx.fillStyle = '#182520';
    ctx.beginPath();
    ctx.arc(BEACON.x, BEACON.y, 9, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#3d5a4f';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#f87171';
    ctx.beginPath();
    ctx.arc(BEACON.x, BEACON.y, 4.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 236, 236, ${0.35 + 0.6 * blink})`;
    ctx.beginPath();
    ctx.arc(BEACON.x - 1.2, BEACON.y - 1.2, 1.7, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawTubeFront(t: number) {
    ctx.save();
    // clip cracks + tint to the glass
    ctx.save();
    ctx.beginPath();
    ctx.arc(TUBE.x, TUBE.y, TUBE.radius, 0, TAU);
    ctx.clip();
    const urgency = 1 - integrity / 100;
    if (urgency > 0) {
      ctx.fillStyle = `rgba(248, 113, 113, ${urgency * 0.25 + 0.015 * Math.sin(t * 6)})`;
      ctx.fillRect(TUBE.x - TUBE.radius, TUBE.y - TUBE.radius, TUBE.radius * 2, TUBE.radius * 2);
    }
    // cracks
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const c of cracks) {
      if (c.pts.length < 2) continue;
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.22)';
      ctx.lineWidth = c.w + 4;
      ctx.beginPath();
      ctx.moveTo(c.pts[0].x, c.pts[0].y);
      for (let k = 1; k < c.pts.length; k += 1) ctx.lineTo(c.pts[k].x, c.pts[k].y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(230, 253, 255, 0.85)';
      ctx.lineWidth = c.w;
      ctx.beginPath();
      ctx.moveTo(c.pts[0].x, c.pts[0].y);
      for (let k = 1; k < c.pts.length; k += 1) ctx.lineTo(c.pts[k].x, c.pts[k].y);
      ctx.stroke();
    }
    // glass sheen arcs
    ctx.strokeStyle = 'rgba(224, 251, 255, 0.22)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(TUBE.x, TUBE.y, TUBE.radius - 8, -2.55, -1.45);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(224, 251, 255, 0.1)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(TUBE.x, TUBE.y, TUBE.radius - 16, -2.35, -1.9);
    ctx.stroke();
    ctx.restore();

    // metal rim + red inner pulse
    ctx.strokeStyle = '#17332b';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(TUBE.x, TUBE.y, TUBE.radius + 3, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.6)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(TUBE.x, TUBE.y, TUBE.radius - 1, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = `rgba(248, 113, 113, ${0.25 + 0.35 * (1 - integrity / 100) * (0.7 + 0.3 * Math.sin(t * 5))})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(TUBE.x, TUBE.y, TUBE.radius + 8, 0, TAU);
    ctx.stroke();
    // rim bolts
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * TAU + 0.4;
      ctx.fillStyle = '#254238';
      ctx.beginPath();
      ctx.arc(TUBE.x + Math.cos(a) * 111, TUBE.y + Math.sin(a) * 111, 3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    drawBeacon(t);
  }

  function drawBrokenRingFront(t: number) {
    ctx.save();
    ctx.translate(TUBE.x, TUBE.y);
    for (const arc of BROKEN_RING_ARCS) {
      // jagged end caps
      for (const a of [arc.a0, arc.a1]) {
        const ex = Math.cos(a) * arc.r;
        const ey = Math.sin(a) * arc.r;
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(a);
        ctx.fillStyle = '#17342b';
        ctx.beginPath();
        ctx.moveTo(-4, -arc.w * 0.5);
        ctx.lineTo(9, 0);
        ctx.lineTo(-4, arc.w * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
    drawBeacon(t);
  }

  function drawProfessorShadow(p: Prof) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 14, 17, 8, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawProfessor(p: Prof, t: number) {
    const cower = p.phase === 'cower' || p.panicT > 0;
    const shiver =
      p.phase === 'grabbed'
        ? Math.sin(t * 32 + p.bob) * 1.9
        : cower
          ? Math.sin(t * 42 + p.bob) * 1.4
          : 0;
    const bob = p.phase === 'flee' ? Math.sin(t * 14 + p.bob) * 1.4 : Math.sin(t * 2.2 + p.bob) * 0.7;
    ctx.save();
    ctx.translate(p.x + shiver, p.y + bob);
    const tilt =
      p.phase === 'grabbed'
        ? Math.sin(t * 28 + p.bob) * 0.38
        : Math.sin(p.facing) * (p.phase === 'flee' ? 0.17 : 0.06);
    ctx.rotate(tilt);

    // shoes
    fillRoundRect(ctx, -8.5, 11, 6.5, 7, 2.6, '#1a2721');
    fillRoundRect(ctx, 2, 11, 6.5, 7, 2.6, '#1a2721');

    // arms (drawn behind torso)
    const armTarget = cower || p.phase === 'grabbed' ? -1.0 : p.phase === 'flee' ? Math.sin(t * 14 + p.bob) * 0.55 : 0.18;
    const drawArm = (side: number) => {
      ctx.save();
      ctx.translate(side * 12, 1);
      ctx.rotate(side * armTarget);
      fillRoundRect(ctx, -3.6, -7, 7.2, 15, 3.6, p.coat);
      fillRoundRect(ctx, -2.7, 6, 5.4, 5.2, 2.5, p.skin);
      ctx.restore();
    };
    drawArm(-1);
    drawArm(1);

    // coat torso
    fillRoundRect(ctx, -13, -7, 26, 25, 9, p.coat);
    ctx.fillStyle = 'rgba(9, 22, 17, 0.12)';
    ctx.beginPath();
    ctx.ellipse(0, 11, 11, 7, 0, 0, TAU);
    ctx.fill();
    // coat seam + pocket
    ctx.strokeStyle = 'rgba(40, 60, 52, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, 15);
    ctx.moveTo(-9, 8);
    ctx.lineTo(-4, 8);
    ctx.stroke();
    // tie
    ctx.fillStyle = p.accent;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(4, -2);
    ctx.lineTo(2.2, 7);
    ctx.lineTo(0, 10);
    ctx.lineTo(-2.2, 7);
    ctx.lineTo(-4, -2);
    ctx.closePath();
    ctx.fill();
    // badge
    ctx.fillStyle = p.accent;
    fillRoundRect(ctx, -10.5, 2.5, 5, 3.6, 1, p.accent);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(-9.6, 3.5, 2.2, 0.8);

    // head + hair
    ctx.fillStyle = p.skin;
    ctx.beginPath();
    ctx.arc(0, -13, 9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.arc(0, -14.6, 8.7, Math.PI * 1.03, Math.PI * 1.97);
    ctx.closePath();
    ctx.fill();
    if (p.glasses) {
      ctx.strokeStyle = '#242c28';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-3.4, -12, 2.5, 0, TAU);
      ctx.moveTo(3.4 + 2.5, -12);
      ctx.arc(3.4, -12, 2.5, 0, TAU);
      ctx.moveTo(-0.9, -12);
      ctx.lineTo(0.9, -12);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlayer(t: number) {
    // soft aura
    drawGlowSprite(glowTealSprite, player.x, player.y, 78, 0.16);

    const lunge = attack ? Math.min(1, attack.t / attack.dur < 0.5 ? attack.t / (attack.dur * 0.4) : (attack.dur - attack.t) / (attack.dur * 0.6)) : 0;
    const px = player.x + Math.cos(player.aim) * lunge * 3.5;
    const py = player.y + Math.sin(player.aim) * lunge * 3.5;

    ctx.save();
    ctx.translate(px, py);
    // shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 30, 13, 0, 0, TAU);
    ctx.fill();

    // lumpy dark body
    ctx.save();
    ctx.rotate(Math.sin(t * 0.8) * 0.12);
    ctx.beginPath();
    const pts = 14;
    for (let k = 0; k <= pts; k += 1) {
      const a = (k / pts) * TAU;
      const r = 23 + Math.sin(a * 3 + t * 2.4) * 2.8 + Math.sin(a * 5 - t * 1.7) * 1.6 + (k === 0 ? 0 : 0);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * 0.94;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const body = ctx.createRadialGradient(-6, -9, 2, 0, 0, 32);
    body.addColorStop(0, '#1a463a');
    body.addColorStop(0.45, '#0b211b');
    body.addColorStop(1, '#03100c');
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // inner ridge highlight
    ctx.strokeStyle = 'rgba(160, 240, 225, 0.2)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-4, -5, 14, -2.6, -1.2);
    ctx.stroke();
    ctx.restore();

    // three lineage glints on the front arc
    for (let i = 0; i < 3; i += 1) {
      const side = TONGUE_SIDE[i];
      const a = player.aim + side * 0.48;
      const ex = Math.cos(a) * 12;
      const ey = Math.sin(a) * 12;
      const color = LINEAGE[i];
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.arc(ex, ey, 6.5, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 2.6, 1.6, a, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // chomp ring
    for (const c of chomps) {
      const p = clamp(c.t / 0.42, 0, 1);
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.8;
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 3 - p * 1.6;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 22 + p * 34, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawTongue(g: TongueGeo, alpha: number) {
    // glow spine
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (0.16 + 0.26 * g.ext) * alpha;
    ctx.strokeStyle = g.color;
    ctx.lineWidth = 10 + 12 * g.ext;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(g.rx, g.ry);
    ctx.quadraticCurveTo(g.cx, g.cy, g.tx, g.ty);
    ctx.stroke();
    ctx.restore();

    const N = 9;
    const spine: Array<{ x: number; y: number }> = [];
    for (let k = 0; k <= N; k += 1) {
      const tt = k / N;
      const u = 1 - tt;
      spine.push({
        x: u * u * g.rx + 2 * u * tt * g.cx + tt * tt * g.tx,
        y: u * u * g.ry + 2 * u * tt * g.cy + tt * tt * g.ty,
      });
    }
    const left: Array<[number, number]> = [];
    const right: Array<[number, number]> = [];
    const grow = 0.62 + 0.38 * Math.max(g.ext, 0.4);
    for (let k = 0; k <= N; k += 1) {
      const p = spine[k];
      const prev = spine[Math.max(0, k - 1)];
      const next = spine[Math.min(N, k + 1)];
      let dx = next.x - prev.x;
      let dy = next.y - prev.y;
      const dl = Math.hypot(dx, dy) || 1;
      dx /= dl;
      dy /= dl;
      const tt = k / N;
      const w = (g.half * Math.pow(1 - tt, 0.72) + 1.1) * grow;
      const nx = -dy;
      const ny = dx;
      left.push([p.x + nx * w, p.y + ny * w]);
      right.push([p.x - nx * w, p.y - ny * w]);
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createLinearGradient(g.rx, g.ry, g.tx, g.ty);
    grad.addColorStop(0, g.color);
    grad.addColorStop(0.72, g.color);
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let k = 1; k <= N; k += 1) ctx.lineTo(left[k][0], left[k][1]);
    for (let k = N; k >= 0; k -= 1) ctx.lineTo(right[k][0], right[k][1]);
    ctx.closePath();
    ctx.fill();
    // core highlight
    ctx.globalAlpha = alpha * 0.42;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(spine[1].x, spine[1].y);
    for (let k = 2; k <= 7; k += 1) ctx.lineTo(spine[k].x, spine[k].y);
    ctx.stroke();
    ctx.restore();
  }

  function drawTongues(t: number) {
    void t;
    const inTube = phase === 'tube';
    ctx.save();
    if (inTube) {
      ctx.beginPath();
      ctx.arc(TUBE.x, TUBE.y, TUBE.radius - 1, 0, TAU);
      ctx.clip();
    }
    // trails
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i += 1) {
      const trail = trails[i];
      for (let k = 0; k < trail.length; k += 1) {
        const p = trail[k];
        const a = (1 - k / 8) * 0.3;
        ctx.globalAlpha = a;
        ctx.fillStyle = LINEAGE[i];
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4 - k * 0.35, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
    // tongues
    for (let i = 0; i < 3; i += 1) {
      const g = tongueGeometry(i);
      const alpha = attack ? 1 : 0.86;
      drawTongue(g, alpha);
    }
    ctx.restore();
  }

  function drawParticles() {
    // shards (glass)
    for (const s of shards) {
      const a = clamp(1 - s.life / s.max, 0, 1);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.globalAlpha = clamp(a * 1.6, 0, 1);
      ctx.fillStyle = s.tone === 'amber' ? '#fde68a' : s.tone === 'red' ? '#fecaca' : '#bdf3ff';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -s.size);
      ctx.lineTo(s.size * 0.72, s.size * 0.55);
      ctx.lineTo(-s.size * 0.58, s.size * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // sparks
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of sparks) {
      const a = clamp(1 - s.life / s.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (0.5 + 0.5 * a), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLabels(t: number) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const placed: Array<{ x: number; y: number; w: number }> = [];
    for (let i = 0; i < professors.length; i += 1) {
      const p = professors[i];
      if (p.phase === 'eaten') continue;
      const name = p.name.toUpperCase();
      ctx.font = "700 9px 'JetBrains Mono', monospace";
      const textW = ctx.measureText(name).width;
      const w = textW + 24;
      const nx = clamp(p.x, w / 2 + 10, WORLD_W - w / 2 - 10);
      // Alternate heights and lift any tag that would collide with one already placed.
      let ny = clamp(p.y - 40 - (i % 2 === 1 ? 12 : 0), 46, WORLD_H - 20);
      for (let guard = 0; guard < 5; guard += 1) {
        const hit = placed.find(
          (tag) => Math.abs(tag.x - nx) < (tag.w + w) / 2 + 6 && Math.abs(tag.y - ny) < 19
        );
        if (!hit) break;
        // Prefer lifting above a neighbour; near the top edge, drop below instead.
        const above = hit.y - 19;
        ny = above >= 38 ? above : Math.min(WORLD_H - 20, hit.y + 19);
      }
      placed.push({ x: nx, y: ny, w });
      fillRoundRect(ctx, nx - w / 2, ny - 8, w, 16, 8, 'rgba(3, 11, 8, 0.82)');
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.arc(nx - w / 2 + 9, ny, 2.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#e9f6ee';
      ctx.fillText(name, nx + 4, ny + 0.5);
      // alarm mark for panic / cower
      if (p.panicT > 0 || p.phase === 'cower') {
        const bounce = Math.sin(t * 11 + p.bob) * 2;
        const ex = nx + w / 2 - 4;
        const ey = ny - 16 + bounce;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(ex, ey, 8, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#1a1405';
        ctx.font = "800 11px 'Plus Jakarta Sans', system-ui, sans-serif";
        ctx.fillText('!', ex, ey + 0.5);
      }
    }
    ctx.restore();
  }

  function drawReticle() {
    if (!pointer.active || intro || phase === 'escaping') return;
    ctx.save();
    ctx.translate(pointer.x, pointer.y);
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, TAU);
    ctx.moveTo(-15, 0);
    ctx.lineTo(-5, 0);
    ctx.moveTo(5, 0);
    ctx.lineTo(15, 0);
    ctx.moveTo(0, -15);
    ctx.lineTo(0, -5);
    ctx.moveTo(0, 5);
    ctx.lineTo(0, 15);
    ctx.stroke();
    ctx.fillStyle = 'rgba(103, 232, 249, 0.8)';
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function buildStaticBackground(): HTMLCanvasElement | null {
    // Render the static lab at (roughly) the device resolution so each frame is a near 1:1 blit.
    const res = clamp(view.dpr * view.scale, 1, 2.6);
    const off = document.createElement('canvas');
    off.width = Math.ceil(WORLD_W * res);
    off.height = Math.ceil(WORLD_H * res);
    const octx = off.getContext('2d', { alpha: false });
    if (!octx) return null;
    ctx = octx;
    octx.setTransform(res, 0, 0, res, 0, 0);
    try {
      drawFloor();
      drawProps(0);
    } finally {
      ctx = mainCtx;
    }
    return off;
  }

  function drawBackdrop() {
    if (staticBg) {
      ctx.drawImage(staticBg, 0, 0, WORLD_W, WORLD_H);
    } else {
      drawFloor();
      drawProps(time);
    }
  }

  function draw() {
    if (view.cssW <= 1) return;
    const { dpr, scale } = view;
    const t = time;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#020705';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const shakeAmp = shake * (reduced ? 0.15 : 1);
    const sx = shakeAmp > 0.1 ? (Math.random() * 2 - 1) * shakeAmp : 0;
    const sy = shakeAmp > 0.1 ? (Math.random() * 2 - 1) * shakeAmp : 0;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * sx * scale, dpr * sy * scale);

    drawBackdrop();
    drawLights(t);
    drawExit(t);
    drawTubeBase(t);

    // entities
    for (const p of professors) {
      if (p.phase !== 'eaten') drawProfessorShadow(p);
    }
    for (const p of professors) {
      if (p.phase !== 'eaten') drawProfessor(p, t);
    }
    drawPlayer(t);
    drawTongues(t);
    if (phase === 'tube') drawTubeFront(t);
    else drawBrokenRingFront(t);

    drawParticles();
    drawLabels(t);
    drawReticle();

    // ---- screen-space post effects ----
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const alert = phase === 'tube' ? (1 - integrity / 100) * 0.06 : 0.028;
    if (alert > 0.004) {
      ctx.fillStyle = `rgba(248, 113, 113, ${alert * (0.75 + 0.25 * Math.sin(t * 5))})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (flash > 0.012) {
      ctx.fillStyle = `rgba(${flashRgb}, ${flash * (reduced ? 0.32 : 0.58)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  /* ---------------------------------- loop ---------------------------------- */
  function loop(now: number) {
    if (!running || finished || destroyed) return;
    raf = requestAnimationFrame(loop);
    let raw = lastNow ? (now - lastNow) / 1000 : 0.016;
    lastNow = now;
    if (!isFinite(raw) || raw <= 0) raw = 0.016;
    raw = Math.min(raw, 0.1);
    if (document.hidden) return;
    // Sub-step slow frames so game speed stays real-time even when the renderer is busy.
    let remaining = raw;
    while (remaining > 0 && !finished && running) {
      const step = Math.min(0.04, remaining);
      update(step);
      remaining -= step;
    }
    draw();
  }

  /* --------------------------------- input ---------------------------------- */
  function focusableButtons(): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled])'));
  }

  function onKeyDown(event: KeyboardEvent) {
    if (destroyed || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;

    if (event.key === 'Tab' || event.code === 'Tab') {
      const focusables = focusableButtons();
      if (focusables.length === 0) {
        event.preventDefault();
        event.stopPropagation();
        root.focus({ preventScroll: true });
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      const inside = active instanceof HTMLElement && root.contains(active);
      event.stopPropagation();
      if (event.shiftKey ? !inside || active === first || active === root : !inside || active === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
      return;
    }

    const code = normalizeKey(event);
    if (!code) return;
    event.preventDefault();
    event.stopPropagation();

    const isEnter = code === 'Enter';
    const isSpace = code === 'Space';
    const isEscape = code === 'Escape';

    // Focused buttons inside the dialog: claim the key and trigger the control ourselves.
    const active = document.activeElement;
    if (
      (isEnter || isSpace) &&
      active instanceof HTMLElement &&
      active.tagName === 'BUTTON' &&
      root.contains(active)
    ) {
      if (!event.repeat) (active as HTMLButtonElement).click();
      return;
    }

    if (isEscape) {
      finish();
      return;
    }

    if (isEnter || isSpace) {
      if (intro) {
        if (!event.repeat) dismissIntro();
        return;
      }
      if (isSpace) keys.add('Space');
      return;
    }

    if (MOVE_KEYS.has(code)) {
      keys.add(code);
      pointer.active = false;
    }
  }

  function onKeyUp(event: KeyboardEvent) {
    if (destroyed) return;
    const code = normalizeKey(event);
    if (!code) return;
    event.preventDefault();
    event.stopPropagation();
    keys.delete(code);
  }

  function onPointerMove(event: PointerEvent) {
    if (destroyed) return;
    const p = toWorld(event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.active = true;
  }

  function onPointerDown(event: PointerEvent) {
    if (destroyed || event.button !== 0) return;
    event.preventDefault();
    const p = toWorld(event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.active = true;
    if (intro || phase === 'escaping' || finished) return;
    mouseDown = true;
  }

  function onPointerUp(event: PointerEvent) {
    if (event.button === 0) mouseDown = false;
  }

  function onPointerLeave() {
    mouseDown = false;
  }

  function onContextMenu(event: Event) {
    event.preventDefault();
  }

  function onWindowBlur() {
    keys.clear();
    mouseDown = false;
  }

  function onVisibilityChange() {
    if (document.hidden) {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      keys.clear();
      mouseDown = false;
      lastNow = 0;
    } else if (!running && !finished && !destroyed) {
      running = true;
      lastNow = 0;
      raf = requestAnimationFrame(loop);
    }
  }

  function onResize() {
    resize();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    keys.clear();
    mouseDown = false;
    voiceQueue.length = 0;
    screamQueue.length = 0;
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('contextmenu', onContextMenu);
    ro?.disconnect();
    ro = null;
    staticBg = null;
    root.classList.remove('pbk-escaping');
    mq.removeEventListener?.('change', onReducedChange);
  }

  /* --------------------------------- mount ---------------------------------- */
  root.classList.remove('pbk-escaping');
  resize();
  staticBg = buildStaticBackground();
  // Re-bake once the web fonts arrive so the baked labels use the real typefaces.
  document.fonts?.ready
    .then(() => {
      if (!destroyed && !finished) staticBg = buildStaticBackground();
    })
    .catch(() => {});
  ro = new ResizeObserver(() => resize());
  ro.observe(root);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', onWindowBlur);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibilityChange);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('contextmenu', onContextMenu);
  root.focus({ preventScroll: true });
  lastNow = 0;
  running = true;
  raf = requestAnimationFrame(loop);

  return {
    dismissIntro,
    skip: finish,
    destroy,
  };
}
