import * as THREE from 'three';
import {
  CharacterAppearance,
  EvolutionState,
  computeMatriarchStats,
  resolveEvolvedForm,
} from './evolution';
import { EnemyKind, EvolvedForm, NestSuitability, PickupKind, PropKind } from './types';

export function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      const vendor = String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || '');
      const info = `${vendor} ${renderer}`;
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(info)) {
        return true;
      }
    }
    const baseRenderer = String(gl.getParameter(gl.RENDERER) || '');
    if (/SwiftShader|llvmpipe|softpipe|Software/i.test(baseRenderer)) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export interface SharedTextures {
  bark: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  barkRough: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  rockRough: THREE.CanvasTexture;
  chitin: THREE.CanvasTexture;
  chitinBump: THREE.CanvasTexture;
  chitinNormal: THREE.CanvasTexture;
  chitinRough: THREE.CanvasTexture;
  flesh: THREE.CanvasTexture;
  fleshBump: THREE.CanvasTexture;
  fleshNormal: THREE.CanvasTexture;
  fleshRough: THREE.CanvasTexture;
  bone: THREE.CanvasTexture;
  boneNormal: THREE.CanvasTexture;
  boneRough: THREE.CanvasTexture;
  foliage: THREE.CanvasTexture;
  foliageRough: THREE.CanvasTexture;
  padRidgedBump: THREE.CanvasTexture;
  padHexBump: THREE.CanvasTexture;
  padSuctionBump: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  dispose: () => void;
}

export function createSharedTextures(maxAnisotropy = 4): SharedTextures {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  const makeTex = (
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    isColor: boolean,
    repeat = 1,
    size = 128
  ) => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (ctx) draw(ctx, size, size);
    const t = new THREE.CanvasTexture(c);
    if (isColor) {
      t.colorSpace = THREE.SRGBColorSpace;
    }
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    if (repeat !== 1) t.repeat.set(repeat, repeat);
    return t;
  };

  // Deterministic pseudo-noise helpers for crisp organic 256x256 PBR heightfields
  const hash2 = (x: number, y: number, seed: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const vnoise = (x: number, y: number, period: number, seed: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y0 = ((yi % period) + period) % period;
    const y1 = (y0 + 1) % period;
    const a = hash2(x0, y0, seed);
    const b = hash2(x1, y0, seed);
    const c = hash2(x0, y1, seed);
    const d = hash2(x1, y1, seed);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  const fbmTile = (u: number, v: number, baseFreq: number, octaves: number, seed: number) => {
    let sum = 0;
    let amp = 0.5;
    let freq = baseFreq;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += amp * vnoise(u * freq, v * freq, freq, seed + o * 17);
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  };

  const makeHeightPBR = (
    size: number,
    strength: number,
    heightFn: (u: number, v: number) => number,
    albedoFn: (h: number, u: number, v: number) => [number, number, number],
    roughFn: (h: number, u: number, v: number) => number
  ) => {
    const heights = new Float32Array(size * size);
    const albedoData = new Uint8ClampedArray(size * size * 4);
    const roughData = new Uint8ClampedArray(size * size * 4);
    const normData = new Uint8ClampedArray(size * size * 4);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const h = Math.max(0, Math.min(1, heightFn(u, v)));
        const idx = y * size + x;
        heights[idx] = h;
        const [ar, ag, ab] = albedoFn(h, u, v);
        const p = idx * 4;
        albedoData[p] = Math.max(0, Math.min(255, Math.round(ar)));
        albedoData[p + 1] = Math.max(0, Math.min(255, Math.round(ag)));
        albedoData[p + 2] = Math.max(0, Math.min(255, Math.round(ab)));
        albedoData[p + 3] = 255;

        const rv = Math.max(0, Math.min(255, Math.round(roughFn(h, u, v) * 255)));
        roughData[p] = rv;
        roughData[p + 1] = rv;
        roughData[p + 2] = rv;
        roughData[p + 3] = 255;
      }
    }

    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
        const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
        let nx = -dx;
        let ny = -dy;
        let nz = 1.0;
        const inv = 1 / Math.hypot(nx, ny, nz);
        nx *= inv;
        ny *= inv;
        nz *= inv;
        const p = (y * size + x) * 4;
        normData[p] = Math.round((nx * 0.5 + 0.5) * 255);
        normData[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        normData[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        normData[p + 3] = 255;
      }
    }

    const toCanvasTex = (data: Uint8ClampedArray, isColor: boolean) => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      if (ctx) {
        const img = ctx.createImageData(size, size);
        img.data.set(data);
        ctx.putImageData(img, 0, 0);
      }
      const tex = new THREE.CanvasTexture(c);
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = aniso;
      return tex;
    };

    const bumpData = new Uint8ClampedArray(size * size * 4);
    for (let i = 0; i < heights.length; i++) {
      const b = Math.round(heights[i] * 255);
      const p = i * 4;
      bumpData[p] = b;
      bumpData[p + 1] = b;
      bumpData[p + 2] = b;
      bumpData[p + 3] = 255;
    }

    return {
      albedo: toCanvasTex(albedoData, true),
      normal: toCanvasTex(normData, false),
      rough: toCanvasTex(roughData, false),
      bump: toCanvasTex(bumpData, false),
    };
  };

  // Ridged Tree Bark (Albedo + Linear Bump + Linear Roughness)
  const bark = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#5a3c26';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 48; i++) {
      const x = (i * 19) % w;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(26,16,8,0.48)' : 'rgba(136,102,68,0.3)';
      ctx.fillRect(x, 0, 2 + (i % 4), h);
    }
    for (let i = 0; i < 72; i++) {
      ctx.fillStyle = 'rgba(20,12,6,0.34)';
      ctx.fillRect((i * 37) % w, (i * 23) % h, 4, 10);
    }
  }, true);

  const barkBump = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 52; i++) {
      const x = (i * 17) % w;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(38,38,38,0.65)' : 'rgba(220,220,220,0.45)';
      ctx.fillRect(x, 0, 2 + (i % 4), h);
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = 'rgba(40,40,40,0.5)';
      ctx.fillRect((i * 31) % w, (i * 29) % h, 3, 12);
    }
  }, false);

  const barkRough = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#e0e0e0';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 42; i++) {
      const x = (i * 21) % w;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(155,155,155,0.45)' : 'rgba(245,245,245,0.4)';
      ctx.fillRect(x, 0, 3, h);
    }
  }, false);

  // Mossy Rock & Mineral Maps (Linear Bump + Roughness)
  const rockBump = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      const x = (i * 41) % w;
      const y = (i * 79) % h;
      const r = 3 + (i % 9);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(215,215,215,0.34)' : 'rgba(42,42,42,0.36)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(48,48,48,0.4)';
    ctx.lineWidth = 1.5;
    for (let y = 4; y < h; y += 10) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + (y % 20 === 4 ? 4 : -4));
      ctx.stroke();
    }
  }, false);

  const rockRough = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#d8d8d8';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = i % 4 === 0 ? 'rgba(165,165,165,0.4)' : 'rgba(242,242,242,0.4)';
      ctx.beginPath();
      ctx.arc((i * 53) % w, (i * 67) % h, 5 + (i % 8), 0, Math.PI * 2);
      ctx.fill();
    }
  }, false);

  // 1. Wet Dark Chitin Armor / Carapace PBR (Organic Ridges, Crevices & Pores, Roughness ~0.25-0.65)
  const chitinPBR = makeHeightPBR(
    256,
    5.2,
    (u, v) => {
      const macro = fbmTile(u, v, 4, 4, 11);
      const grain = fbmTile(u, v, 24, 3, 29);
      // Organic overlapping armor striations + recessed seams
      const seamWave = Math.abs(Math.sin((v * 5 + macro * 1.4) * Math.PI));
      const plate = Math.pow(seamWave, 0.35);
      const pores = grain < 0.33 ? -0.18 * (0.33 - grain) * 3 : 0;
      const microRidge = Math.sin((u * 18 + macro * 3.5) * Math.PI * 2) * 0.04;
      return 0.25 + plate * 0.56 + (macro - 0.5) * 0.22 + (grain - 0.5) * 0.14 + microRidge + pores;
    },
    (h, u, v) => {
      const mottle = fbmTile(u, v, 6, 3, 43);
      // Neutral-cool mottled slate/charcoal multiplier preserving custom carapaceColor tints
      const luma = 138 + h * 92 + (mottle - 0.5) * 26;
      return [luma * 0.94, luma * 0.98, luma * 1.03];
    },
    (h, u, v) => {
      // Exposed damp chitin ridges ~0.26; dusty micro-pits and plate crevices ~0.62
      const damp = fbmTile(u, v, 8, 2, 71);
      return 0.64 - h * 0.36 + (damp - 0.5) * 0.08;
    }
  );

  // 2. Organic Fleshy Membranes / Inner Maw / Ribcage (Fibrous Striations, Veins, Desaturated Crimson Tone)
  const fleshPBR = makeHeightPBR(
    256,
    6.4,
    (u, v) => {
      const warp = fbmTile(u, v, 5, 3, 101);
      const fiber = Math.sin((u * 14 + warp * 2.6) * Math.PI * 2) * 0.5 + 0.5;
      const vein = Math.exp(-Math.pow((Math.sin((v * 4 + warp * 1.9) * Math.PI) - 0.15) * 5.2, 2));
      const cell = fbmTile(u, v, 22, 3, 131);
      return 0.28 + fiber * 0.34 + vein * 0.24 + (cell - 0.5) * 0.22;
    },
    (h, u, v) => {
      const bruise = fbmTile(u, v, 6, 3, 157);
      // Warm desaturated umber-crimson modulation (no neon red)
      const base = 132 + h * 78 + (bruise - 0.5) * 28;
      return [base * 1.08, base * 0.78, base * 0.8];
    },
    (h) => {
      // Moist raised muscle fibers ~0.35, deeper tissue creases ~0.66
      return 0.66 - h * 0.31;
    }
  );

  // 3. Natural Bone / Keratin Horn Spikes, Fins & Claws (Lengthwise Fluting & Weathered Ivory Grain)
  const bonePBR = makeHeightPBR(
    256,
    4.6,
    (u, v) => {
      const flute = Math.sin((u * 16 + fbmTile(u, v, 4, 2, 211) * 1.4) * Math.PI * 2) * 0.5 + 0.5;
      const ring = Math.sin((v * 9 + fbmTile(u, v, 6, 2, 223) * 0.7) * Math.PI * 2) * 0.5 + 0.5;
      const grain = fbmTile(u, v, 20, 3, 241);
      return 0.26 + flute * 0.34 + ring * 0.14 + (grain - 0.5) * 0.22;
    },
    (h, u, v) => {
      const age = fbmTile(u, v, 5, 3, 263);
      // Natural ivory/horn mineral shade (crevices darker umber, ridges warm pale bone)
      const val = 148 + h * 86 + (age - 0.5) * 24;
      return [val * 1.02, val * 0.98, val * 0.91];
    },
    (h) => {
      // Smoother worn ridges ~0.48, matte weathered grooves ~0.82
      return 0.82 - h * 0.34;
    }
  );

  // Foliage (Albedo + Linear Roughness)
  const foliage = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#3b7a48';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(134,239,172,0.26)' : 'rgba(16,48,24,0.32)';
      ctx.beginPath();
      ctx.arc((i * 53) % w, (i * 89) % h, 4 + (i % 7), 0, Math.PI * 2);
      ctx.fill();
    }
  }, true);

  const foliageRough = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#c4c4c4';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(90,90,90,0.4)' : 'rgba(215,215,215,0.35)';
      ctx.beginPath();
      ctx.arc((i * 43) % w, (i * 71) % h, 4 + (i % 6), 0, Math.PI * 2);
      ctx.fill();
    }
  }, false);

  // Digitigrade Non-Slip Pad Grip Bump Maps (Ridged / Hex / Suction)
  const padRidgedBump = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#606060';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) {
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(0, y, w, 6);
    }
  }, false);

  const padHexBump = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#505050';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dcdcdc';
    for (let y = 0; y < h; y += 18) {
      for (let x = 0; x < w; x += 18) {
        const ox = (y / 18) % 2 === 0 ? 0 : 9;
        ctx.beginPath();
        ctx.arc(x + ox, y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, false);

  const padSuctionBump = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#909090';
    ctx.fillRect(0, 0, w, h);
    for (let y = 12; y < h; y += 24) {
      for (let x = 12; x < w; x += 24) {
        ctx.fillStyle = '#242424';
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ececec';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }, false);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64;
  glowCanvas.height = 64;
  const gctx = glowCanvas.getContext('2d');
  if (gctx) {
    const grad = gctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 64, 64);
  }
  const glowSprite = new THREE.CanvasTexture(glowCanvas);
  glowSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    bark,
    barkBump,
    barkRough,
    rockBump,
    rockRough,
    chitin: chitinPBR.albedo,
    chitinBump: chitinPBR.bump,
    chitinNormal: chitinPBR.normal,
    chitinRough: chitinPBR.rough,
    flesh: fleshPBR.albedo,
    fleshBump: fleshPBR.bump,
    fleshNormal: fleshPBR.normal,
    fleshRough: fleshPBR.rough,
    bone: bonePBR.albedo,
    boneNormal: bonePBR.normal,
    boneRough: bonePBR.rough,
    foliage,
    foliageRough,
    padRidgedBump,
    padHexBump,
    padSuctionBump,
    glowSprite,
    dispose: () => {
      bark.dispose();
      barkBump.dispose();
      barkRough.dispose();
      rockBump.dispose();
      rockRough.dispose();
      chitinPBR.albedo.dispose();
      chitinPBR.bump.dispose();
      chitinPBR.normal.dispose();
      chitinPBR.rough.dispose();
      fleshPBR.albedo.dispose();
      fleshPBR.bump.dispose();
      fleshPBR.normal.dispose();
      fleshPBR.rough.dispose();
      bonePBR.albedo.dispose();
      bonePBR.normal.dispose();
      bonePBR.rough.dispose();
      foliage.dispose();
      foliageRough.dispose();
      padRidgedBump.dispose();
      padHexBump.dispose();
      padSuctionBump.dispose();
      glowSprite.dispose();
    },
  };
}

export function disposeObject3D(obj: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => materials.add(m));
      } else {
        materials.add(mesh.material);
      }
    }
    const light = child as THREE.Light;
    if (light.isLight && typeof light.dispose === 'function') {
      light.dispose();
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

export type PreviewAnimationMode = 'idle' | 'walk' | 'maw_bloom' | 'tail_slam' | 'egg_lay' | 'birth';

export interface XenogorgonAnimateOpts {
  time: number;
  dt?: number;
  gaitPhase: number;
  tailPhase: number;
  speedRatio: number;
  slashTimer: number;
  slashDir: number;
  isBreathing: boolean;
  isSpittingAcid?: boolean;
  hitFlash: number;
  worldPos?: { x: number; y: number; z: number };
  headingAngle?: number;
  groundHeightAt?: (wxM: number, wzM: number) => number;
  eggLayProgress?: number;
  sacTransferStage?: 'idle' | 'transferring' | 'birthing';
  sacTransferProgress?: number;
  sacTransferMode?: 'standard' | 'drone' | null;
  broodGlowBoost?: number;
  heatGlowFactor?: number;
  treadmillMode?: boolean;
  previewAnim?: PreviewAnimationMode;
  showRigGuides?: boolean;
}

export interface XenogorgonRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  abdomenGroup: THREE.Group;
  rearAbdomenPivot: THREE.Group;
  birthingSacGroup?: THREE.Group;
  eggSocket: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  tailGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  legPairs: Array<{ left: THREE.Group; right: THREE.Group; phaseOffset: number }>;
  animate: (opts: XenogorgonAnimateOpts) => void;
  dispose: () => void;
}

interface LegIKJoint {
  hipPivot: THREE.Group;
  kneePivot: THREE.Group;
  hockPivot?: THREE.Group;
  side: -1 | 1;
  hipLocalX: number;
  hipLocalZ: number;
  femurLen: number;
  tibiaLen: number;
  isDigitigrade: boolean;
  phaseOffset: number;
  restOutX: number;
  restOutZ: number;
  isHind: boolean;
  initialized: boolean;
  plantedWorld: THREE.Vector3;
  stepStartWorld: THREE.Vector3;
  stepTargetWorld: THREE.Vector3;
  stepProgress: number;
  isStepping: boolean;
}

interface SpiderLimbIK {
  coxaPivot: THREE.Group;
  femurPivot: THREE.Group;
  tibiaPivot: THREE.Group;
  side: -1 | 1;
  phaseOffset: number;
  baseYaw: number;
}

interface RaptorialArmHandle {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  wrist: THREE.Group;
  tipNode: THREE.Object3D;
}

const _ikHipWorld = new THREE.Vector3();
const _ikFootWorld = new THREE.Vector3();
const _ikIdealWorld = new THREE.Vector3();
const _ikRel = new THREE.Vector3();
const _ikRootRight = new THREE.Vector3();
const _ikRootFwd = new THREE.Vector3();
const _ikInvQuat = new THREE.Quaternion();
const _rigWorldA = new THREE.Vector3();
const _rigWorldB = new THREE.Vector3();
const _rigInvRoot = new THREE.Matrix4();

/** Populates vertex color attribute on any geometry so vertexColors: true never renders black. */
function applyCavityAO(
  geo: THREE.BufferGeometry,
  shadeFn?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = norm ? norm.getX(i) : 0;
    const ny = norm ? norm.getY(i) : 1;
    const nz = norm ? norm.getZ(i) : 0;
    const s = shadeFn ? Math.max(0.18, Math.min(1.0, shadeFn(x, y, z, nx, ny, nz))) : 1.0;
    colors[i * 3] = s;
    colors[i * 3 + 1] = s;
    colors[i * 3 + 2] = s;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds a contoured organic body segment aligned along X (+X front, -X rear) with
 * tapering, dorsal ridge cresting, segmental rib folds, and baked joint-crease AO.
 */
function createSculptedSegmentGeo(
  rx: number,
  ry: number,
  rz: number,
  uSegs = 16,
  vSegs = 12,
  opts: {
    frontTaper?: number;
    rearTaper?: number;
    dorsalRidge?: number;
    ventralPinch?: number;
    ribFreq?: number;
    ribDepth?: number;
    phiStart?: number;
    phiLength?: number;
    thetaStart?: number;
    thetaLength?: number;
  } = {}
): THREE.BufferGeometry {
  const {
    frontTaper = 0.82,
    rearTaper = 0.78,
    dorsalRidge = 0.12,
    ventralPinch = 0.14,
    ribFreq = 3,
    ribDepth = 0.05,
    phiStart = 0,
    phiLength = Math.PI * 2,
    thetaStart = 0,
    thetaLength = Math.PI,
  } = opts;

  const geo = new THREE.SphereGeometry(1, uSegs, vSegs, phiStart, phiLength, thetaStart, thetaLength);
  const pos = geo.attributes.position;
  const count = pos.count;
  const aoVals = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const tX = Math.max(-1, Math.min(1, x)); // +1 front, -1 rear
    const taper =
      tX >= 0
        ? 1 - (1 - frontTaper) * Math.pow(tX, 1.4)
        : 1 - (1 - rearTaper) * Math.pow(-tX, 1.4);

    // Sculpted rib corrugations & dorsal spine ridge
    const rib = Math.sin(tX * Math.PI * ribFreq) * ribDepth * (1 - Math.abs(tX) * 0.45);
    const dorsal = y > 0.25 ? Math.pow(y, 2.2) * dorsalRidge * (1 - Math.abs(z) * 0.75) : 0;
    const ventral = y < -0.15 ? 1 - ventralPinch * (-y) : 1;

    x *= rx;
    y = (y * taper * (1 + rib) + dorsal) * ry;
    z = z * taper * ventral * (1 + rib * 0.7) * rz;

    pos.setXYZ(i, x, y, z);

    // Darken joint ends & ventral crevices for grounded contact shading
    const jointCrease = 1 - 0.46 * Math.pow(Math.abs(tX), 1.9);
    const underShadow = y < 0 ? 1 - 0.34 * Math.min(1, -y / Math.max(0.05, ry)) : 1;
    const ribCrease = 1 - Math.max(0, -rib) * 2.2;
    aoVals[i] = Math.max(0.28, Math.min(1.0, jointCrease * underShadow * ribCrease));
  }

  geo.computeVertexNormals();
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const c = aoVals[i];
    colors[i * 3] = c;
    colors[i * 3 + 1] = c;
    colors[i * 3 + 2] = c;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds a tapered, slightly bowed anatomical limb bone along -Y (0 at proximal joint to -len at distal joint)
 * with muscular upper-third swell, tendon taper, and darkened joint creases.
 */
function createTaperedLimbGeo(
  len: number,
  rProximal: number,
  rDistal: number,
  bowX = 0.04,
  bowZ = 0.0,
  segsLen = 10,
  segsRad = 10
): THREE.BufferGeometry {
  const rings = segsLen + 1;
  const cols = segsRad + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings; r++) {
    const t = r / segsLen; // 0 = proximal, 1 = distal
    const y = -t * len;
    // Muscle belly swells around t=0.28 then tapers cleanly into distal tendon
    const muscle = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.28;
    const baseR = rProximal * (1 - t) + rDistal * t;
    const rad = baseR * (0.86 + muscle);
    const offX = Math.sin(t * Math.PI) * bowX * len;
    const offZ = Math.sin(t * Math.PI) * bowZ * len;

    // Crease AO at proximal and distal joints
    const jointAO = 0.52 + 0.48 * Math.sin(t * Math.PI);

    for (let c = 0; c < cols; c++) {
      const a = (c / segsRad) * Math.PI * 2;
      // Subtle oval cross section + dorsal tendon ridge
      const ridge = 1 + 0.08 * Math.cos(a * 2);
      const px = offX + Math.cos(a) * rad * ridge;
      const pz = offZ + Math.sin(a) * rad * 0.9;
      positions.push(px, y, pz);
      uvs.push(c / segsRad, t);
      const shade = jointAO * (0.88 + 0.12 * Math.sin(a));
      colors.push(shade, shade, shade);
    }
  }

  for (let r = 0; r < segsLen; r++) {
    for (let c = 0; c < segsRad; c++) {
      const i0 = r * cols + c;
      const i1 = i0 + cols;
      indices.push(i0, i1, i0 + 1);
      indices.push(i0 + 1, i1, i1 + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a curved hooked horn/claw/fang extending along +Y and curving toward -X/+Z (curveAngle in radians),
 * with sharp lateral bevels, dorsal keel, and keratin root-to-tip shading.
 */
function createCurvedClawGeo(
  len: number,
  rBase: number,
  curveAngle = 0.65,
  segsLen = 8,
  segsRad = 6
): THREE.BufferGeometry {
  const rings = segsLen + 1;
  const cols = segsRad + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings; r++) {
    const t = Math.max(0, Math.min(1, r / segsLen));
    const rad = Math.max(0.001, rBase * Math.pow(Math.max(0, 1 - t), 0.85));
    const theta = t * curveAngle;
    // Arc centerline in XY plane curving along -X as it rises in +Y
    const cx = -Math.sin(theta * 0.65) * (t * len * 0.48);
    const cy = Math.cos(theta * 0.35) * (t * len);
    const rootAO = 0.5 + 0.48 * Math.pow(t, 0.65);

    for (let c = 0; c < cols; c++) {
      const a = (c / segsRad) * Math.PI * 2;
      // Lateral blade compression for razor claw profile
      const lx = Math.cos(a) * rad * 1.15;
      const lz = Math.sin(a) * rad * 0.62;
      const rx = cx + lx * Math.cos(theta) - 0;
      const ry = cy - lx * Math.sin(theta);
      positions.push(rx, ry, lz);
      uvs.push(c / segsRad, t);
      colors.push(rootAO, rootAO * 0.98, rootAO * 0.94);
    }
  }

  for (let r = 0; r < segsLen; r++) {
    for (let c = 0; c < segsRad; c++) {
      const i0 = r * cols + c;
      const i1 = i0 + cols;
      indices.push(i0, i1, i0 + 1);
      indices.push(i0 + 1, i1, i1 + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a curved overlapping carapace scale/plate pointing along -X with central dorsal keel and root AO. */
function createCarapaceScaleGeo(len: number, width: number, thickness: number, arch = 0.08): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(len, thickness, width, 4, 1, 4);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const safeLen = Math.max(1e-4, len);
  const safeWidth = Math.max(1e-4, width);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = Math.max(0, Math.min(1, x / safeLen + 0.5)); // 0 = rear tip (-X), 1 = front root (+X)
    const v = Math.min(1, Math.abs(z) / (safeWidth * 0.5 + 1e-4)); // 0 center, 1 edge
    const taperW = 0.25 + 0.75 * Math.sin(Math.min(1, u * 0.85) * Math.PI * 0.5);
    const keel = (1 - v) * thickness * 0.75;
    const drop = Math.pow(Math.max(0, 1 - u), 1.4) * arch - v * v * arch * 0.6;
    pos.setXYZ(i, x, y * (1 - v * 0.5) + (y > 0 ? keel : 0) + drop, z * taperW);

    // Darken under-scale and root joint crease
    const ao = (y < 0 ? 0.48 : 0.94) * (0.55 + 0.45 * (1 - u * 0.65));
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao;
    colors[i * 3 + 2] = ao;
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Builds a recessed socket collar so spikes, scales, and joints nest inside anatomical rims. */
function createSocketCollarGeo(radius: number, height: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(radius * 1.15, -height * 0.4),
    new THREE.Vector2(radius * 1.28, 0),
    new THREE.Vector2(radius * 0.92, height * 0.55),
    new THREE.Vector2(radius * 0.55, height * 0.2),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  return applyCavityAO(geo, (_x, y) => (y > height * 0.25 ? 0.45 : 0.78));
}

/**
 * Builds a curved organic Demogorgon maw petal extending along +X from hinge at x=0,
 * with curled tip, cupped concave cross-section, raised central spine, and darkened throat root.
 */
function createCurvedPetalGeo(len: number, width: number, thickness: number, curl = 0.11): THREE.BufferGeometry {
  const segU = 8;
  const segV = 6;
  const cols = segV + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let layer = 0; layer < 2; layer++) {
    const signY = layer === 0 ? 1 : -1;
    const baseIdx = (layer * (segU + 1)) * cols;
    for (let uIdx = 0; uIdx <= segU; uIdx++) {
      const u = uIdx / segU; // 0 = base hinge, 1 = tip
      const x = u * len;
      const w = width * Math.sin(Math.pow(u * 0.92 + 0.08, 0.75) * Math.PI * 0.85);
      const liftY = Math.pow(u, 1.8) * curl;
      const localThick = thickness * (1 - u * 0.72);
      const rootAO = 0.44 + 0.56 * Math.pow(u, 0.7);

      for (let vIdx = 0; vIdx <= segV; vIdx++) {
        const v = (vIdx / segV) * 2 - 1; // -1..+1 across width
        const z = v * w;
        // Cupped inner face (-Y), ridged outer face (+Y)
        const cup = (1 - v * v) * 0.032 * (1 - u * 0.3);
        const ridge = layer === 0 ? (1 - Math.abs(v)) * localThick * 0.9 : 0;
        const y = liftY + signY * (localThick * 0.5 * (1 - v * v * 0.55)) - cup + ridge;
        positions.push(x, y, z);
        uvs.push(u, v * 0.5 + 0.5);
        const c = rootAO * (layer === 1 ? 0.78 : 0.96);
        colors.push(c, c, c);
      }
    }

    for (let uIdx = 0; uIdx < segU; uIdx++) {
      for (let vIdx = 0; vIdx < segV; vIdx++) {
        const i0 = baseIdx + uIdx * cols + vIdx;
        const i1 = i0 + cols;
        if (layer === 0) {
          indices.push(i0, i0 + 1, i1);
          indices.push(i0 + 1, i1 + 1, i1);
        } else {
          indices.push(i0, i1, i0 + 1);
          indices.push(i0 + 1, i1, i1 + 1);
        }
      }
    }
  }

  // Stitch outer/inner perimeter edges so petal is solid manifold
  const backOffset = (segU + 1) * cols;
  for (let uIdx = 0; uIdx < segU; uIdx++) {
    for (const vEdge of [0, segV]) {
      const t0 = uIdx * cols + vEdge;
      const t1 = (uIdx + 1) * cols + vEdge;
      const b0 = backOffset + t0;
      const b1 = backOffset + t1;
      if (vEdge === 0) {
        indices.push(t0, b0, t1, t1, b0, b1);
      } else {
        indices.push(t0, t1, b0, t1, b1, b0);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a recessed striated gullet cavity funnel opening toward +X inside the Demogorgon maw. */
function createThroatCavityGeo(radius: number, depth: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.015, -depth),
    new THREE.Vector2(radius * 0.45, -depth * 0.72),
    new THREE.Vector2(radius * 0.72, -depth * 0.34),
    new THREE.Vector2(radius * 1.05, 0.01),
    new THREE.Vector2(radius * 1.16, 0.03),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.rotateZ(-Math.PI * 0.5); // Mouth opens toward +X
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, y);
    const fold = Math.sin(a * 6) * 0.014;
    pos.setXYZ(i, x, y + Math.cos(a) * fold, z + Math.sin(a) * fold);
    const depthFactor = Math.max(0, Math.min(1, (x + depth) / (depth + 0.04)));
    const shade = 0.08 + 0.65 * Math.pow(depthFactor, 1.5);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds a double-beveled, gently curved predator knife blade extending along -X from x=0 (hilt)
 * to x=-len (razor point), with dorsal fuller/spine ridge and darkened hilt cavity AO.
 */
function createKnifeBladeGeo(len: number, width: number, thickness: number): THREE.BufferGeometry {
  const segU = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  // 4-point diamond cross-section per U ring: dorsal spine (+Y), right bevel (+Z), ventral cutting edge (-Y), left bevel (-Z)
  for (let i = 0; i <= segU; i++) {
    const u = i / segU; // 0 = hilt, 1 = razor tip
    const x = -u * len;
    // Slight saber sweep upward toward tip, tapering to sharp point
    const sweepY = Math.pow(u, 1.7) * width * 0.24;
    const wProfile =
      u < 0.22
        ? 0.55 + (u / 0.22) * 0.45
        : Math.max(0.012, Math.pow(Math.max(0, 1 - (u - 0.22) / 0.78), 0.78));
    const halfH = width * 0.5 * wProfile;
    const halfT = thickness * 0.5 * Math.max(0.04, 1 - u * 0.88);
    const serration = u > 0.15 && u < 0.72 ? Math.sin(u * Math.PI * 10) * width * 0.035 : 0;

    // AO: darkened socket at hilt, bright polished razor edges along blade
    const hiltAO = 0.48 + 0.5 * Math.pow(u, 0.45);
    const spineShade = hiltAO * 0.84;
    const edgeShade = Math.min(1.0, hiltAO * 1.05);

    const ringPts: Array<[number, number, number, number]> = [
      [x, sweepY + halfH * 0.85, 0, spineShade], // 0: dorsal spine
      [x, sweepY + halfH * 0.08, halfT, hiltAO], // 1: right ridge
      [x, sweepY - halfH - serration, 0, edgeShade], // 2: sharpened ventral edge
      [x, sweepY + halfH * 0.08, -halfT, hiltAO], // 3: left ridge
    ];

    for (let k = 0; k < 4; k++) {
      const [px, py, pz, c] = ringPts[k];
      positions.push(px, py, pz);
      uvs.push(u, k / 4);
      colors.push(c, c, c);
    }
  }

  for (let i = 0; i < segU; i++) {
    const b0 = i * 4;
    const b1 = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      indices.push(b0 + k, b1 + k, b0 + kn);
      indices.push(b0 + kn, b1 + k, b1 + kn);
    }
  }

  // Cap hilt face
  indices.push(0, 2, 1, 0, 3, 2);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildRaptorialForelimb(
  side: -1 | 1,
  armMat: THREE.Material,
  fleshMat: THREE.Material,
  clawMat: THREE.Material,
  boneMat: THREE.Material,
  scale = 1
): RaptorialArmHandle {
  const shoulder = new THREE.Group();

  const shoulderSocket = new THREE.Mesh(
    createSocketCollarGeo(0.095 * scale, 0.1 * scale),
    fleshMat
  );
  shoulderSocket.rotation.z = -Math.PI * 0.35;
  shoulder.add(shoulderSocket);

  // Tapered muscular humerus angled down/forward
  const humerus = new THREE.Mesh(
    createTaperedLimbGeo(0.42 * scale, 0.1 * scale, 0.068 * scale, 0.06, side * 0.03),
    armMat
  );
  humerus.rotation.z = Math.PI * 0.34;
  humerus.castShadow = true;
  humerus.receiveShadow = true;
  shoulder.add(humerus);

  const elbow = new THREE.Group();
  elbow.position.set(0.32 * scale, -0.21 * scale, side * 0.07 * scale);
  shoulder.add(elbow);

  const elbowJoint = new THREE.Mesh(
    applyCavityAO(new THREE.DodecahedronGeometry(0.078 * scale, 1), (_x, y) => (y < 0 ? 0.56 : 0.92)),
    fleshMat
  );
  elbowJoint.scale.set(1.15, 0.9, 0.85);
  elbow.add(elbowJoint);

  // Condyle spur at elbow knuckle
  const elbowSpur = new THREE.Mesh(createCurvedClawGeo(0.11 * scale, 0.024 * scale, 0.45), boneMat);
  elbowSpur.rotation.z = 0.7;
  elbowSpur.position.set(-0.02 * scale, 0.02 * scale, 0);
  elbow.add(elbowSpur);

  // Tapered raptorial armored forearm angled forward-upward like a mantis/raptor strike arm
  const forearm = new THREE.Mesh(
    createTaperedLimbGeo(0.46 * scale, 0.088 * scale, 0.056 * scale, 0.05, 0),
    armMat
  );
  forearm.rotation.z = Math.PI * 0.6;
  forearm.castShadow = true;
  forearm.receiveShadow = true;
  elbow.add(forearm);

  // Serrated raptorial forearm bone spurs sitting in collars
  for (let i = 0; i < 3; i++) {
    const spur = new THREE.Mesh(createCurvedClawGeo(0.1 * scale, 0.02 * scale, 0.52), boneMat);
    spur.rotation.z = -Math.PI * 0.78;
    spur.position.set((0.12 + i * 0.11) * scale, -0.02 * scale, 0);
    elbow.add(spur);
  }

  const wrist = new THREE.Group();
  wrist.position.set(0.43 * scale, 0.11 * scale, 0);
  elbow.add(wrist);

  const palm = new THREE.Mesh(
    createSculptedSegmentGeo(0.11 * scale, 0.068 * scale, 0.082 * scale, 10, 8, {
      frontTaper: 0.72,
      rearTaper: 0.8,
    }),
    armMat
  );
  palm.position.set(0.06 * scale, 0, 0);
  wrist.add(palm);

  // 2-FINGER RAPTORIAL HOOKED CLAWS (curved keratin talons + knuckle sockets)
  for (const fingerIdx of [-1, 1]) {
    const fingerRoot = new THREE.Group();
    fingerRoot.position.set(0.13 * scale, 0, fingerIdx * 0.064 * scale);
    fingerRoot.rotation.y = fingerIdx * 0.16;
    wrist.add(fingerRoot);

    const knuckle = new THREE.Mesh(
      applyCavityAO(new THREE.DodecahedronGeometry(0.036 * scale, 1)),
      fleshMat
    );
    fingerRoot.add(knuckle);

    const phalanx = new THREE.Mesh(
      createTaperedLimbGeo(0.2 * scale, 0.034 * scale, 0.024 * scale, 0.04, 0),
      armMat
    );
    phalanx.rotation.z = Math.PI * 0.44;
    fingerRoot.add(phalanx);

    const talonSocket = new THREE.Mesh(
      createSocketCollarGeo(0.026 * scale, 0.04 * scale),
      fleshMat
    );
    talonSocket.rotation.z = -Math.PI * 0.56;
    talonSocket.position.set(0.19 * scale, -0.03 * scale, 0);
    fingerRoot.add(talonSocket);

    const hookedTalon = new THREE.Mesh(
      createCurvedClawGeo(0.32 * scale, 0.034 * scale, 0.78),
      clawMat
    );
    hookedTalon.rotation.z = -Math.PI * 0.44;
    hookedTalon.position.set(0.19 * scale, -0.03 * scale, 0);
    hookedTalon.castShadow = true;
    fingerRoot.add(hookedTalon);
  }

  // Inner opposable curved dewclaw spur
  const thumbSpur = new THREE.Mesh(
    createCurvedClawGeo(0.14 * scale, 0.022 * scale, 0.65),
    boneMat
  );
  thumbSpur.rotation.z = -Math.PI * 0.78;
  thumbSpur.position.set(0.08 * scale, -0.05 * scale, -side * 0.055 * scale);
  wrist.add(thumbSpur);

  const tipNode = new THREE.Object3D();
  tipNode.position.set(0.42 * scale, -0.1 * scale, 0);
  wrist.add(tipNode);

  return { shoulder, elbow, wrist, tipNode };
}

function buildLegacyClawAssembly(
  style: CharacterAppearance['clawStyle'],
  armMat: THREE.Material,
  fleshMat: THREE.Material,
  clawMat: THREE.Material,
  scale = 1
): RaptorialArmHandle {
  const shoulder = new THREE.Group();
  const upper = new THREE.Mesh(
    createTaperedLimbGeo(0.4 * scale, 0.105 * scale, 0.075 * scale, 0.05, 0),
    armMat
  );
  upper.rotation.z = Math.PI * 0.36;
  upper.castShadow = true;
  upper.receiveShadow = true;
  shoulder.add(upper);

  const elbow = new THREE.Group();
  elbow.position.set(0.33 * scale, -0.12 * scale, 0);
  shoulder.add(elbow);

  const elbowTendon = new THREE.Mesh(
    applyCavityAO(new THREE.DodecahedronGeometry(0.08 * scale, 1)),
    fleshMat
  );
  elbow.add(elbowTendon);

  const forearm = new THREE.Mesh(
    createTaperedLimbGeo(0.4 * scale, 0.092 * scale, 0.062 * scale, 0.04, 0),
    armMat
  );
  forearm.rotation.z = Math.PI * 0.48;
  forearm.castShadow = true;
  forearm.receiveShadow = true;
  elbow.add(forearm);

  const wrist = new THREE.Group();
  wrist.position.set(0.38 * scale, 0.02 * scale, 0);
  elbow.add(wrist);

  if (style === 'crusher') {
    const gauntlet = new THREE.Mesh(
      createSculptedSegmentGeo(0.18 * scale, 0.12 * scale, 0.14 * scale, 10, 8),
      armMat
    );
    gauntlet.castShadow = true;
    wrist.add(gauntlet);
    for (let i = -1; i <= 1; i++) {
      const talon = new THREE.Mesh(
        createCurvedClawGeo(0.28 * scale, 0.04 * scale, 0.55),
        clawMat
      );
      talon.rotation.z = -Math.PI * 0.44;
      talon.position.set(0.12 * scale, -0.01 * scale, i * 0.082 * scale);
      talon.castShadow = true;
      wrist.add(talon);
    }
  } else if (style === 'scythe') {
    const blade = new THREE.Mesh(
      createCurvedClawGeo(0.54 * scale, 0.052 * scale, 0.82),
      clawMat
    );
    blade.scale.set(0.8, 1, 1.35);
    blade.rotation.z = -Math.PI * 0.46;
    blade.position.set(0.05 * scale, 0, 0);
    blade.castShadow = true;
    wrist.add(blade);
  } else {
    for (let i = -1; i <= 1; i++) {
      const talon = new THREE.Mesh(
        createCurvedClawGeo(0.34 * scale, 0.03 * scale, 0.68),
        clawMat
      );
      talon.rotation.z = -Math.PI * 0.45;
      talon.rotation.y = i * 0.14;
      talon.position.set(0.05 * scale, 0, i * 0.065 * scale);
      talon.castShadow = true;
      wrist.add(talon);
    }
  }

  const tipNode = new THREE.Object3D();
  tipNode.position.set(0.34 * scale, -0.03 * scale, 0);
  wrist.add(tipNode);
  return { shoulder, elbow, wrist, tipNode };
}

/**
 * Builds the composite 3D Xenogorgon / Glacial Matriarch model facing +X with bottom-center at y=0.
 * Uses sculpted organic geometry, overlapping plates, socketed spikes/claws, recessed multi-petal maw,
 * procedural PBR textures (albedo, normal, roughness), and vertex cavity AO darkening.
 */
export function buildXenogorgon3DMesh(
  appearance: CharacterAppearance,
  evolution: EvolutionState,
  textures?: SharedTextures
): XenogorgonRig {
  const matStats = computeMatriarchStats(evolution, appearance);
  const form: EvolvedForm = resolveEvolvedForm(evolution);
  const scale = matStats.scaleMultiplier;
  const torsoLen = appearance.torsoLength;
  const posture = appearance.abdomenPosture;

  const faceCfg = appearance.face;
  const midCfg = appearance.midBody;
  const torsoCfg = appearance.torso;
  const abdCfg = appearance.abdomen;
  const tailCfg = appearance.tail;
  const limbCfg = appearance.limbs;

  const baseCarapace = new THREE.Color(
    form === 'stalker_arachnid' ? '#171321' : appearance.carapaceColor
  ).lerp(new THREE.Color('#22282d'), 0.22);
  const accentHex = form === 'pyre_maw' ? '#ea7c2a' : appearance.accentColor;
  const glowHex = form === 'pyre_maw' ? '#f5b942' : appearance.glowColor;

  // 1. Damp dark slate/charcoal chitin exoskeleton (MeshStandardMaterial + normalMap + roughnessMap ~0.25-0.65)
  const chitinMat = new THREE.MeshStandardMaterial({
    color: baseCarapace,
    map: textures?.chitin ?? null,
    normalMap: textures?.chitinNormal ?? null,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures?.chitinRough ?? null,
    roughness: form === 'stalker_arachnid' ? 0.92 : 1.0,
    metalness: 0.08,
    vertexColors: true,
  });

  // 2. Natural horn/bone dorsal spikes, bone mace, claws, and teeth
  const spikeColor = new THREE.Color(accentHex).lerp(new THREE.Color('#4a4035'), 0.48);
  const spikeMat = new THREE.MeshStandardMaterial({
    color: spikeColor,
    map: textures?.bone ?? null,
    normalMap: textures?.boneNormal ?? null,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: textures?.boneRough ?? null,
    roughness: 1.0,
    metalness: 0.04,
    vertexColors: true,
  });

  const boneMat = new THREE.MeshStandardMaterial({
    color: '#c8beab',
    map: textures?.bone ?? null,
    normalMap: textures?.boneNormal ?? null,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: textures?.boneRough ?? null,
    roughness: 1.0,
    metalness: 0.03,
    vertexColors: true,
  });

  // 3. Organic fibrous flesh, deep crimson inner maw, and ribcage membrane (avoiding neon red)
  const fleshColor = baseCarapace.clone().lerp(new THREE.Color('#5c272f'), 0.56);
  const fleshMat = new THREE.MeshStandardMaterial({
    color: fleshColor,
    map: textures?.flesh ?? null,
    normalMap: textures?.fleshNormal ?? null,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 1.0,
    metalness: 0.02,
    vertexColors: true,
  });

  const ribMembraneColor = new THREE.Color(torsoCfg.ribMembraneColor).lerp(
    new THREE.Color('#4d1c23'),
    0.48
  );
  const ribMembraneMat = new THREE.MeshStandardMaterial({
    color: ribMembraneColor,
    map: textures?.flesh ?? null,
    normalMap: textures?.fleshNormal ?? null,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 1.0,
    metalness: 0.02,
    vertexColors: true,
  });

  const throatMat = new THREE.MeshStandardMaterial({
    color: '#2b0f14',
    map: textures?.flesh ?? null,
    normalMap: textures?.fleshNormal ?? null,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 1.0,
    metalness: 0.01,
    side: THREE.DoubleSide,
    vertexColors: true,
  });

  const finColor = new THREE.Color(faceCfg.finColor).lerp(new THREE.Color('#1f2a30'), 0.34);
  const finMat = new THREE.MeshStandardMaterial({
    color: finColor,
    map: textures?.flesh ?? null,
    normalMap: textures?.fleshNormal ?? null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 1.0,
    metalness: 0.04,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    vertexColors: true,
  });

  const accentArmorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex).lerp(new THREE.Color('#273035'), 0.32),
    map: textures?.chitin ?? null,
    normalMap: textures?.chitinNormal ?? null,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures?.chitinRough ?? null,
    roughness: 1.0,
    metalness: 0.1,
    vertexColors: true,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 1.15,
    roughness: 0.38,
    metalness: 0.05,
  });

  const pupilMat = new THREE.MeshStandardMaterial({
    color: faceCfg.pupilColor,
    emissive: faceCfg.pupilColor,
    emissiveIntensity: 1.25,
    roughness: 0.25,
  });

  const sacBaseEmissive =
    form === 'pyre_maw'
      ? new THREE.Color('#9a3412')
      : new THREE.Color(abdCfg.eggColor).lerp(new THREE.Color(glowHex), 0.35).multiplyScalar(0.52);
  const sacHotEmissive =
    form === 'pyre_maw'
      ? new THREE.Color('#fb923c')
      : new THREE.Color(abdCfg.eggColor).lerp(new THREE.Color(glowHex), 0.45);
  const sacWarmTint = new THREE.Color('#fb923c');
  const sacBaseOpacity = abdCfg.broodContents === 'empty' ? 0.94 : 0.72;

  const sacMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(abdCfg.eggColor).lerp(new THREE.Color('#472028'), 0.58),
    emissive: sacBaseEmissive.clone(),
    emissiveIntensity: abdCfg.broodContents === 'empty' ? 0.1 : 0.22,
    map: textures?.flesh ?? null,
    normalMap: textures?.fleshNormal ?? null,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 1.0,
    metalness: 0.02,
    transparent: true,
    opacity: sacBaseOpacity,
    vertexColors: true,
  });

  const eggMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(abdCfg.eggColor).lerp(new THREE.Color('#344248'), 0.22),
    emissive: abdCfg.eggColor,
    emissiveIntensity: abdCfg.broodContents === 'hatching' ? 0.85 : 0.36,
    map: abdCfg.eggTexture === 'veined' ? (textures?.flesh ?? null) : null,
    normalMap: abdCfg.eggTexture === 'veined' ? (textures?.fleshNormal ?? null) : null,
    roughnessMap: abdCfg.eggTexture === 'veined' ? (textures?.fleshRough ?? null) : null,
    roughness: abdCfg.eggTexture === 'crystalline' ? 0.22 : abdCfg.eggTexture === 'smooth' ? 0.28 : 0.95,
    metalness: abdCfg.eggTexture === 'crystalline' ? 0.18 : 0.03,
    flatShading: abdCfg.eggTexture === 'crystalline',
    vertexColors: true,
  });

  const padBump =
    limbCfg.nonSlipPadTexture === 'hex'
      ? textures?.padHexBump
      : limbCfg.nonSlipPadTexture === 'suction'
        ? textures?.padSuctionBump
        : textures?.padRidgedBump;
  const padMat = new THREE.MeshStandardMaterial({
    color: limbCfg.nonSlipPadTexture === 'suction' ? '#2c3d42' : '#25292b',
    bumpMap: padBump ?? null,
    bumpScale: 0.042,
    roughness: 0.9,
    metalness: 0.02,
  });

  const root = new THREE.Group();
  const baseHipHeight = 0.92;
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = baseHipHeight;
  root.add(bodyGroup);

  const abdomenGroup = new THREE.Group();
  abdomenGroup.rotation.z = posture * 0.85;
  bodyGroup.add(abdomenGroup);

  // =========================================================================
  // 1. TORSO & ELONGATED ABDOMEN SPINE CHAIN
  // =========================================================================
  const abdLen = abdCfg.abdomenLength;
  const segCount = torsoLen > 1.3 || abdLen > 1.45 ? 4 : 3;
  const totalSpan = 1.15 * torsoLen + (abdLen - 1.0) * 0.65;
  const stepSpan = totalSpan / Math.max(1, segCount - 1);
  const abdWideMult = abdCfg.widenAbdomen ? 1.46 : 1.0;
  const abdomenBulk = (form === 'brood_matriarch' ? 1.24 : 1.0) * abdCfg.broodSacScale;

  const spinePivots: THREE.Group[] = [];
  const ribMeshes: THREE.Mesh[] = [];
  const ribMembraneMeshes: THREE.Mesh[] = [];
  const abdomenMembranes: THREE.Mesh[] = [];
  let parentSpine: THREE.Group = abdomenGroup;

  for (let i = 0; i < segCount; i++) {
    const t = i / Math.max(1, segCount - 1);
    const pivot = new THREE.Group();
    if (i === 0) {
      pivot.position.set(0.22, 0, 0);
    } else {
      pivot.position.set(-stepSpan, 0.02, 0);
    }
    parentSpine.add(pivot);
    spinePivots.push(pivot);
    parentSpine = pivot;

    const sx = (0.34 - t * 0.03) * (0.95 + torsoLen * 0.2);
    const sy = (0.28 - t * 0.015) * (i === segCount - 1 ? abdomenBulk : 1.0);
    const sz = (0.32 - t * 0.02) * (i === segCount - 1 ? abdomenBulk * abdWideMult : 1.0);

    // Inner organic membrane / Rib-Cage Membrage on thorax segments
    const useRibMembrane = i < segCount - 1 && torsoCfg.ribMembraneVisible;
    const membrane = new THREE.Mesh(
      createSculptedSegmentGeo(sx * 1.02, sy * 0.88, sz * 0.96, 16, 12, {
        frontTaper: 0.86,
        rearTaper: 0.82,
        dorsalRidge: 0.04,
        ventralPinch: 0.16,
        ribFreq: useRibMembrane ? 5 : 3,
        ribDepth: useRibMembrane ? 0.075 : 0.04,
      }),
      useRibMembrane ? ribMembraneMat : fleshMat
    );
    membrane.position.set(0, -sy * 0.12, 0);
    membrane.castShadow = true;
    membrane.receiveShadow = true;
    pivot.add(membrane);
    abdomenMembranes.push(membrane);
    if (useRibMembrane) ribMembraneMeshes.push(membrane);

    // Sculpted dorsal chitin carapace shell (split slightly at ribcage so exposed fleshy membrane shows cleanly)
    const carapace = new THREE.Mesh(
      createSculptedSegmentGeo(sx, sy, sz, 16, 12, {
        frontTaper: 0.84,
        rearTaper: 0.8,
        dorsalRidge: 0.16,
        ventralPinch: 0.08,
        ribFreq: 3,
        ribDepth: 0.045,
        thetaLength: useRibMembrane ? Math.PI * 0.5 : Math.PI * 0.65,
      }),
      chitinMat
    );
    carapace.position.set(0, 0.04, 0);
    carapace.castShadow = true;
    carapace.receiveShadow = true;
    pivot.add(carapace);

    // Sculpted ribcage arches wrapping the exposed fleshy rib membrane
    if (i < segCount - 1) {
      for (const ribSide of [-1, 1]) {
        const ribGeo = applyCavityAO(
          new THREE.TorusGeometry(sz * 0.88, 0.032, 7, 14, Math.PI * 0.82),
          (_x, y) => 0.58 + 0.42 * Math.max(0, y / Math.max(0.05, sz))
        );
        const rib = new THREE.Mesh(ribGeo, boneMat);
        rib.rotation.y = Math.PI * 0.5;
        rib.rotation.x = ribSide * 0.36 + Math.PI * 0.1;
        rib.position.set(0.05, -0.02, ribSide * 0.02);
        rib.castShadow = true;
        rib.receiveShadow = true;
        pivot.add(rib);
        ribMeshes.push(rib);
      }
    }

    // Overlapping arched chitin ridge plates
    if (appearance.features.chitinPlates || form === 'brood_matriarch') {
      const plate = new THREE.Mesh(
        createCarapaceScaleGeo(sx * 1.24, sz * 1.48, 0.075, 0.085),
        accentArmorMat
      );
      plate.position.set(-0.02, sy * 0.84, 0);
      plate.rotation.z = -0.14;
      plate.castShadow = true;
      plate.receiveShadow = true;
      pivot.add(plate);
    }
  }

  // Procedural Dorsal & Bilateral Left/Right Socketed Spikes along torso & extended abdomen
  if (appearance.features.dorsalSpines || form === 'brood_matriarch') {
    const count = torsoCfg.dorsalSpikeDensity;
    for (let sIdx = 0; sIdx < count; sIdx++) {
      const frac = sIdx / Math.max(1, count - 1);
      const segIdx = Math.min(spinePivots.length - 1, Math.floor(frac * spinePivots.length));
      const host = spinePivots[segIdx];
      const localOffset = ((frac * spinePivots.length) - segIdx - 0.5) * stepSpan * 0.72;
      const spineH =
        (form === 'brood_matriarch' ? 0.36 : 0.25) *
        torsoCfg.dorsalSpikeLength *
        (1 - frac * 0.25);

      const spikeRoot = new THREE.Group();
      spikeRoot.position.set(localOffset, 0.26, 0);
      spikeRoot.rotation.z = torsoCfg.dorsalSpikeCurve * 0.45;
      host.add(spikeRoot);

      const socket = new THREE.Mesh(createSocketCollarGeo(0.058, 0.05), chitinMat);
      socket.castShadow = true;
      spikeRoot.add(socket);

      const curvedSpine = new THREE.Mesh(
        createCurvedClawGeo(spineH, 0.05, 0.45 + torsoCfg.dorsalSpikeCurve * 0.65, 8, 6),
        spikeMat
      );
      curvedSpine.castShadow = true;
      curvedSpine.receiveShadow = true;
      spikeRoot.add(curvedSpine);

      // Bilateral Left (-Z) and Right (+Z) socketed lateral flank spikes
      const flankSegZ =
        (0.32 - frac * 0.02) *
        (segIdx === spinePivots.length - 1 ? abdomenBulk * abdWideMult : 1.0);
      for (const side of [-1, 1] as const) {
        const flankRoot = new THREE.Group();
        flankRoot.position.set(localOffset, 0.1, side * flankSegZ * 0.76);
        flankRoot.rotation.x = side * 0.78;
        flankRoot.rotation.z = 0.28 + torsoCfg.dorsalSpikeCurve * 0.35;
        host.add(flankRoot);

        const fSocket = new THREE.Mesh(createSocketCollarGeo(0.032, 0.03), chitinMat);
        flankRoot.add(fSocket);

        const flankSpike = new THREE.Mesh(
          createCurvedClawGeo(spineH * 0.58, 0.027, 0.42, 6, 5),
          spikeMat
        );
        flankSpike.castShadow = true;
        flankRoot.add(flankSpike);
      }
    }
  }

  const rearAbdomenPivot = spinePivots[spinePivots.length - 1];

  // =========================================================================
  // 2. ELONGATED ABDOMEN (PRIMARY BROOD SAC + TRANSFER CANAL + BIRTHING SAC 2)
  // =========================================================================
  const sacWidth = abdCfg.broodSacWidth * abdWideMult;
  const sacDepth = abdCfg.broodSacDepth;
  const sacSym = abdCfg.broodSacSymmetry;
  const sacProx = abdCfg.broodSacProximity;
  const dualSac = abdCfg.birthingSacEnabled;
  const sac2Scale = abdCfg.birthingSacScale;

  const broodSacGroup = new THREE.Group();
  broodSacGroup.position.set(
    dualSac ? 0.05 * abdLen + sacProx * 0.48 * abdLen : -0.22 * abdLen + sacProx * 0.62 * abdLen,
    -0.025 - (sacDepth - 1.0) * 0.04,
    sacSym * 0.12 * sacWidth
  );
  rearAbdomenPivot.add(broodSacGroup);

  const sacMult = abdCfg.broodContents === 'empty' ? 0.68 : abdCfg.broodContents === 'hatching' ? 1.16 : 1.0;
  const sac1LenMult = dualSac ? 1.18 : 1.58;
  const broodSacMesh = new THREE.Mesh(
    createSculptedSegmentGeo(
      0.32 * abdomenBulk * sac1LenMult * abdLen,
      0.32 * abdomenBulk * 0.76 * sacMult * sacDepth,
      0.32 * abdomenBulk * 0.88 * sacMult * sacWidth,
      18,
      12,
      { frontTaper: 0.88, rearTaper: 0.72, dorsalRidge: 0.03, ventralPinch: 0.1, ribFreq: 4, ribDepth: 0.04 }
    ),
    sacMat
  );
  broodSacMesh.position.set(dualSac ? -0.02 * abdLen : -0.1 * abdLen, -0.04 * sacDepth, 0);
  broodSacMesh.castShadow = true;
  broodSacMesh.receiveShadow = true;
  broodSacGroup.add(broodSacMesh);
  abdomenMembranes.push(broodSacMesh);

  // Faint bioluminescent PointLight nested inside the brood sac
  const sacLightBaseColor = new THREE.Color(abdCfg.eggColor).lerp(new THREE.Color(glowHex), 0.5);
  const sacLight = new THREE.PointLight(
    sacLightBaseColor.clone(),
    abdCfg.broodContents === 'empty' ? 0.1 : 0.24,
    2.4 * scale,
    2.0
  );
  sacLight.position.set(-0.12 * abdLen, -0.14 * sacDepth, 0);
  broodSacGroup.add(sacLight);

  // Bilateral Left (-Z) and Right (+Z) Brood Sac Lobes scaled simultaneously by width/depth and balanced by symmetry
  for (const side of [-1, 1] as const) {
    const sideBias = side < 0 ? 1 - sacSym * 0.65 : 1 + sacSym * 0.65;
    const lobe = new THREE.Mesh(
      createSculptedSegmentGeo(
        0.22 * abdomenBulk * 1.36 * abdLen * (0.92 + 0.08 * sideBias),
        0.22 * abdomenBulk * 0.7 * sacMult * sacDepth * sideBias,
        0.22 * abdomenBulk * 0.76 * sacMult * sacWidth * sideBias,
        14,
        10,
        { frontTaper: 0.85, rearTaper: 0.74, dorsalRidge: 0.02, ribFreq: 3, ribDepth: 0.035 }
      ),
      sacMat
    );
    lobe.position.set(
      -0.09 * abdLen,
      -0.055 * sacDepth,
      side * 0.15 * abdomenBulk * sacWidth
    );
    lobe.castShadow = true;
    lobe.receiveShadow = true;
    broodSacGroup.add(lobe);
    abdomenMembranes.push(lobe);
  }

  // Dorsal armored carapace hood tapering smoothly across the extended abdomen
  const abdCap = new THREE.Mesh(
    createSculptedSegmentGeo(
      0.31 * abdomenBulk * 1.52 * abdLen,
      0.31 * abdomenBulk * 0.68,
      0.31 * abdomenBulk * 0.86 * (0.7 + 0.3 * sacWidth),
      16,
      10,
      {
        frontTaper: 0.86,
        rearTaper: 0.68,
        dorsalRidge: 0.18,
        ribFreq: 4,
        ribDepth: 0.05,
        thetaLength: Math.PI * 0.5,
      }
    ),
    chitinMat
  );
  abdCap.position.set(-0.08 * abdLen, 0.08, 0);
  abdCap.castShadow = true;
  abdCap.receiveShadow = true;
  broodSacGroup.add(abdCap);

  // Bilateral Left (-Z) and Right (+Z) overlapping lateral scale plates along the extended abdomen
  for (let af = 0; af < 4; af++) {
    const ax = (0.14 - af * 0.17) * abdLen;
    const radScale = 1 - af * 0.15;
    for (const side of [-1, 1] as const) {
      const latScale = new THREE.Mesh(
        createCarapaceScaleGeo(0.22 * abdCfg.rearScaleLength, 0.095 * radScale, 0.034, 0.042),
        accentArmorMat
      );
      latScale.rotation.x = side * 0.82;
      latScale.rotation.y = side * -0.4;
      latScale.rotation.z = 0.22;
      latScale.position.set(
        ax,
        0.04,
        side * 0.21 * abdomenBulk * radScale * (0.65 + 0.35 * sacWidth)
      );
      latScale.castShadow = true;
      latScale.receiveShadow = true;
      broodSacGroup.add(latScale);
    }
  }

  const broodEggMeshes: THREE.Mesh[] = [];
  if (abdCfg.broodContents !== 'empty') {
    const baseEggGeo =
      abdCfg.eggTexture === 'crystalline'
        ? new THREE.OctahedronGeometry(0.082 * abdomenBulk, 0)
        : new THREE.SphereGeometry(0.08 * abdomenBulk, 10, 8);
    const eggGeo = applyCavityAO(
      baseEggGeo,
      (_x, y) => 0.7 + 0.3 * Math.max(-0.5, y / Math.max(0.03, 0.08 * abdomenBulk))
    );
    // Symmetric Left (-Z), Center, and Right (+Z) eggs scaling simultaneously with sac width, depth, and symmetry
    const eggOffsets: Array<[number, number, number]> = [
      [0.12 * abdLen, -0.05 * sacDepth, -0.145 * abdomenBulk * sacWidth],
      [0.12 * abdLen, -0.05 * sacDepth, 0.145 * abdomenBulk * sacWidth],
      [-0.04 * abdLen, -0.07 * sacDepth, -0.155 * abdomenBulk * sacWidth],
      [-0.04 * abdLen, -0.07 * sacDepth, 0.155 * abdomenBulk * sacWidth],
      [-0.2 * abdLen, -0.06 * sacDepth, -0.135 * abdomenBulk * sacWidth],
      [-0.2 * abdLen, -0.06 * sacDepth, 0.135 * abdomenBulk * sacWidth],
      [-0.08 * abdLen, -0.12 * sacDepth, 0],
      [-0.24 * abdLen, -0.1 * sacDepth, 0],
    ];
    for (let e = 0; e < eggOffsets.length; e++) {
      const [ex, ey, ez] = eggOffsets[e];
      const egg = new THREE.Mesh(eggGeo, eggMat);
      const sideBias = ez < 0 ? 1 - sacSym * 0.45 : ez > 0 ? 1 + sacSym * 0.45 : 1;
      egg.scale.set(1.25 * sideBias, 0.9 * sideBias, 0.9 * sideBias);
      egg.position.set(ex, ey, ez);
      egg.castShadow = true;
      broodSacGroup.add(egg);
      broodEggMeshes.push(egg);
    }
  }

  // Secondary Birthing / Hatching Transfer Sac (Sac 2) + Peristaltic Canal
  const sac2X = broodSacGroup.position.x - (0.58 + abdCfg.birthingSacOffset * 0.32) * abdLen;
  const sac2Y = -0.08 - (sacDepth - 1.0) * 0.04;
  const sac2Z = sacSym * 0.08 * sacWidth;
  const sac2Rx = 0.22 * abdomenBulk * sac2Scale * abdLen;
  const sac2Ry = 0.21 * abdomenBulk * sac2Scale * sacDepth;
  const sac2Rz = 0.24 * abdomenBulk * sac2Scale * sacWidth;

  let birthingSacGroup: THREE.Group | undefined;
  let birthingSacMat: THREE.MeshStandardMaterial | undefined;
  let birthingSacMesh: THREE.Mesh | undefined;
  let birthingSacLight: THREE.PointLight | undefined;
  let transferBolusMesh: THREE.Mesh | undefined;
  let bolusMat: THREE.MeshStandardMaterial | undefined;
  const canalRings: THREE.Mesh[] = [];
  const birthingEmbryos: THREE.Group[] = [];
  const droneTintColor = new THREE.Color('#cffafe');
  let canalStartX = -0.22 * abdLen;
  let canalEndX = -0.52 * abdLen;

  if (dualSac) {
    canalStartX = broodSacGroup.position.x - 0.28 * abdLen;
    canalEndX = sac2X + sac2Rx * 0.72;
    const canalMidX = (canalStartX + canalEndX) * 0.5;
    const canalMidY = (broodSacGroup.position.y - 0.05 * sacDepth + sac2Y - 0.02 * sacDepth) * 0.5;
    const canalMidZ = (broodSacGroup.position.z + sac2Z) * 0.5;
    const canalHalfLen = Math.max(0.14, Math.abs(canalStartX - canalEndX) * 0.62);

    const transferCanalGroup = new THREE.Group();
    transferCanalGroup.name = 'sacTransferCanal';
    transferCanalGroup.position.set(canalMidX, canalMidY, canalMidZ);
    rearAbdomenPivot.add(transferCanalGroup);

    const canalTube = new THREE.Mesh(
      createSculptedSegmentGeo(
        canalHalfLen,
        0.095 * abdomenBulk,
        0.105 * abdomenBulk * (0.75 + 0.25 * sacWidth),
        14,
        10,
        { frontTaper: 0.96, rearTaper: 0.96, dorsalRidge: 0.02, ventralPinch: 0.04, ribFreq: 5, ribDepth: 0.06 }
      ),
      sacMat
    );
    canalTube.castShadow = true;
    transferCanalGroup.add(canalTube);

    for (let r = 0; r < 3; r++) {
      const rf = (r / 2) - 0.5;
      const ring = new THREE.Mesh(
        applyCavityAO(
          new THREE.TorusGeometry(0.095 * abdomenBulk, 0.022 * abdomenBulk, 7, 14),
          (_x, y) => 0.58 + 0.42 * Math.max(0, 1 - Math.abs(y) * 2.5)
        ),
        fleshMat
      );
      ring.rotation.y = Math.PI * 0.5;
      ring.position.set(-rf * canalHalfLen * 1.15, 0, 0);
      transferCanalGroup.add(ring);
      canalRings.push(ring);
    }

    bolusMat = eggMat.clone();
    const bolusGeo = applyCavityAO(
      new THREE.SphereGeometry(0.072 * abdomenBulk * (0.85 + sac2Scale * 0.15), 10, 8),
      (_x, y) => 0.72 + 0.28 * Math.max(-0.4, y / Math.max(0.03, 0.072 * abdomenBulk))
    );
    transferBolusMesh = new THREE.Mesh(bolusGeo, bolusMat);
    transferBolusMesh.scale.set(1.25, 0.92, 0.92);
    transferBolusMesh.position.set(canalStartX, canalMidY, canalMidZ);
    rearAbdomenPivot.add(transferBolusMesh);

    // Secondary Birthing Sac (Sac 2)
    birthingSacGroup = new THREE.Group();
    birthingSacGroup.name = 'secondaryBirthingSac';
    birthingSacGroup.position.set(sac2X, sac2Y, sac2Z);
    rearAbdomenPivot.add(birthingSacGroup);

    birthingSacMat = sacMat.clone();
    birthingSacMat.opacity = Math.max(0.58, sacBaseOpacity - 0.06);
    birthingSacMesh = new THREE.Mesh(
      createSculptedSegmentGeo(sac2Rx, sac2Ry, sac2Rz, 18, 12, {
        frontTaper: 0.84,
        rearTaper: 0.74,
        dorsalRidge: 0.04,
        ventralPinch: 0.08,
        ribFreq: 4,
        ribDepth: 0.045,
      }),
      birthingSacMat
    );
    birthingSacMesh.castShadow = true;
    birthingSacMesh.receiveShadow = true;
    birthingSacGroup.add(birthingSacMesh);
    abdomenMembranes.push(birthingSacMesh);

    // Dorsal protective chitin cradle hood & bone ribs over Sac 2
    const sac2Hood = new THREE.Mesh(
      createSculptedSegmentGeo(sac2Rx * 0.96, sac2Ry * 0.78, sac2Rz * 0.98, 14, 10, {
        frontTaper: 0.85,
        rearTaper: 0.68,
        dorsalRidge: 0.16,
        ribFreq: 3,
        ribDepth: 0.04,
        thetaLength: Math.PI * 0.46,
      }),
      chitinMat
    );
    sac2Hood.position.set(0, sac2Ry * 0.36, 0);
    sac2Hood.castShadow = true;
    sac2Hood.receiveShadow = true;
    birthingSacGroup.add(sac2Hood);

    for (const ribSide of [-1, 1] as const) {
      const cradleRib = new THREE.Mesh(
        applyCavityAO(
          new THREE.TorusGeometry(sac2Rz * 0.94, 0.024 * sac2Scale, 6, 12, Math.PI * 0.72),
          (_x, y) => 0.6 + 0.4 * Math.max(0, y / Math.max(0.05, sac2Rz))
        ),
        boneMat
      );
      cradleRib.rotation.y = Math.PI * 0.5;
      cradleRib.rotation.x = ribSide * 0.32 + Math.PI * 0.14;
      cradleRib.position.set(0.02, 0.02, ribSide * 0.02);
      cradleRib.castShadow = true;
      birthingSacGroup.add(cradleRib);
    }

    // Animated hatching brood/drone embryos suspended inside Birthing Sac 2
    const embryoOffsets: Array<[number, number, number, number]> = [
      [sac2Rx * 0.24, -sac2Ry * 0.14, -sac2Rz * 0.28, 0.9],
      [sac2Rx * 0.05, -sac2Ry * 0.18, sac2Rz * 0.28, 1.0],
      [-sac2Rx * 0.22, -sac2Ry * 0.12, 0, 1.12],
    ];
    const embCoreGeo = applyCavityAO(
      new THREE.SphereGeometry(0.056 * abdomenBulk * sac2Scale, 9, 7),
      (_x, y) => 0.68 + 0.32 * Math.max(-0.5, y / Math.max(0.03, 0.056 * abdomenBulk * sac2Scale))
    );
    for (let e = 0; e < embryoOffsets.length; e++) {
      const [ex, ey, ez, eScale] = embryoOffsets[e];
      const embGroup = new THREE.Group();
      embGroup.position.set(ex, ey, ez);
      embGroup.scale.setScalar(eScale);

      const embCore = new THREE.Mesh(embCoreGeo, bolusMat);
      embCore.scale.set(1.28, 0.85, 0.9);
      embGroup.add(embCore);

      for (const side of [-1, 1] as const) {
        const bud = new THREE.Mesh(
          createCurvedClawGeo(0.068 * abdomenBulk * sac2Scale, 0.015 * sac2Scale, 0.42, 4, 4),
          boneMat
        );
        bud.rotation.z = -0.35;
        bud.rotation.x = side * 0.65;
        bud.position.set(-0.01, 0.01, side * 0.038 * sac2Scale);
        embGroup.add(bud);
      }

      birthingSacGroup.add(embGroup);
      birthingEmbryos.push(embGroup);
    }

    birthingSacLight = new THREE.PointLight(
      sacLightBaseColor.clone(),
      abdCfg.broodContents === 'empty' ? 0.12 : 0.28,
      2.35 * scale,
      2.0
    );
    birthingSacLight.position.set(-0.04 * sac2Scale, -0.08 * sac2Scale * sacDepth, 0);
    birthingSacGroup.add(birthingSacLight);
  }

  // Rear Scales at base of tail on Left, Center, and Right (behind Sac 2 when enabled)
  const rearScaleAnchorX = dualSac ? Math.min(-0.36 * abdLen, sac2X - sac2Rx * 0.82) : -0.36 * abdLen;
  const rearScalesGroup = new THREE.Group();
  rearScalesGroup.position.set(rearScaleAnchorX, dualSac ? 0.09 : 0.06, 0);
  rearAbdomenPivot.add(rearScalesGroup);
  const scalePlateCount = 6;
  for (let rs = 0; rs < scalePlateCount; rs++) {
    const a = ((rs / (scalePlateCount - 1)) - 0.5) * Math.PI * 1.12;
    const len = 0.26 * abdCfg.rearScaleLength;
    const scalePlate = new THREE.Mesh(
      createCarapaceScaleGeo(len, 0.13, 0.038, 0.05),
      accentArmorMat
    );
    scalePlate.rotation.z = 0.24;
    scalePlate.rotation.x = a;
    scalePlate.position.set(-0.08, Math.cos(a) * 0.12, Math.sin(a) * 0.19 * abdomenBulk * abdWideMult);
    scalePlate.castShadow = true;
    scalePlate.receiveShadow = true;
    rearScalesGroup.add(scalePlate);

    if (abdCfg.rearScaleSerration > 0.15) {
      const toothCount = abdCfg.rearScaleSerration > 0.6 ? 2 : 1;
      for (let st = 0; st < toothCount; st++) {
        const barb = new THREE.Mesh(
          createCurvedClawGeo(0.095 * abdCfg.rearScaleSerration, 0.022, 0.45, 5, 4),
          boneMat
        );
        barb.rotation.z = Math.PI * 0.35;
        barb.position.set(
          -0.06 - st * 0.07,
          Math.cos(a) * 0.17,
          Math.sin(a) * 0.21 * abdomenBulk * abdWideMult
        );
        rearScalesGroup.add(barb);
      }
    }
  }

  // Posterior underside Egg / Birth Spawn Socket + Ovipositor Gland (cradled at rear of Sac 2 when dualSac)
  const eggSocket = new THREE.Group();
  eggSocket.name = 'rearAbdomenEggSocket';
  if (birthingSacGroup) {
    eggSocket.position.set(-sac2Rx * 0.88, -sac2Ry * 0.48, 0);
    birthingSacGroup.add(eggSocket);
  } else {
    eggSocket.position.set(-0.34 * abdLen, -0.2 * abdomenBulk, 0);
    rearAbdomenPivot.add(eggSocket);
  }

  const ovipositorRim = new THREE.Mesh(
    applyCavityAO(
      new THREE.TorusGeometry(0.11 * abdomenBulk * (dualSac ? 0.85 + 0.15 * sac2Scale : 1.0), 0.035, 8, 14),
      (_x, y) => 0.52 + 0.45 * Math.max(0, 1 - Math.abs(y) * 3)
    ),
    fleshMat
  );
  ovipositorRim.rotation.x = Math.PI * 0.36;
  ovipositorRim.rotation.y = Math.PI * 0.5;
  eggSocket.add(ovipositorRim);

  // Translucent birthing membrane ring & articulated newborn brood/drone that crowns and emerges during Giving Birth animation
  const birthVeilRing = new THREE.Mesh(
    applyCavityAO(
      new THREE.TorusGeometry(0.125 * abdomenBulk, 0.022, 6, 14),
      (_x, y) => 0.65 + 0.35 * Math.max(0, 1 - Math.abs(y) * 2.5)
    ),
    birthingSacMat ?? sacMat
  );
  birthVeilRing.rotation.x = Math.PI * 0.36;
  birthVeilRing.rotation.y = Math.PI * 0.5;
  birthVeilRing.visible = false;
  eggSocket.add(birthVeilRing);

  const emergingNewbornGroup = new THREE.Group();
  emergingNewbornGroup.name = 'emergingNewborn';
  emergingNewbornGroup.visible = false;
  eggSocket.add(emergingNewbornGroup);

  // Translucent veined Live Newborn Egg capsule cradling the curled newborn inside during crowning & drop
  const emergingEggMat = new THREE.MeshStandardMaterial({
    color: abdCfg.eggColor,
    emissive: abdCfg.eggColor,
    emissiveIntensity: 0.65,
    roughness: 0.34,
    metalness: 0.04,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    vertexColors: true,
  });
  const emergingEggShell = new THREE.Mesh(
    applyCavityAO(
      new THREE.SphereGeometry(0.115 * abdomenBulk, 12, 10),
      (_x, y) => 0.7 + 0.3 * Math.max(-0.5, y / Math.max(0.04, 0.115 * abdomenBulk))
    ),
    emergingEggMat
  );
  emergingEggShell.scale.set(1.32, 0.92, 0.92);
  emergingEggShell.position.set(-0.02 * abdomenBulk, 0, 0);
  emergingEggShell.renderOrder = 4;
  emergingNewbornGroup.add(emergingEggShell);

  const newbornMat = bolusMat ?? eggMat;
  const nbBody = new THREE.Mesh(
    createSculptedSegmentGeo(0.088 * abdomenBulk, 0.052 * abdomenBulk, 0.056 * abdomenBulk, 12, 8, {
      frontTaper: 0.85,
      rearTaper: 0.72,
      dorsalRidge: 0.08,
      ribFreq: 3,
      ribDepth: 0.04,
    }),
    newbornMat
  );
  nbBody.castShadow = true;
  emergingNewbornGroup.add(nbBody);

  const nbHead = new THREE.Mesh(
    createSculptedSegmentGeo(0.052 * abdomenBulk, 0.046 * abdomenBulk, 0.048 * abdomenBulk, 10, 8, {
      frontTaper: 0.82,
      rearTaper: 0.88,
      dorsalRidge: 0.06,
      ribFreq: 2,
      ribDepth: 0.03,
    }),
    chitinMat
  );
  nbHead.position.set(-0.082 * abdomenBulk, 0.012 * abdomenBulk, 0);
  nbHead.castShadow = true;
  emergingNewbornGroup.add(nbHead);

  for (const side of [-1, 1] as const) {
    const nbEye = new THREE.Mesh(
      applyCavityAO(
        new THREE.SphereGeometry(0.013 * abdomenBulk, 6, 5),
        () => 1.0
      ),
      pupilMat
    );
    nbEye.position.set(-0.114 * abdomenBulk, 0.022 * abdomenBulk, side * 0.026 * abdomenBulk);
    emergingNewbornGroup.add(nbEye);
  }

  const newbornWingPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];
  for (const side of [-1, 1] as const) {
    const wPivot = new THREE.Group();
    wPivot.position.set(0.01 * abdomenBulk, 0.042 * abdomenBulk, side * 0.036 * abdomenBulk);
    const wing = new THREE.Mesh(
      createCarapaceScaleGeo(0.15 * abdomenBulk, 0.068 * abdomenBulk, 0.012, 0.014),
      finMat
    );
    wing.rotation.y = side * -0.45;
    wing.position.set(0.045 * abdomenBulk, 0.015 * abdomenBulk, side * 0.045 * abdomenBulk);
    wPivot.add(wing);
    emergingNewbornGroup.add(wPivot);
    newbornWingPivots.push({ pivot: wPivot, side });
  }

  const newbornLegPivots: Array<{ pivot: THREE.Group; side: -1 | 1; idx: number }> = [];
  for (let lIdx = 0; lIdx < 2; lIdx++) {
    for (const side of [-1, 1] as const) {
      const lPivot = new THREE.Group();
      lPivot.position.set((-0.03 + lIdx * 0.06) * abdomenBulk, -0.02 * abdomenBulk, side * 0.042 * abdomenBulk);
      const legMesh = new THREE.Mesh(
        createCurvedClawGeo(0.092 * abdomenBulk, 0.013 * abdomenBulk, 0.45, 5, 4),
        boneMat
      );
      legMesh.rotation.z = -Math.PI * 0.72;
      legMesh.rotation.x = side * 0.55;
      lPivot.add(legMesh);
      emergingNewbornGroup.add(lPivot);
      newbornLegPivots.push({ pivot: lPivot, side, idx: lIdx });
    }
  }

  // Glowing Thermal Sac along ventral abdomen
  if (appearance.features.thermalSac) {
    const midSpine = spinePivots[Math.min(1, spinePivots.length - 1)];
    const sac = new THREE.Mesh(
      new THREE.SphereGeometry(0.2 * abdomenBulk, 12, 10),
      glowMat
    );
    sac.scale.set(1.15 * torsoLen, 0.52, 0.72);
    sac.position.set(0, -0.17, 0);
    midSpine.add(sac);
    abdomenMembranes.push(sac);
  }

  // Wing / Glider Fins on anterior thorax
  if (appearance.features.wingFins) {
    const thoraxPivot = spinePivots[0];
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(
        createCarapaceScaleGeo(0.88, 0.32, 0.05, 0.09),
        accentArmorMat
      );
      fin.rotation.x = side * 0.85;
      fin.rotation.y = side * -0.45;
      fin.rotation.z = 0.25;
      fin.position.set(-0.24, 0.18, side * 0.4);
      fin.castShadow = true;
      thoraxPivot.add(fin);
    }
  }

  // Sculpted Shoulder Pauldrons
  if (appearance.features.shoulderPlates || form === 'brood_matriarch') {
    const thoraxPivot = spinePivots[0];
    for (const side of [-1, 1]) {
      const pauldronGeo = applyCavityAO(
        new THREE.DodecahedronGeometry(0.19, 1),
        (_x, y) => 0.58 + 0.42 * Math.max(0, y / 0.19)
      );
      const pauldron = new THREE.Mesh(pauldronGeo, accentArmorMat);
      pauldron.scale.set(1.2, 0.72, 1.0);
      pauldron.position.set(0.08, 0.16, side * 0.34);
      pauldron.castShadow = true;
      pauldron.receiveShadow = true;
      thoraxPivot.add(pauldron);
    }
  }

  // =========================================================================
  // 3. ADDED MID-BODY (NEW SEGMENT) + SHORT ARMS (BETWEEN NECK & MAIN TORSO)
  // =========================================================================
  const midBodyPivot = new THREE.Group();
  const midLen = midCfg.enabled ? 0.38 * midCfg.segmentLength : 0.05;
  midBodyPivot.position.set(0.42, 0.04, 0);
  bodyGroup.add(midBodyPivot);

  const shortArmPairs: Array<{ shoulder: THREE.Group; forearm: THREE.Group; side: -1 | 1 }> = [];

  if (midCfg.enabled) {
    const midShell = new THREE.Mesh(
      createSculptedSegmentGeo(0.24 * 1.18 * midCfg.segmentLength, 0.24 * 0.86, 0.24 * 0.96, 14, 10, {
        frontTaper: 0.84,
        rearTaper: 0.84,
        dorsalRidge: 0.14,
        ribFreq: 2,
        ribDepth: 0.04,
      }),
      chitinMat
    );
    midShell.position.set(midLen * 0.42, 0.02, 0);
    midShell.castShadow = true;
    midShell.receiveShadow = true;
    midBodyPivot.add(midShell);

    const midFlesh = new THREE.Mesh(
      createSculptedSegmentGeo(0.21 * 1.1 * midCfg.segmentLength, 0.21 * 0.74, 0.21 * 0.88, 12, 8, {
        frontTaper: 0.86,
        rearTaper: 0.86,
        dorsalRidge: 0.03,
        ribFreq: 3,
        ribDepth: 0.04,
      }),
      fleshMat
    );
    midFlesh.position.set(midLen * 0.42, -0.05, 0);
    midFlesh.castShadow = true;
    midBodyPivot.add(midFlesh);

    const midPlate = new THREE.Mesh(
      createCarapaceScaleGeo(0.26 * midCfg.segmentLength, 0.35, 0.058, 0.06),
      accentArmorMat
    );
    midPlate.position.set(midLen * 0.42, 0.2, 0);
    midPlate.castShadow = true;
    midPlate.receiveShadow = true;
    midBodyPivot.add(midPlate);

    // Independent "Short Arms" attached to Added Mid-Body segment
    if (midCfg.shortArmsEnabled) {
      for (const side of [-1, 1] as const) {
        const sArm = new THREE.Group();
        sArm.position.set(midLen * 0.48, -0.09, side * 0.22);
        midBodyPivot.add(sArm);

        const sSocket = new THREE.Mesh(createSocketCollarGeo(0.045, 0.04), fleshMat);
        sSocket.rotation.x = side * Math.PI * 0.4;
        sArm.add(sSocket);

        const upperLen = 0.2 * midCfg.shortArmLength;
        const upper = new THREE.Mesh(
          createTaperedLimbGeo(upperLen, 0.04, 0.028, 0.04, side * 0.03, 7, 7),
          chitinMat
        );
        upper.rotation.z = Math.PI * 0.23;
        upper.rotation.x = -side * 0.14;
        upper.castShadow = true;
        sArm.add(upper);

        const forearm = new THREE.Group();
        forearm.position.set(upperLen * 0.66, -upperLen * 0.75, side * 0.06);
        sArm.add(forearm);

        const elbowBall = new THREE.Mesh(
          applyCavityAO(new THREE.SphereGeometry(0.032, 7, 6), (_x, y) => 0.6 + 0.4 * Math.max(0, y / 0.032)),
          fleshMat
        );
        forearm.add(elbowBall);

        const lowerLen = 0.18 * midCfg.shortArmLength;
        const lower = new THREE.Mesh(
          createTaperedLimbGeo(lowerLen, 0.032, 0.022, 0.03, 0, 7, 7),
          fleshMat
        );
        lower.rotation.z = Math.PI * 0.44;
        lower.castShadow = true;
        forearm.add(lower);

        const hand = new THREE.Mesh(
          applyCavityAO(
            new THREE.DodecahedronGeometry(0.044 * midCfg.shortArmHandScale, 0),
            (_x, y) => 0.62 + 0.38 * Math.max(0, y / 0.045)
          ),
          chitinMat
        );
        hand.position.set(lowerLen * 0.96, -lowerLen * 0.18, 0);
        forearm.add(hand);

        const clawLen = 0.135 * midCfg.shortArmHandScale * midCfg.shortArmClawSharpness;
        const clawRad = Math.max(0.008, 0.018 / Math.sqrt(midCfg.shortArmClawSharpness));
        for (const f of [-1, 1]) {
          const tinyClaw = new THREE.Mesh(
            createCurvedClawGeo(clawLen, clawRad, 0.62, 6, 5),
            boneMat
          );
          tinyClaw.rotation.z = -Math.PI * 0.6;
          tinyClaw.rotation.y = f * 0.22;
          tinyClaw.position.set(
            lowerLen * 0.96,
            -lowerLen * 0.18,
            f * 0.024 * midCfg.shortArmHandScale
          );
          tinyClaw.castShadow = true;
          forearm.add(tinyClaw);
        }

        shortArmPairs.push({ shoulder: sArm, forearm, side });
      }
    }
  }

  // =========================================================================
  // 4. NECK (STANDARD / LONGER) + DEPLOYABLE FIN FRILLS + HEAD + CROWN + MAW
  // =========================================================================
  const neckLenMult = faceCfg.longNeck ? 1.82 : 1.0;
  const neckPivot = new THREE.Group();
  neckPivot.position.set(midCfg.enabled ? midLen * 0.85 : 0.12, 0.07, 0);
  midBodyPivot.add(neckPivot);

  const neckFlesh = new THREE.Mesh(
    createSculptedSegmentGeo(0.22 * neckLenMult, 0.145, 0.155, 16, 10, {
      frontTaper: 0.78,
      rearTaper: 0.95,
      dorsalRidge: 0.06,
      ventralPinch: 0.12,
      ribFreq: faceCfg.longNeck ? 6 : 4,
      ribDepth: 0.04,
    }),
    fleshMat
  );
  neckFlesh.position.set(0.14 * neckLenMult, faceCfg.longNeck ? 0.025 : 0, 0);
  neckFlesh.rotation.z = faceCfg.longNeck ? 0.14 : 0;
  neckFlesh.castShadow = true;
  neckFlesh.receiveShadow = true;
  neckPivot.add(neckFlesh);

  // Overlapping segmented chitin neck armor rings under the fin
  const neckRingCount = faceCfg.longNeck ? 5 : 3;
  for (let nr = 0; nr < neckRingCount; nr++) {
    const tRing = nr / Math.max(1, neckRingCount - 1);
    const ringX = (0.05 + tRing * 0.18) * neckLenMult;
    const ringY = (faceCfg.longNeck ? tRing * 0.045 : 0) + 0.01;
    const neckRing = new THREE.Mesh(
      applyCavityAO(
        new THREE.TorusGeometry(0.145 - tRing * 0.024, 0.025, 6, 12, Math.PI * 1.25),
        (_x, y) => 0.56 + 0.44 * Math.max(0, y / 0.14)
      ),
      chitinMat
    );
    neckRing.rotation.y = Math.PI * 0.5;
    neckRing.rotation.x = -Math.PI * 0.12;
    neckRing.position.set(ringX, ringY, 0);
    neckRing.castShadow = true;
    neckPivot.add(neckRing);

    const neckPlate = new THREE.Mesh(
      createCarapaceScaleGeo(0.11, 0.24 - tRing * 0.04, 0.032, 0.05),
      accentArmorMat
    );
    neckPlate.position.set(ringX + 0.01, ringY + 0.11 - tRing * 0.015, 0);
    neckPlate.rotation.z = -0.18;
    neckPlate.castShadow = true;
    neckPivot.add(neckPlate);
  }

  // Neck Fin Frills (color, scale, and deployment angle morphs)
  const finPivots: Array<{ pivot: THREE.Group; side: number }> = [];
  for (const side of [-1, 1]) {
    const finPivot = new THREE.Group();
    finPivot.position.set(0.14 * neckLenMult, 0.04 + (faceCfg.longNeck ? 0.025 : 0), side * 0.13);
    neckPivot.add(finPivot);

    const fScale = faceCfg.finScale;
    const finMesh = new THREE.Mesh(
      createCarapaceScaleGeo(0.52 * fScale, 0.24 * fScale, 0.024, 0.075),
      finMat
    );
    finMesh.rotation.z = Math.PI * 0.34;
    finMesh.rotation.y = side * -0.42;
    finMesh.position.set(-0.08, 0.16 * fScale, side * 0.16 * fScale);
    finPivot.add(finMesh);

    // Fin curved cartilage support rays
    for (let r = -1; r <= 1; r++) {
      const ray = new THREE.Mesh(
        createCurvedClawGeo(0.46 * fScale, 0.014, 0.36, 6, 4),
        spikeMat
      );
      ray.rotation.z = Math.PI * 0.36 + r * 0.18;
      ray.position.set(-0.04 - r * 0.02, 0.02, side * 0.05 * fScale);
      finPivot.add(ray);
    }

    finPivots.push({ pivot: finPivot, side });
  }

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0.26 * neckLenMult, 0.05 + (faceCfg.longNeck ? 0.055 : 0), 0);
  neckPivot.add(headGroup);

  const cranium = new THREE.Mesh(
    createSculptedSegmentGeo(0.29, 0.21, 0.24, 16, 12, {
      frontTaper: 0.82,
      rearTaper: 0.88,
      dorsalRidge: 0.14,
      ventralPinch: 0.12,
      ribFreq: 2,
      ribDepth: 0.03,
    }),
    chitinMat
  );
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  headGroup.add(cranium);

  // DEMOGORGON-TYPE 5-PETAL RADIALLY SYMMETRICAL MAW + RECESSED GULLET CAVITY
  const mawGroup = new THREE.Group();
  mawGroup.position.set(0.22, -0.02, 0);
  headGroup.add(mawGroup);

  const throatCavity = new THREE.Mesh(createThroatCavityGeo(0.155, 0.26), throatMat);
  throatCavity.position.set(0.03, 0, 0);
  throatCavity.receiveShadow = true;
  mawGroup.add(throatCavity);

  // Deep recessed bioluminescent throat core
  const mawCore = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), glowMat);
  mawCore.position.set(-0.045, 0, 0);
  mawGroup.add(mawCore);

  // Keep a compatible jawGroup ref for callers
  const jawGroup = new THREE.Group();
  mawGroup.add(jawGroup);

  const mawPetalPivots: THREE.Group[] = [];
  const petalCount = 5;
  for (let p = 0; p < petalCount; p++) {
    const radialAngle = (p / petalCount) * Math.PI * 2 + Math.PI * 0.1;
    const petalRing = new THREE.Group();
    petalRing.rotation.x = radialAngle;
    mawGroup.add(petalRing);

    const petalHinge = new THREE.Group();
    petalHinge.position.set(0.02, 0.13, 0);
    petalRing.add(petalHinge);
    mawPetalPivots.push(petalHinge);

    // Sculpted outer armored chitin petal
    const outerPetal = new THREE.Mesh(
      createCurvedPetalGeo(0.35, 0.105, 0.036, 0.11),
      chitinMat
    );
    outerPetal.position.set(0, 0.012, 0);
    outerPetal.castShadow = true;
    outerPetal.receiveShadow = true;
    petalHinge.add(outerPetal);

    // Sculpted inner red fleshy petal lining
    const innerPetal = new THREE.Mesh(
      createCurvedPetalGeo(0.31, 0.082, 0.02, 0.095),
      ribMembraneMat
    );
    innerPetal.position.set(0.01, -0.012, 0);
    innerPetal.receiveShadow = true;
    petalHinge.add(innerPetal);

    // Paired rows of curved inward-hooking bone teeth on each petal
    for (let t = 0; t < 3; t++) {
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(
          createCurvedClawGeo(0.072, 0.014, 0.55, 5, 4),
          boneMat
        );
        tooth.rotation.z = Math.PI * 0.84;
        tooth.position.set(0.08 + t * 0.078, -0.02, side * (0.044 - t * 0.008));
        petalHinge.add(tooth);
      }
    }
  }

  // Sensing Eyes (size, orbital depth, and pupil color)
  const eSize = faceCfg.eyeSize;
  const eDepthOffset = (0.5 - faceCfg.eyeDepth) * 0.08; // deeper = tucked inward along Z & X
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(
      applyCavityAO(
        new THREE.TorusGeometry(0.058 * eSize, 0.02, 6, 12),
        (_x, y) => 0.45 + 0.5 * Math.max(0, 1 - Math.abs(y) * 4)
      ),
      chitinMat
    );
    socket.rotation.y = side * Math.PI * 0.38;
    socket.position.set(0.14, 0.09, side * 0.17);
    headGroup.add(socket);

    const sclera = new THREE.Mesh(
      applyCavityAO(
        new THREE.SphereGeometry(0.046 * eSize, 10, 8),
        (_x, y) => 0.55 + 0.45 * Math.max(0, y / Math.max(0.02, 0.046 * eSize))
      ),
      chitinMat
    );
    sclera.position.set(0.15 + eDepthOffset * 0.5, 0.09, side * (0.16 + eDepthOffset));
    headGroup.add(sclera);

    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.03 * eSize, 8, 8),
      pupilMat
    );
    pupil.position.set(0.175 + eDepthOffset * 0.5, 0.092, side * (0.178 + eDepthOffset));
    headGroup.add(pupil);
  }

  // Optional Curved Mandibles
  if (appearance.features.mandibles) {
    for (const side of [-1, 1]) {
      const mSocket = new THREE.Mesh(createSocketCollarGeo(0.04, 0.036), chitinMat);
      mSocket.position.set(0.2, -0.075, side * 0.16);
      mSocket.rotation.z = -Math.PI * 0.48;
      headGroup.add(mSocket);

      const mand = new THREE.Mesh(
        createCurvedClawGeo(0.24, 0.034, 0.58, 6, 5),
        spikeMat
      );
      mand.rotation.z = -Math.PI * 0.48;
      mand.rotation.x = side * 0.32;
      mand.rotation.y = side * -0.25;
      mand.position.set(0.21, -0.075, side * 0.16);
      mand.castShadow = true;
      headGroup.add(mand);
    }
  }

  // Socketed Curved Crest Spines (individual scale & feathering)
  const crestSpread = (form === 'pyre_maw' ? 1.35 : 1.0) * (1 + faceCfg.crestFeathering * 0.55);
  const cScale = faceCfg.crestScale;
  if (appearance.crestStyle === 'crown') {
    for (let i = -2; i <= 2; i++) {
      const hornSocket = new THREE.Mesh(createSocketCollarGeo(0.05 * cScale, 0.04 * cScale), chitinMat);
      hornSocket.position.set(-0.08, 0.16, i * 0.095 * crestSpread);
      hornSocket.rotation.z = 0.5;
      headGroup.add(hornSocket);

      const horn = new THREE.Mesh(
        createCurvedClawGeo((0.42 - Math.abs(i) * 0.05) * cScale, 0.048 * cScale, 0.52, 7, 5),
        spikeMat
      );
      horn.rotation.z = 0.55 + faceCfg.crestFeathering * 0.2;
      horn.rotation.y = i * 0.24 * crestSpread;
      horn.position.set(-0.08, 0.16, i * 0.095 * crestSpread);
      horn.castShadow = true;
      headGroup.add(horn);
    }
  } else if (appearance.crestStyle === 'razor') {
    const bladeCount = faceCfg.crestFeathering > 0.35 ? 3 : 1;
    for (let b = 0; b < bladeCount; b++) {
      const off = b === 0 ? 0 : b === 1 ? -1 : 1;
      const bladeCrest = new THREE.Mesh(
        createCarapaceScaleGeo(0.62 * cScale, 0.055, 0.28 * cScale, 0.035),
        spikeMat
      );
      bladeCrest.rotation.z = 0.28 + Math.abs(off) * 0.15;
      bladeCrest.rotation.y = off * faceCfg.crestFeathering * 0.35;
      bladeCrest.position.set(-0.06, 0.22, off * 0.09);
      bladeCrest.castShadow = true;
      headGroup.add(bladeCrest);
    }
  } else if (appearance.crestStyle === 'spire') {
    for (const side of [-1, 0, 1]) {
      const sSocket = new THREE.Mesh(createSocketCollarGeo(0.048 * cScale, 0.04 * cScale), chitinMat);
      sSocket.position.set(-0.06, 0.17, side * 0.12 * crestSpread);
      sSocket.rotation.z = 0.42;
      headGroup.add(sSocket);

      const spire = new THREE.Mesh(
        createCurvedClawGeo((side === 0 ? 0.55 : 0.4) * cScale, 0.046 * cScale, 0.4, 7, 5),
        spikeMat
      );
      spire.rotation.z = 0.42 + faceCfg.crestFeathering * 0.18;
      spire.rotation.x = side * faceCfg.crestFeathering * 0.32;
      spire.position.set(-0.06, 0.17, side * 0.12 * crestSpread);
      spire.castShadow = true;
      headGroup.add(spire);
    }
  } else {
    // Swept feathered crest spines
    const spineCount = 5;
    for (let i = 0; i < spineCount; i++) {
      const t = (i / (spineCount - 1)) - 0.5;
      const cSocket = new THREE.Mesh(createSocketCollarGeo(0.044 * cScale, 0.036 * cScale), chitinMat);
      cSocket.position.set(-0.1, 0.14, t * 0.2 * crestSpread);
      cSocket.rotation.z = Math.PI * 0.28;
      headGroup.add(cSocket);

      const spine = new THREE.Mesh(
        createCurvedClawGeo((0.52 - Math.abs(t) * 0.16) * cScale, 0.044 * cScale, 0.52, 7, 5),
        accentArmorMat
      );
      spine.rotation.z = Math.PI * 0.3 + Math.abs(t) * faceCfg.crestFeathering * 0.34;
      spine.rotation.y = t * (0.55 + faceCfg.crestFeathering * 0.65);
      spine.position.set(-0.1, 0.14, t * 0.2 * crestSpread);
      spine.castShadow = true;
      headGroup.add(spine);
    }
  }

  // Regal Armored Head Crown on Top of Cranium (Neck & Fin toggle)
  if (faceCfg.headCrown) {
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0.01, 0.215, 0);
    headGroup.add(crownGroup);

    const circlet = new THREE.Mesh(
      applyCavityAO(
        new THREE.TorusGeometry(0.145, 0.024, 6, 16),
        (_x, y) => 0.65 + 0.35 * Math.max(0, y / 0.14)
      ),
      accentArmorMat
    );
    circlet.rotation.x = Math.PI * 0.5;
    circlet.rotation.y = -0.14;
    circlet.castShadow = true;
    crownGroup.add(circlet);

    // 7 Fanned Sovereign Crown Spires
    for (let k = -3; k <= 3; k++) {
      const absK = Math.abs(k);
      const angle = k * 0.38;
      const spireLen = (0.36 - absK * 0.045) * (0.9 + cScale * 0.2);
      const px = Math.cos(angle) * 0.11;
      const pz = Math.sin(angle) * 0.125;

      const cBase = new THREE.Mesh(createSocketCollarGeo(0.032, 0.03), chitinMat);
      cBase.position.set(px, 0.01, pz);
      crownGroup.add(cBase);

      const spire = new THREE.Mesh(
        createCurvedClawGeo(spireLen, 0.034 - absK * 0.004, 0.26, 7, 5),
        k === 0 ? boneMat : spikeMat
      );
      spire.position.set(px, 0.01, pz);
      spire.rotation.z = -0.12 + absK * 0.05;
      spire.rotation.x = k * 0.16;
      spire.castShadow = true;
      crownGroup.add(spire);
    }

    // Center Royal Crown Gem
    const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), glowMat);
    crownGem.position.set(0.14, 0.048, 0);
    crownGroup.add(crownGem);
  }

  // =========================================================================
  // 5. SPIKY SEGMENTED TAIL + DRAMATIC EXTENSION + BONE MACE WEAPON
  // =========================================================================
  const tailGroup = new THREE.Group();
  tailGroup.position.set(
    dualSac ? Math.min(-0.42 * abdLen, sac2X - sac2Rx * 0.72) : -0.38 * abdLen,
    dualSac ? 0.08 : 0.03,
    0
  );
  rearAbdomenPivot.add(tailGroup);

  const tailPivots: THREE.Group[] = [];
  const tailSegCount = tailCfg.segmentCount;
  const extMult = 1 + tailCfg.dramaticExtension * 1.45;
  const segLen = (0.3 * appearance.tailScale * extMult) / Math.max(0.65, Math.sqrt(tailSegCount / 4));
  let parentTail: THREE.Group = tailGroup;

  for (let i = 0; i < tailSegCount; i++) {
    const frac = i / Math.max(1, tailSegCount - 1);
    const pivot = new THREE.Group();
    if (i > 0) {
      // Sweeps downward near rear abdomen then levels out like the model-sheet whip tail
      const dropY =
        tailCfg.dramaticExtension > 0.15
          ? (frac < 0.45 ? -0.055 * tailCfg.dramaticExtension : 0.028 * (frac - 0.45))
          : 0.025;
      pivot.position.set(-segLen * 0.92, dropY, 0);
    }
    parentTail.add(pivot);
    tailPivots.push(pivot);
    parentTail = pivot;

    const rad = Math.max(0.026, (0.105 - frac * 0.068) * (1 - tailCfg.dramaticExtension * 0.15));
    const tSeg = new THREE.Mesh(
      createSculptedSegmentGeo(segLen * 0.56, rad, rad * 0.94, 12, 8, {
        frontTaper: 0.9,
        rearTaper: 0.76,
        dorsalRidge: 0.12,
        ribFreq: 2,
        ribDepth: 0.035,
      }),
      i % 2 === 0 ? chitinMat : fleshMat
    );
    tSeg.position.set(-segLen * 0.48, 0.01, 0);
    tSeg.castShadow = true;
    tSeg.receiveShadow = true;
    pivot.add(tSeg);

    // Overlapping dorsal armor cuff on each tail joint
    const tScale = new THREE.Mesh(
      createCarapaceScaleGeo(segLen * 0.62, rad * 1.55, rad * 0.45, 0.028),
      accentArmorMat
    );
    tScale.position.set(-segLen * 0.46, rad * 0.78, 0);
    tScale.castShadow = true;
    pivot.add(tScale);

    // Spiky tail dorsal curved barbs
    if (appearance.features.dorsalSpines || i % 2 === 0) {
      const ridge = new THREE.Mesh(
        createCurvedClawGeo(0.16 - frac * 0.08, 0.026, 0.5, 5, 4),
        spikeMat
      );
      ridge.rotation.z = 0.45;
      ridge.position.set(-segLen * 0.46, rad * 0.75, 0);
      ridge.castShadow = true;
      pivot.add(ridge);
    }
  }

  // Terminal Bone Mace-like Spiky Weapon (Club-Tail), Sharp Knife End, or Tail Barb
  const tipPivot = tailPivots[tailPivots.length - 1];
  const maceGroup = new THREE.Group();
  maceGroup.position.set(-segLen * 0.98, 0.02, 0);
  tipPivot.add(maceGroup);

  if (tailCfg.maceEnabled) {
    const mSize = tailCfg.maceSize;
    const maceHead = new THREE.Mesh(
      applyCavityAO(
        new THREE.DodecahedronGeometry(0.16 * mSize, 1),
        (_x, y) => 0.68 + 0.32 * Math.max(-0.5, y / (0.16 * mSize))
      ),
      boneMat
    );
    maceHead.scale.set(1.35, 0.92, 0.95);
    maceHead.castShadow = true;
    maceHead.receiveShadow = true;
    maceGroup.add(maceHead);

    const maceCollar = new THREE.Mesh(
      applyCavityAO(
        new THREE.TorusGeometry(0.11 * mSize, 0.032 * mSize, 6, 12),
        (_x, y) => 0.55 + 0.45 * Math.max(0, y / (0.11 * mSize))
      ),
      chitinMat
    );
    maceCollar.rotation.y = Math.PI * 0.5;
    maceCollar.position.set(0.12 * mSize, 0, 0);
    maceGroup.add(maceCollar);

    // Radiating curved bone spikes on Bone Mace
    const spikeTotal = tailCfg.maceSpikeCount;
    for (let ms = 0; ms < spikeTotal; ms++) {
      const phi = Math.acos(1 - (2 * (ms + 0.5)) / spikeTotal);
      const theta = Math.PI * (1 + Math.sqrt(5)) * ms;
      const nx = Math.cos(phi);
      const ny = Math.sin(phi) * Math.cos(theta);
      const nz = Math.sin(phi) * Math.sin(theta);

      const mSpike = new THREE.Mesh(
        createCurvedClawGeo(0.2 * mSize, 0.032 * mSize, 0.34, 5, 4),
        ms % 3 === 0 ? spikeMat : boneMat
      );
      mSpike.position.set(nx * 0.145 * mSize, ny * 0.12 * mSize, nz * 0.12 * mSize);
      mSpike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, ny, nz).normalize());
      mSpike.castShadow = true;
      maceGroup.add(mSpike);
    }
  }

  if (tailCfg.knifeEndEnabled) {
    const knifeGroup = new THREE.Group();
    knifeGroup.position.set(tailCfg.maceEnabled ? -0.17 * tailCfg.maceSize : 0.04, 0, 0);
    maceGroup.add(knifeGroup);

    const hiltCollar = new THREE.Mesh(createSocketCollarGeo(0.062, 0.058), chitinMat);
    hiltCollar.rotation.z = Math.PI * 0.5;
    knifeGroup.add(hiltCollar);

    const bladeScale = tailCfg.maceEnabled ? 0.92 : 1.08;
    const knifeBlade = new THREE.Mesh(
      createKnifeBladeGeo(0.46 * bladeScale, 0.145 * bladeScale, 0.042),
      boneMat
    );
    knifeBlade.castShadow = true;
    knifeBlade.receiveShadow = true;
    knifeGroup.add(knifeBlade);

    const spineEdge = new THREE.Mesh(
      createCarapaceScaleGeo(0.24 * bladeScale, 0.052, 0.026, 0.022),
      accentArmorMat
    );
    spineEdge.position.set(-0.08 * bladeScale, 0.045 * bladeScale, 0);
    spineEdge.castShadow = true;
    knifeGroup.add(spineEdge);
  } else if (!tailCfg.maceEnabled && appearance.features.tailBarb) {
    const barb = new THREE.Mesh(
      createCurvedClawGeo(0.34, 0.072, 0.38, 7, 5),
      glowMat
    );
    barb.rotation.z = Math.PI * 0.54;
    maceGroup.add(barb);
  }

  // =========================================================================
  // 6. RAPTORIAL (2-FINGER) FORELIMBS
  // =========================================================================
  const leftArmHandle =
    limbCfg.forelimbType === 'raptorial_2finger'
      ? buildRaptorialForelimb(-1, chitinMat, fleshMat, spikeMat, boneMat, 0.92)
      : buildLegacyClawAssembly(appearance.clawStyle, chitinMat, fleshMat, spikeMat, 0.92);
  leftArmHandle.shoulder.position.set(0.32, -0.02, -0.28);
  bodyGroup.add(leftArmHandle.shoulder);

  const rightArmHandle =
    limbCfg.forelimbType === 'raptorial_2finger'
      ? buildRaptorialForelimb(1, chitinMat, fleshMat, spikeMat, boneMat, 0.92)
      : buildLegacyClawAssembly(appearance.clawStyle, chitinMat, fleshMat, spikeMat, 0.92);
  rightArmHandle.shoulder.position.set(0.32, -0.02, 0.28);
  bodyGroup.add(rightArmHandle.shoulder);

  // =========================================================================
  // 7. SPIDER-LIKE MID-LIMBS (LEFT & RIGHT ALONG TORSO + EXTENDED ABDOMEN)
  // =========================================================================
  const spiderLimbs: SpiderLimbIK[] = [];
  const totalSpiderPairs = Math.floor(torsoCfg.spiderLimbsCount / 2) + (form === 'stalker_arachnid' ? 1 : 0);
  const spLen = torsoCfg.spiderLimbLength;
  const spArtic = torsoCfg.spiderLimbArticulation;

  for (let pIdx = 0; pIdx < totalSpiderPairs; pIdx++) {
    const frac = totalSpiderPairs <= 1 ? 0.5 : pIdx / (totalSpiderPairs - 1);
    const lx = 0.14 - frac * (0.56 * torsoLen + 0.34 * abdLen);
    for (const side of [-1, 1] as const) {
      const coxaPivot = new THREE.Group();
      // Tucked slightly nearer to the torso/abdomen flank so legs hug the body cleanly
      coxaPivot.position.set(lx, -0.04, side * 0.195);
      const baseYaw = side * (0.38 - frac * 0.62);
      coxaPivot.rotation.y = baseYaw;
      abdomenGroup.add(coxaPivot);

      const coxaSocket = new THREE.Mesh(createSocketCollarGeo(0.042, 0.035), chitinMat);
      coxaSocket.rotation.x = side * Math.PI * 0.5;
      coxaPivot.add(coxaSocket);

      const jointA = new THREE.Mesh(
        applyCavityAO(new THREE.SphereGeometry(0.036, 8, 6), (_x, y) => 0.62 + 0.38 * Math.max(0, y / 0.036)),
        fleshMat
      );
      coxaPivot.add(jointA);

      const femurPivot = new THREE.Group();
      coxaPivot.add(femurPivot);

      const sFemurLen = 0.44 * spLen;
      const sFemur = new THREE.Mesh(
        createTaperedLimbGeo(sFemurLen, 0.028, 0.02, 0.04, 0, 8, 6),
        chitinMat
      );
      sFemur.rotation.x = -side * Math.PI * 0.5; // -Y extends out to +side * Z
      sFemur.castShadow = true;
      sFemur.receiveShadow = true;
      femurPivot.add(sFemur);

      const tibiaPivot = new THREE.Group();
      tibiaPivot.position.set(0, 0, side * sFemurLen);
      femurPivot.add(tibiaPivot);

      const kneeBall = new THREE.Mesh(
        applyCavityAO(new THREE.SphereGeometry(0.028, 8, 6), (_x, y) => 0.6 + 0.4 * Math.max(0, y / 0.028)),
        fleshMat
      );
      tibiaPivot.add(kneeBall);

      const sTibiaLen = 0.62 * spLen;
      const sTibia = new THREE.Mesh(
        createTaperedLimbGeo(sTibiaLen, 0.024, 0.005, 0.05, 0, 8, 6),
        spikeMat
      );
      sTibia.castShadow = true;
      tibiaPivot.add(sTibia);

      // Default arachnid arch driven by spiderLimbArticulation
      femurPivot.rotation.x = side * -(0.35 + spArtic * 0.45);
      tibiaPivot.rotation.x = side * (0.55 + spArtic * 0.5);

      spiderLimbs.push({
        coxaPivot,
        femurPivot,
        tibiaPivot,
        side,
        phaseOffset: pIdx * 1.6 + (side > 0 ? Math.PI : 0),
        baseYaw,
      });
    }
  }

  // =========================================================================
  // 8. DIGITIGRADE HIND LEGS (+ NON-SLIP PAD GRIP) WITH PROCEDURAL GROUND IK
  // =========================================================================
  const legPairs: Array<{ left: THREE.Group; right: THREE.Group; phaseOffset: number }> = [];
  const ikLegs: LegIKJoint[] = [];

  const legXs: number[] =
    torsoLen >= 1.52
      ? [
          -0.16 * torsoLen - 0.08 * abdLen,
          -0.44 * torsoLen - 0.16 * abdLen,
          -0.72 * torsoLen - 0.24 * abdLen,
        ]
      : [-0.32 * torsoLen - 0.14 * abdLen];
  if (torsoLen < 1.52 && (torsoLen > 1.25 || abdLen > 1.65)) {
    legXs.push(-0.62 * torsoLen - 0.24 * abdLen);
  }

  const isDigitigrade = limbCfg.hindLegType === 'digitigrade';
  const femurLen = isDigitigrade ? 0.48 : 0.46;
  const tibiaLen = isDigitigrade ? 0.62 : 0.58;
  const hipBaseZ = 0.21 * Math.max(1.0, abdomenBulk * 0.86) * (abdCfg.widenAbdomen ? 1.18 : 1.0);

  legXs.forEach((lx, idx) => {
    const buildLeg = (side: -1 | 1): { hip: THREE.Group; ik: LegIKJoint } => {
      const hip = new THREE.Group();
      const hipY = -0.08;
      const hipZ = side * hipBaseZ;
      hip.position.set(lx, hipY, hipZ);

      const hipCollar = new THREE.Mesh(createSocketCollarGeo(0.095, 0.08), chitinMat);
      hipCollar.rotation.x = side * Math.PI * 0.45;
      hip.add(hipCollar);

      const hipSocket = new THREE.Mesh(
        applyCavityAO(new THREE.SphereGeometry(0.088, 8, 6), (_x, y) => 0.58 + 0.42 * Math.max(0, y / 0.088)),
        fleshMat
      );
      hip.add(hipSocket);

      // Muscular tapered thigh/femur
      const femur = new THREE.Mesh(
        createTaperedLimbGeo(femurLen, 0.086, 0.056, 0.06, 0, 10, 8),
        chitinMat
      );
      femur.castShadow = true;
      femur.receiveShadow = true;
      hip.add(femur);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -femurLen, 0);
      hip.add(kneePivot);

      const kneeJoint = new THREE.Mesh(
        applyCavityAO(new THREE.SphereGeometry(0.064, 8, 6), (_x, y) => 0.6 + 0.4 * Math.max(0, y / 0.064)),
        fleshMat
      );
      kneePivot.add(kneeJoint);

      let hockPivot: THREE.Group | undefined;

      if (isDigitigrade) {
        // Upper crus angled backward to hock, then elongated metatarsal forward to toes
        const crusLen = tibiaLen * 0.58;
        const metaLen = tibiaLen * 0.48;
        const crus = new THREE.Mesh(
          createTaperedLimbGeo(crusLen, 0.056, 0.036, -0.04, 0, 8, 8),
          chitinMat
        );
        crus.rotation.z = -0.415;
        crus.castShadow = true;
        crus.receiveShadow = true;
        kneePivot.add(crus);

        hockPivot = new THREE.Group();
        hockPivot.position.set(-crusLen * 0.4, -crusLen * 0.88, 0);
        kneePivot.add(hockPivot);

        const hockBall = new THREE.Mesh(
          applyCavityAO(new THREE.SphereGeometry(0.046, 8, 6), (_x, y) => 0.6 + 0.4 * Math.max(0, y / 0.046)),
          fleshMat
        );
        hockPivot.add(hockBall);

        const meta = new THREE.Mesh(
          createTaperedLimbGeo(metaLen, 0.038, 0.026, 0.03, 0, 8, 7),
          chitinMat
        );
        meta.rotation.z = 0.52;
        meta.castShadow = true;
        meta.receiveShadow = true;
        hockPivot.add(meta);

        // Digitigrade curved toe claws + Non-Slip Pad Grip
        const footAnchorY = -metaLen * 0.84;
        const footAnchorX = metaLen * 0.48;
        for (const toeSide of [-1, 0, 1]) {
          const toe = new THREE.Mesh(
            createCurvedClawGeo(0.16, 0.025, 0.48, 6, 4),
            boneMat
          );
          toe.rotation.z = -Math.PI * 0.48;
          toe.rotation.y = toeSide * 0.22;
          toe.position.set(footAnchorX, footAnchorY + 0.015, toeSide * 0.042);
          toe.castShadow = true;
          hockPivot.add(toe);
        }

        if (limbCfg.nonSlipPadVisible) {
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.04, 8), padMat);
          pad.scale.set(1.35, 1.0, 1.05);
          pad.position.set(footAnchorX, footAnchorY - 0.015, 0);
          hockPivot.add(pad);
        }
      } else {
        const tibia = new THREE.Mesh(
          createTaperedLimbGeo(tibiaLen, 0.056, 0.03, -0.03, 0, 8, 8),
          chitinMat
        );
        tibia.castShadow = true;
        tibia.receiveShadow = true;
        kneePivot.add(tibia);

        const footClaw = new THREE.Mesh(
          createCurvedClawGeo(0.15, 0.042, 0.45, 6, 4),
          spikeMat
        );
        footClaw.rotation.z = -Math.PI * 0.45;
        footClaw.position.set(0.02, -tibiaLen + 0.015, 0);
        footClaw.castShadow = true;
        kneePivot.add(footClaw);

        if (limbCfg.nonSlipPadVisible) {
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.035, 8), padMat);
          pad.position.set(0.02, -tibiaLen, 0);
          kneePivot.add(pad);
        }
      }

      const phaseOffset = (idx % 2) * Math.PI + (side > 0 ? Math.PI : 0);
      return {
        hip,
        ik: {
          hipPivot: hip,
          kneePivot,
          hockPivot,
          side,
          hipLocalX: lx,
          hipLocalZ: hipZ,
          femurLen,
          tibiaLen,
          isDigitigrade,
          phaseOffset,
          restOutX: lx * 0.94 - 0.06,
          restOutZ: side * 0.44 * Math.max(1.0, abdomenBulk * 0.86),
          isHind: true,
          initialized: false,
          plantedWorld: new THREE.Vector3(),
          stepStartWorld: new THREE.Vector3(),
          stepTargetWorld: new THREE.Vector3(),
          stepProgress: 0,
          isStepping: false,
        },
      };
    };

    const leftBuilt = buildLeg(-1);
    const rightBuilt = buildLeg(1);
    abdomenGroup.add(leftBuilt.hip, rightBuilt.hip);
    legPairs.push({ left: leftBuilt.hip, right: rightBuilt.hip, phaseOffset: idx * 1.45 });
    ikLegs.push(leftBuilt.ik, rightBuilt.ik);
  });

  // =========================================================================
  // 9. BLUE IK RIGGING OVERLAY (TOGGLEABLE IN PREVIEW MODE)
  // =========================================================================
  const rigPairs: Array<[THREE.Object3D, THREE.Object3D]> = [];
  rigPairs.push([headGroup, neckPivot]);
  rigPairs.push([neckPivot, midBodyPivot]);
  rigPairs.push([midBodyPivot, spinePivots[0]]);
  for (let i = 0; i < spinePivots.length - 1; i++) {
    rigPairs.push([spinePivots[i], spinePivots[i + 1]]);
  }
  if (birthingSacGroup) {
    rigPairs.push([spinePivots[spinePivots.length - 1], birthingSacGroup]);
    rigPairs.push([birthingSacGroup, tailPivots[0]]);
  } else {
    rigPairs.push([spinePivots[spinePivots.length - 1], tailPivots[0]]);
  }
  for (let i = 0; i < tailPivots.length - 1; i++) {
    rigPairs.push([tailPivots[i], tailPivots[i + 1]]);
  }
  rigPairs.push([tailPivots[tailPivots.length - 1], maceGroup]);

  for (const sa of shortArmPairs) {
    rigPairs.push([midBodyPivot, sa.shoulder]);
    rigPairs.push([sa.shoulder, sa.forearm]);
  }
  for (const armH of [leftArmHandle, rightArmHandle]) {
    rigPairs.push([spinePivots[0], armH.shoulder]);
    rigPairs.push([armH.shoulder, armH.elbow]);
    rigPairs.push([armH.elbow, armH.wrist]);
    rigPairs.push([armH.wrist, armH.tipNode]);
  }
  for (const sp of spiderLimbs) {
    rigPairs.push([sp.coxaPivot, sp.tibiaPivot]);
  }
  for (const leg of ikLegs) {
    rigPairs.push([leg.hipPivot, leg.kneePivot]);
    if (leg.hockPivot) rigPairs.push([leg.kneePivot, leg.hockPivot]);
  }

  const rigJointNodes: THREE.Object3D[] = Array.from(
    new Set(rigPairs.flatMap(([a, b]) => [a, b]))
  );
  const rigJointArray = new Float32Array(rigJointNodes.length * 3);
  const rigJointGeo = new THREE.BufferGeometry();
  rigJointGeo.setAttribute('position', new THREE.BufferAttribute(rigJointArray, 3));
  const rigJointMat = new THREE.PointsMaterial({
    color: '#bae6fd',
    size: 0.09,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.98,
    depthTest: false,
  });
  const rigPoints = new THREE.Points(rigJointGeo, rigJointMat);
  rigPoints.visible = false;
  rigPoints.frustumCulled = false;
  rigPoints.renderOrder = 26;
  root.add(rigPoints);

  const rigPosArray = new Float32Array(rigPairs.length * 6);
  const rigGeo = new THREE.BufferGeometry();
  rigGeo.setAttribute('position', new THREE.BufferAttribute(rigPosArray, 3));
  const rigMat = new THREE.LineBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.92,
    depthTest: false,
  });
  const rigLines = new THREE.LineSegments(rigGeo, rigMat);
  rigLines.visible = false;
  rigLines.frustumCulled = false;
  rigLines.renderOrder = 25;
  root.add(rigLines);

  root.scale.setScalar(scale);

  // Persistent animation state for spring-damped secondary motion & bioluminescence
  let prevHeading = 0;
  let headingInitialized = false;
  let turnBend = 0;
  let slopePitch = 0;
  let smoothBroodBoost = 0;
  let smoothHeatGlow = 0;
  let sacPulsePhase = 0;
  const tailYaw = new Float32Array(tailSegCount);
  const tailYawVel = new Float32Array(tailSegCount);

  return {
    root,
    bodyGroup,
    abdomenGroup,
    rearAbdomenPivot,
    birthingSacGroup,
    eggSocket,
    headGroup,
    jawGroup,
    tailGroup,
    leftArm: leftArmHandle.shoulder,
    rightArm: rightArmHandle.shoulder,
    legPairs,
    animate: ({
      time,
      dt = 0.016,
      gaitPhase,
      tailPhase,
      speedRatio,
      slashTimer,
      slashDir,
      isBreathing,
      isSpittingAcid = false,
      hitFlash,
      worldPos,
      headingAngle,
      groundHeightAt,
      eggLayProgress = 0,
      sacTransferStage = 'idle',
      sacTransferProgress = 0,
      sacTransferMode = null,
      broodGlowBoost = 0,
      heatGlowFactor = 0,
      treadmillMode = false,
      previewAnim = 'idle',
      showRigGuides = false,
    }) => {
      const safeDt = Math.min(0.05, Math.max(0.001, dt));

      // Preview-mode animation overrides
      let effectiveEggProgress = eggLayProgress;
      let mawOverride = faceCfg.mawOpenAmount;
      let tailSlamWave = 0;
      let effectiveSpeedRatio = speedRatio;
      let effectiveGait = gaitPhase;

      if (previewAnim === 'maw_bloom') {
        mawOverride = 0.5 + 0.5 * Math.sin(time * 2.6);
        effectiveSpeedRatio = 0.12;
      } else if (previewAnim === 'tail_slam') {
        tailSlamWave = Math.sin(time * 4.2);
        effectiveSpeedRatio = 0.25;
      } else if (previewAnim === 'egg_lay') {
        effectiveEggProgress = (time * 0.65) % 1;
        effectiveSpeedRatio = 0.05;
      } else if (previewAnim === 'birth') {
        effectiveEggProgress = (time / 15.0) % 1;
        effectiveSpeedRatio = 0.04;
      } else if (previewAnim === 'walk') {
        effectiveSpeedRatio = 0.85;
        effectiveGait = time * 5.4;
      } else if (previewAnim === 'idle' && treadmillMode) {
        effectiveSpeedRatio = 0.08;
      }

      const isBirthPreview = previewAnim === 'birth';
      const activeBirthFlashPhase =
        effectiveEggProgress <= 0 && sacTransferStage === 'birthing'
          ? 0.8 + sacTransferProgress * 0.18
          : effectiveEggProgress;
      const birthCycle = isBirthPreview ? effectiveEggProgress : activeBirthFlashPhase;
      const is15sBirthCycle =
        isBirthPreview ||
        (dualSac && (sacTransferStage !== 'idle' || (birthCycle > 0 && birthCycle < 1)));
      const isGivingBirthNow =
        isBirthPreview ||
        (dualSac && birthCycle > 0 && birthCycle < 1) ||
        sacTransferStage === 'birthing';

      // 1. Egg-laying / Giving Birth crouch-and-arch curve + rhythmic labor contractions
      //    15s cycle: 0..0.40 canal transfer, 0.40..0.78 Sac 2 gestation, 0.78..1.00 labor crouch & newborn egg delivery
      let archCurve = 0;
      let birthContraction = 0;
      if (birthCycle > 0 && birthCycle < 1) {
        if (is15sBirthCycle) {
          if (birthCycle >= 0.76) {
            const dFrac = (birthCycle - 0.76) / 0.24;
            archCurve =
              dFrac < 0.72
                ? Math.sin((dFrac / 0.72) * (Math.PI * 0.5))
                : Math.cos(((dFrac - 0.72) / 0.28) * (Math.PI * 0.5));
          }
          const pulseFreq = birthCycle < 0.4 ? 10 : birthCycle < 0.78 ? 14 : 18;
          const pulseAmp = birthCycle < 0.4 ? 0.28 : birthCycle < 0.78 ? 0.48 : 1.0;
          birthContraction = Math.pow(Math.max(0, Math.sin(birthCycle * Math.PI * pulseFreq)), 2) * pulseAmp;
        } else {
          if (birthCycle < 0.72) {
            archCurve = Math.sin((birthCycle / 0.72) * (Math.PI * 0.5));
          } else {
            archCurve = Math.cos(((birthCycle - 0.72) / 0.28) * (Math.PI * 0.5));
          }
          if (isGivingBirthNow && birthCycle < 0.8) {
            birthContraction = Math.pow(Math.max(0, Math.sin(birthCycle * Math.PI * 3.5)), 2);
          }
        }
      }
      if (isBirthPreview) {
        mawOverride = Math.max(mawOverride, 0.16 + 0.62 * archCurve + 0.16 * birthContraction);
      }

      // 1b. Brood sac + Secondary Birthing Sac bioluminescent pulsation & Sac-to-Sac Transfer wave
      const previewLayGlow =
        previewAnim === 'egg_lay'
          ? Math.max(0.45, archCurve)
          : isBirthPreview
            ? Math.max(0.32 + birthCycle * 0.45, archCurve + birthContraction * 0.25)
            : 0;
      const targetBoost = Math.max(0, Math.min(1.25, Math.max(broodGlowBoost, previewLayGlow)));
      const targetHeat = Math.max(0, Math.min(1.0, heatGlowFactor));
      smoothBroodBoost = THREE.MathUtils.damp(smoothBroodBoost, targetBoost, 5.5, safeDt);
      smoothHeatGlow = THREE.MathUtils.damp(smoothHeatGlow, targetHeat, 5.5, safeDt);
      sacPulsePhase += safeDt * (2.15 + smoothBroodBoost * 2.55);
      const sacPulseWave =
        0.5 +
        0.36 * Math.sin(sacPulsePhase) +
        0.14 * Math.sin(sacPulsePhase * 2.15 + 0.65);

      const isEmptySac = abdCfg.broodContents === 'empty';
      const baseSacEmissive = isEmptySac ? 0.06 : 0.14;
      const baseSacSwing = isEmptySac ? 0.07 : 0.14;
      const boostSacEmissive = smoothBroodBoost * (0.95 + 0.42 * sacPulseWave);
      sacMat.emissive.copy(sacBaseEmissive).lerp(sacHotEmissive, Math.min(1, smoothBroodBoost * 0.85));
      if (smoothHeatGlow > 0.01) {
        sacMat.emissive.lerp(sacWarmTint, smoothHeatGlow * 0.35);
      }
      sacMat.emissiveIntensity = baseSacEmissive + baseSacSwing * sacPulseWave + boostSacEmissive;
      sacMat.opacity = isEmptySac
        ? Math.max(0.76, sacBaseOpacity - smoothBroodBoost * 0.12)
        : Math.max(0.56, sacBaseOpacity - (0.04 + smoothBroodBoost * 0.1) * sacPulseWave);

      const baseEggEmissive = abdCfg.broodContents === 'hatching' ? 0.62 : 0.28;
      eggMat.emissiveIntensity =
        baseEggEmissive +
        0.14 * sacPulseWave +
        smoothBroodBoost * (0.85 + 0.32 * sacPulseWave);

      sacLight.color.copy(sacLightBaseColor);
      if (smoothHeatGlow > 0.01) {
        sacLight.color.lerp(sacWarmTint, smoothHeatGlow * 0.4);
      }
      const baseLightInt = isEmptySac ? 0.08 : 0.18;
      sacLight.intensity =
        baseLightInt +
        (isEmptySac ? 0.08 : 0.16) * sacPulseWave +
        smoothBroodBoost * (1.55 + 0.65 * sacPulseWave);
      sacLight.distance = (2.35 + smoothBroodBoost * 1.65) * scale;

      // Secondary Birthing Sac (Sac 2) + Transfer Canal Animation
      // 0.00..0.40 = Sac 1 -> Canal -> Sac 2; 0.40..0.80 = Gestation in Sac 2; 0.80..1.00 = Crowning & Live Newborn Egg Drop
      let resolvedTransferPhase = 0;
      let transferActiveNow = false;
      if (birthCycle > 0 && birthCycle < 1) {
        resolvedTransferPhase = birthCycle;
        transferActiveNow = true;
      } else if (sacTransferStage === 'transferring') {
        resolvedTransferPhase = sacTransferProgress * 0.4;
        transferActiveNow = true;
      } else if (sacTransferStage === 'birthing') {
        resolvedTransferPhase = 0.4 + sacTransferProgress * 0.6;
        transferActiveNow = true;
      } else if (dualSac && abdCfg.birthingTransferActive) {
        resolvedTransferPhase = (time / 15.0) % 1;
        transferActiveNow = true;
      }

      if (dualSac && birthingSacGroup && birthingSacMesh && birthingSacMat && birthingSacLight) {
        const isDroneMode = sacTransferMode === 'drone' || isBirthPreview;
        const isTransferring = transferActiveNow && resolvedTransferPhase < 0.42;
        const isGestating = transferActiveNow && resolvedTransferPhase >= 0.4 && resolvedTransferPhase < 0.8;
        const isBirthing = transferActiveNow && resolvedTransferPhase >= 0.78;
        const tFrac = isTransferring ? THREE.MathUtils.clamp(resolvedTransferPhase / 0.42, 0, 1) : 0;
        const gFrac = isGestating ? THREE.MathUtils.clamp((resolvedTransferPhase - 0.4) / 0.4, 0, 1) : 0;
        const bFrac = isBirthing ? THREE.MathUtils.clamp((resolvedTransferPhase - 0.78) / 0.22, 0, 1) : 0;

        // Peristaltic compression on Sac 1 and gradual gestation swelling -> contraction on Sac 2
        const sac1Squeeze = isTransferring
          ? 1 - Math.sin(tFrac * Math.PI) * 0.16
          : 1 - birthContraction * 0.06;
        broodSacMesh.scale.set(1, sac1Squeeze, sac1Squeeze);

        const sac2Swell = isBirthing
          ? 1.18 + Math.sin(bFrac * Math.PI) * 0.16 - bFrac * 0.14 + birthContraction * 0.07
          : isGestating
            ? 1.1 + gFrac * 0.14 + Math.sin(time * 5.2) * 0.03
            : isTransferring
              ? 1 + tFrac * 0.1
              : 1 + 0.03 * Math.sin(sacPulsePhase + 0.8);
        birthingSacMesh.scale.set(
          1 + (sac2Swell - 1) * 0.45,
          sac2Swell,
          sac2Swell
        );

        // Dilate posterior ovipositor sphincter wide as live newborn egg crowns & drops from Sac 2
        const rimDilate = isBirthing
          ? 1 + Math.sin(bFrac * Math.PI) * 0.62 + birthContraction * 0.12
          : isGestating
            ? 1 + gFrac * 0.12 + 0.04 * sacPulseWave
            : 1 + 0.05 * sacPulseWave;
        ovipositorRim.scale.setScalar(rimDilate);

        // Peristaltic waves down the Transfer Canal rings
        for (let r = 0; r < canalRings.length; r++) {
          const waveOffset = r * 0.28;
          const ringWave = transferActiveNow
            ? Math.max(0, Math.sin((resolvedTransferPhase * Math.PI * 10.0) - waveOffset * Math.PI))
            : 0.25 * (0.5 + 0.5 * Math.sin(sacPulsePhase - waveOffset));
          const rScale = 1 + ringWave * (isTransferring ? 0.3 : 0.12);
          canalRings[r].scale.set(1, rScale, rScale);
        }

        // Glowing embryo bolus slowly traveling Sac 1 -> Canal (0..0.40) -> settling in Sac 2 (0.40..0.80)
        if (transferBolusMesh && bolusMat) {
          if (transferActiveNow && resolvedTransferPhase < 0.82) {
            transferBolusMesh.visible = true;
            const travelT = THREE.MathUtils.clamp(resolvedTransferPhase / 0.44, 0, 1);
            const smoothTravel = travelT * travelT * (3 - 2 * travelT);
            const bx = THREE.MathUtils.lerp(canalStartX, sac2X - sac2Rx * 0.08, smoothTravel);
            const by = THREE.MathUtils.lerp(broodSacGroup.position.y - 0.05 * sacDepth, sac2Y - 0.02 * sacDepth, smoothTravel);
            const bz = THREE.MathUtils.lerp(broodSacGroup.position.z, sac2Z, smoothTravel);
            transferBolusMesh.position.set(bx, by, bz);
            const gestThrob = resolvedTransferPhase > 0.4 ? 0.15 + 0.1 * Math.sin(time * 8) : 0;
            const bScale = 0.85 + Math.sin(smoothTravel * Math.PI) * 0.22 + gestThrob;
            transferBolusMesh.scale.set(1.25 * bScale, 0.92 * bScale, 0.92 * bScale);
          } else {
            transferBolusMesh.visible = false;
          }

          if (isDroneMode) {
            bolusMat.color.copy(droneTintColor);
            bolusMat.emissive.copy(droneTintColor);
          } else {
            bolusMat.color.set(abdCfg.eggColor).lerp(new THREE.Color('#344248'), 0.22);
            bolusMat.emissive.set(abdCfg.eggColor);
          }
          bolusMat.emissiveIntensity =
            0.75 + 0.35 * sacPulseWave + (isBirthing ? 0.95 : isGestating ? 0.65 : isTransferring ? 0.45 : 0);
        }

        // Hatching embryos wriggling inside Birthing Sac 2 (accelerates during 6s..12s gestation!)
        for (let e = 0; e < birthingEmbryos.length; e++) {
          const emb = birthingEmbryos[e];
          const speed = isBirthing ? 16 : isGestating ? 9 + gFrac * 7 : 6.5;
          emb.rotation.z = Math.sin(time * speed + e * 2.1) * (isBirthing ? 0.24 : isGestating ? 0.18 : 0.1);
          emb.rotation.y = Math.cos(time * (speed * 0.75) + e * 1.4) * 0.16;
          const throb = 1 + Math.sin(time * (speed * 0.85) + e) * (isBirthing ? 0.15 : 0.08);
          const baseE = e === 0 ? 0.9 : e === 1 ? 1.0 : 1.12;
          emb.scale.setScalar(baseE * throb);
        }

        const birthingBoost = isBirthing
          ? 0.7 + Math.sin(bFrac * Math.PI) * 0.75
          : isGestating
            ? 0.32 + gFrac * 0.42
            : isTransferring
              ? 0.24 * tFrac
              : 0.1;
        birthingSacMat.emissive.copy(sacBaseEmissive).lerp(sacHotEmissive, Math.min(1, (smoothBroodBoost + birthingBoost) * 0.75));
        if (isDroneMode) {
          birthingSacMat.emissive.lerp(droneTintColor, 0.45);
        } else if (smoothHeatGlow > 0.01) {
          birthingSacMat.emissive.lerp(sacWarmTint, smoothHeatGlow * 0.35);
        }
        birthingSacMat.emissiveIntensity =
          0.22 + 0.16 * sacPulseWave + smoothBroodBoost * 0.7 + birthingBoost * 0.85;

        birthingSacLight.color.copy(sacLightBaseColor);
        if (isDroneMode) {
          birthingSacLight.color.lerp(droneTintColor, 0.55);
        } else if (smoothHeatGlow > 0.01) {
          birthingSacLight.color.lerp(sacWarmTint, smoothHeatGlow * 0.4);
        }
        birthingSacLight.intensity =
          0.22 +
          0.16 * sacPulseWave +
          (smoothBroodBoost + birthingBoost) * (1.2 + 0.45 * sacPulseWave);
        birthingSacLight.distance = (2.2 + (smoothBroodBoost + birthingBoost) * 1.5) * scale;
      }

      // Live Newborn Egg Emergence out of eggSocket (0.78..0.99 in 15s cycle; 0.40..0.74 in quick single-sac lay)
      const emergeStart = is15sBirthCycle ? 0.78 : 0.4;
      const emergeEnd = isBirthPreview ? 0.99 : is15sBirthCycle ? 0.95 : 0.74;
      const showNewborn =
        isBirthPreview
          ? birthCycle >= emergeStart && birthCycle < emergeEnd
          : isGivingBirthNow && birthCycle >= emergeStart && birthCycle < emergeEnd;
      if (showNewborn) {
        const eT = THREE.MathUtils.clamp((birthCycle - emergeStart) / (emergeEnd - emergeStart), 0, 1);
        const pushEase = eT * eT * (3 - 2 * eT);
        const dropY = isBirthPreview
          ? -0.02 - Math.sin(pushEase * Math.PI * 0.85) * 0.28 - Math.max(0, eT - 0.65) * 0.3
          : -0.02 - pushEase * 0.18;
        const emergeDist = isBirthPreview ? 0.04 + pushEase * 0.76 : 0.04 + pushEase * 0.4;
        const tailShrink = isBirthPreview && eT > 0.88 ? 1 - (eT - 0.88) / 0.12 : 1;
        const growth = (0.55 + Math.min(1, eT * 1.4) * 0.62) * Math.max(0.05, tailShrink);

        emergingNewbornGroup.visible = true;
        emergingNewbornGroup.position.set(-emergeDist, dropY, 0);
        emergingNewbornGroup.scale.setScalar(growth);
        emergingNewbornGroup.rotation.set(
          Math.sin(time * 20) * 0.08,
          Math.sin(time * 16) * 0.16,
          -0.28 + Math.min(0.28, eT * 0.45)
        );

        // Translucent live egg shell surrounds newborn while crowning, then stretches/cracks open once dropped in preview
        const previewCrack = isBirthPreview && eT > 0.72 ? (eT - 0.72) / 0.28 : 0;
        emergingEggShell.visible = previewCrack < 0.85;
        emergingEggMat.opacity = 0.48 * (1 - previewCrack * 0.85);
        emergingEggMat.emissiveIntensity = 0.7 + 0.6 * eT + 0.3 * Math.sin(time * 14);
        const shellPulse = 1 + Math.sin(time * 12) * 0.06 + previewCrack * 0.35;
        emergingEggShell.scale.set(1.32 * shellPulse, 0.92 * shellPulse, 0.92 * shellPulse);

        const wingSpread = Math.max(0, (eT - 0.35) / 0.65);
        for (const wp of newbornWingPivots) {
          wp.pivot.rotation.x =
            wp.side * (0.18 + wingSpread * 0.92 + Math.sin(time * 28) * 0.45 * wingSpread);
        }
        for (const lp of newbornLegPivots) {
          lp.pivot.rotation.z = Math.sin(time * 24 + lp.idx * 1.8 + lp.side) * (0.2 + wingSpread * 0.44);
        }

        birthVeilRing.visible = eT < 0.76;
        const veilFade = 1 + eT * 0.75;
        birthVeilRing.scale.setScalar(veilFade);
        birthVeilRing.position.set(-eT * 0.12, -eT * 0.04, 0);
      } else {
        emergingNewbornGroup.visible = false;
        birthVeilRing.visible = false;
      }

      // 2. Continuous idle breathing + crouch dip + gait bob + ventral abdomen clearance
      const breathWave = Math.sin(time * 2.35);
      const bob = Math.sin(effectiveGait * 2) * 0.05 * effectiveSpeedRatio * (1 - archCurve * 0.7);
      const sac2DepthMargin = dualSac ? (sac2Scale - 1) * 0.14 : 0;
      const sagGuard = Math.max(0, -posture * 0.22 + (abdCfg.broodSacDepth - 1) * 0.14 + sac2DepthMargin);
      bodyGroup.position.y = Math.max(
        0.54,
        baseHipHeight * 0.92 + sagGuard * 0.45 + bob - archCurve * 0.22 - birthContraction * 0.06 + breathWave * 0.014
      );

      for (let i = 0; i < ribMeshes.length; i++) {
        const ribBreath = 1 + breathWave * 0.055 + birthContraction * 0.08;
        ribMeshes[i].scale.set(1, ribBreath, ribBreath);
      }
      for (let i = 0; i < ribMembraneMeshes.length; i++) {
        const pulse = 1 + breathWave * 0.06 + birthContraction * 0.09;
        ribMembraneMeshes[i].scale.z = pulse;
      }
      for (let i = 0; i < broodEggMeshes.length; i++) {
        if (abdCfg.broodContents === 'hatching') {
          const wiggle = Math.sin(time * 9 + i * 1.7) * 0.14;
          broodEggMeshes[i].rotation.z = wiggle;
          const throb = 1 + Math.sin(time * 6 + i) * 0.12;
          broodEggMeshes[i].scale.set(1.25 * throb, 0.9 * throb, 0.9 * throb);
        } else {
          const throb = 1 + Math.sin(time * 2.4 + i) * 0.04;
          broodEggMeshes[i].scale.set(1.25 * throb, 0.9 * throb, 0.9 * throb);
        }
      }

      // 3. Spring-damped turn bend across spine, mid-body, neck, head & multi-joint tail
      const currHeading = headingAngle ?? -root.rotation.y;
      if (!headingInitialized) {
        prevHeading = currHeading;
        headingInitialized = true;
      }
      let dHeading = currHeading - prevHeading;
      while (dHeading > Math.PI) dHeading -= Math.PI * 2;
      while (dHeading < -Math.PI) dHeading += Math.PI * 2;
      prevHeading = currHeading;

      const targetTurnBend = THREE.MathUtils.clamp(dHeading / safeDt, -5, 5) * 0.09;
      turnBend = THREE.MathUtils.damp(turnBend, targetTurnBend, 8, safeDt);

      abdomenGroup.rotation.z = posture * 0.85 + breathWave * 0.022 - archCurve * 0.24 - birthContraction * 0.05;
      for (let i = 0; i < spinePivots.length; i++) {
        const t = i / Math.max(1, spinePivots.length - 1);
        spinePivots[i].rotation.y = turnBend * (0.28 + t * 0.42);
        if (i === spinePivots.length - 1) {
          spinePivots[i].rotation.z = archCurve * 0.52 + birthContraction * 0.1;
        } else {
          spinePivots[i].rotation.z = -archCurve * 0.06;
        }
      }

      midBodyPivot.rotation.y = -turnBend * 0.35;
      midBodyPivot.rotation.z = breathWave * 0.025 + archCurve * 0.08 + birthContraction * 0.04;
      neckPivot.rotation.y = -turnBend * 0.32;
      headGroup.rotation.y = Math.sin(time * 1.4) * 0.07 - turnBend * 0.55;
      headGroup.rotation.z = archCurve * 0.16 + birthContraction * 0.08 + (isSpittingAcid ? 0.12 : 0);

      // Neck Fin Frill deployment angle morph + subtle flutter
      const finDeploy =
        faceCfg.finAngle * 1.05 +
        (isBreathing || isSpittingAcid || previewAnim === 'maw_bloom' ? 0.28 : 0) +
        (isBirthPreview ? archCurve * 0.32 + birthContraction * 0.15 : 0);
      for (const fp of finPivots) {
        fp.pivot.rotation.y = fp.side * -(0.18 + finDeploy * 0.92 + Math.sin(time * 3.1) * 0.05);
      }

      // Demogorgon 5-Petal Radial Maw Morph Target (0 = closed, 0.45 = splayed, 1 = fully open)
      const effectiveMaw = isSpittingAcid ? 1.0 : isBreathing ? Math.max(0.88, mawOverride) : mawOverride;
      const petalSpreadAngle = 0.06 + effectiveMaw * 1.12;
      for (let p = 0; p < mawPetalPivots.length; p++) {
        mawPetalPivots[p].rotation.z = -petalSpreadAngle + Math.sin(time * 3.4 + p) * 0.025;
      }

      if (isSpittingAcid) {
        glowMat.color.set('#a3e635');
        glowMat.emissive.set('#84cc16');
        glowMat.emissiveIntensity = 2.4;
      } else {
        glowMat.color.set(glowHex);
        glowMat.emissive.set(glowHex);
        glowMat.emissiveIntensity = 1.15;
      }

      // Short Arms subtle grasping articulation on Added Mid-Body
      for (const sa of shortArmPairs) {
        sa.shoulder.rotation.y = sa.side * (0.2 + Math.sin(time * 3.5) * 0.12);
        sa.forearm.rotation.z = 0.15 + Math.sin(time * 4.2 + sa.side) * 0.14;
      }

      // Multi-joint parent-child tail spring-damped whip wave (+ Tail Mace Slam + Birth Clearance Lift)
      const swayAmp = (0.14 + effectiveSpeedRatio * 0.12) * (1 + tailCfg.dramaticExtension * 0.25);
      for (let i = 0; i < tailPivots.length; i++) {
        const target =
          Math.sin(tailPhase - i * 0.65) * swayAmp +
          turnBend * (0.48 + i * 0.12) +
          tailSlamWave * (0.28 + i * 0.06);
        const stiffness = 64 - Math.min(36, i * 4);
        const damping = 10.5;
        const force = (target - tailYaw[i]) * stiffness - tailYawVel[i] * damping;
        tailYawVel[i] += force * safeDt;
        tailYaw[i] += tailYawVel[i] * safeDt;
        tailPivots[i].rotation.y = tailYaw[i];
        tailPivots[i].rotation.z =
          Math.cos(tailPhase * 0.75 - i * 0.45) * 0.05 +
          (i === 0 ? -archCurve * (isGivingBirthNow ? 0.52 : 0.35) - birthContraction * 0.1 : 0.03) +
          Math.max(0, tailSlamWave) * 0.08;
      }

      // Raptorial Forelimb / Slash animation
      if (slashTimer > 0) {
        const swing = Math.sin((1 - slashTimer / 0.18) * Math.PI);
        if (slashDir >= 0) {
          rightArmHandle.shoulder.rotation.y = swing * 1.1;
          rightArmHandle.shoulder.rotation.z = swing * 0.45;
          rightArmHandle.elbow.rotation.z = swing * 0.4;
          leftArmHandle.shoulder.rotation.y = 0;
        } else {
          leftArmHandle.shoulder.rotation.y = -swing * 1.1;
          leftArmHandle.shoulder.rotation.z = swing * 0.45;
          leftArmHandle.elbow.rotation.z = swing * 0.4;
          rightArmHandle.shoulder.rotation.y = 0;
        }
      } else {
        leftArmHandle.shoulder.rotation.y = Math.sin(effectiveGait) * 0.22 * effectiveSpeedRatio;
        rightArmHandle.shoulder.rotation.y = -Math.sin(effectiveGait) * 0.22 * effectiveSpeedRatio;
        leftArmHandle.shoulder.rotation.z = archCurve * 0.22;
        rightArmHandle.shoulder.rotation.z = archCurve * 0.22;
        leftArmHandle.elbow.rotation.z = Math.sin(time * 2.2) * 0.06;
        rightArmHandle.elbow.rotation.z = -Math.sin(time * 2.2) * 0.06;
      }

      // Spider-Like Mid-Limbs Arachnid Wave IK
      for (let i = 0; i < spiderLimbs.length; i++) {
        const sp = spiderLimbs[i];
        const wave = Math.sin(effectiveGait * 1.2 + sp.phaseOffset);
        const lift = Math.max(0, Math.cos(effectiveGait * 1.2 + sp.phaseOffset));
        sp.coxaPivot.rotation.y = sp.baseYaw + wave * 0.28 * (0.18 + effectiveSpeedRatio * 0.82);
        sp.femurPivot.rotation.x =
          sp.side * -(0.32 + spArtic * 0.44 + lift * 0.26 * (0.15 + effectiveSpeedRatio * 0.85));
        sp.tibiaPivot.rotation.x = sp.side * (0.55 + spArtic * 0.5 - lift * 0.15);
      }

      // 4. Analytical Ground-Raycast IK for Digitigrade / Plantigrade Hind Legs
      const useWorldIK = !treadmillMode && Boolean(worldPos) && Boolean(groundHeightAt);
      const yaw = root.rotation.y;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      _ikRootFwd.set(cosY, 0, -sinY);
      _ikRootRight.set(sinY, 0, cosY);

      if (useWorldIK && worldPos && groundHeightAt) {
        const probeD = 0.95 * scale;
        const hAhead = groundHeightAt(worldPos.x + _ikRootFwd.x * probeD, worldPos.z + _ikRootFwd.z * probeD);
        const hBehind = groundHeightAt(worldPos.x - _ikRootFwd.x * probeD, worldPos.z - _ikRootFwd.z * probeD);
        const targetSlopePitch = THREE.MathUtils.clamp(Math.atan2(hAhead - hBehind, probeD * 2), -0.45, 0.45);
        slopePitch = THREE.MathUtils.damp(slopePitch, targetSlopePitch, 10, safeDt);
      } else {
        slopePitch = THREE.MathUtils.damp(slopePitch, 0, 10, safeDt);
      }
      bodyGroup.rotation.z = slopePitch;

      const strideLimit = 0.62 * scale;
      const stepHeight = (0.24 + effectiveSpeedRatio * 0.14) * scale;
      const rootX = worldPos ? worldPos.x : root.position.x;
      const rootY = worldPos ? worldPos.y : root.position.y;
      const rootZ = worldPos ? worldPos.z : root.position.z;

      for (let i = 0; i < ikLegs.length; i++) {
        const leg = ikLegs[i];
        const braceExtraZ = leg.isHind ? archCurve * leg.side * 0.24 : 0;
        const idealLocalX = leg.restOutX;
        const idealLocalZ = leg.restOutZ + braceExtraZ;

        if (useWorldIK && worldPos && groundHeightAt) {
          const lead = effectiveSpeedRatio * 0.28 * scale;
          const wx = rootX + _ikRootFwd.x * (idealLocalX * scale + lead) + _ikRootRight.x * (idealLocalZ * scale);
          const wz = rootZ + _ikRootFwd.z * (idealLocalX * scale + lead) + _ikRootRight.z * (idealLocalZ * scale);
          const gy = groundHeightAt(wx, wz);
          _ikIdealWorld.set(wx, gy, wz);

          if (!leg.initialized || leg.plantedWorld.distanceToSquared(_ikIdealWorld) > 9.0) {
            leg.plantedWorld.copy(_ikIdealWorld);
            leg.stepStartWorld.copy(_ikIdealWorld);
            leg.stepTargetWorld.copy(_ikIdealWorld);
            leg.isStepping = false;
            leg.stepProgress = 0;
            leg.initialized = true;
          }

          const gaitWave = Math.sin(effectiveGait + leg.phaseOffset);
          const drift = leg.plantedWorld.distanceTo(_ikIdealWorld);
          if (
            !leg.isStepping &&
            (drift > strideLimit || (effectiveSpeedRatio > 0.08 && gaitWave > 0.55 && drift > 0.12 * scale))
          ) {
            leg.isStepping = true;
            leg.stepProgress = 0;
            leg.stepStartWorld.copy(leg.plantedWorld);
            leg.stepTargetWorld.copy(_ikIdealWorld);
          }

          if (leg.isStepping) {
            leg.stepProgress = Math.min(1, leg.stepProgress + safeDt * (4.8 + effectiveSpeedRatio * 5.2));
            const t = leg.stepProgress;
            _ikFootWorld.lerpVectors(leg.stepStartWorld, leg.stepTargetWorld, t);
            _ikFootWorld.y += Math.sin(t * Math.PI) * stepHeight;
            if (leg.stepProgress >= 1) {
              leg.isStepping = false;
              leg.plantedWorld.copy(leg.stepTargetWorld);
            }
          } else {
            leg.plantedWorld.y = groundHeightAt(leg.plantedWorld.x, leg.plantedWorld.z);
            _ikFootWorld.copy(leg.plantedWorld);
          }

          const hipSlopeShiftY = Math.sin(slopePitch) * leg.hipLocalX * scale;
          const hipBaseY = rootY + bodyGroup.position.y * scale - 0.08 * scale + hipSlopeShiftY;
          _ikHipWorld.set(
            rootX + _ikRootFwd.x * (leg.hipLocalX * scale) + _ikRootRight.x * (leg.hipLocalZ * scale),
            hipBaseY,
            rootZ + _ikRootFwd.z * (leg.hipLocalX * scale) + _ikRootRight.z * (leg.hipLocalZ * scale)
          );
          _ikRel.subVectors(_ikFootWorld, _ikHipWorld);
          _ikInvQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -yaw);
          _ikRel.applyQuaternion(_ikInvQuat).divideScalar(scale);
        } else {
          const cycle = effectiveGait + leg.phaseOffset;
          const swing = Math.sin(cycle) * 0.26 * (0.15 + effectiveSpeedRatio * 0.85);
          const lift = Math.max(0, Math.cos(cycle)) * 0.18 * effectiveSpeedRatio;
          const hipYLocal = bodyGroup.position.y - 0.08;
          _ikRel.set(idealLocalX - leg.hipLocalX + swing, -hipYLocal + lift, idealLocalZ - leg.hipLocalZ);
        }

        const effectiveL2 = leg.isDigitigrade ? leg.tibiaLen * 0.94 : leg.tibiaLen;
        const dx = _ikRel.x;
        const dy = _ikRel.y;
        const dz = _ikRel.z;
        const horiz = Math.hypot(dx, dz);
        const reach = THREE.MathUtils.clamp(
          Math.hypot(horiz, dy),
          Math.abs(effectiveL2 - leg.femurLen) + 0.08,
          leg.femurLen + effectiveL2 - 0.03
        );

        const L1 = leg.femurLen;
        const L2 = effectiveL2;
        const cosKnee = THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - reach * reach) / (2 * L1 * L2), -0.98, 0.98);
        const kneeInterior = Math.acos(cosKnee);
        const cosAlpha = THREE.MathUtils.clamp((L1 * L1 + reach * reach - L2 * L2) / (2 * L1 * reach), -0.98, 0.98);
        const alpha = Math.acos(cosAlpha);

        const targetPitchFromDown = Math.atan2(horiz, -dy);
        const femurPitch = targetPitchFromDown + alpha * 0.88;
        const outYaw = Math.atan2(dx, dz);

        leg.hipPivot.rotation.set(-femurPitch, outYaw, -slopePitch, 'YXZ');
        leg.kneePivot.rotation.set(Math.PI - kneeInterior, 0, 0);
        if (leg.hockPivot) {
          leg.hockPivot.rotation.set(0.18 * Math.sin(effectiveGait + leg.phaseOffset), 0, 0);
        }
      }

      // 5. Blue IK Rigging Guide Lines & Joint Circles Overlay (Preview Mode)
      rigLines.visible = showRigGuides;
      rigPoints.visible = showRigGuides;
      if (showRigGuides) {
        root.updateMatrixWorld(true);
        _rigInvRoot.copy(root.matrixWorld).invert();
        const attr = rigGeo.attributes.position as THREE.BufferAttribute;
        for (let r = 0; r < rigPairs.length; r++) {
          const [a, b] = rigPairs[r];
          a.getWorldPosition(_rigWorldA).applyMatrix4(_rigInvRoot);
          b.getWorldPosition(_rigWorldB).applyMatrix4(_rigInvRoot);
          attr.setXYZ(r * 2, _rigWorldA.x, _rigWorldA.y, _rigWorldA.z);
          attr.setXYZ(r * 2 + 1, _rigWorldB.x, _rigWorldB.y, _rigWorldB.z);
        }
        attr.needsUpdate = true;

        const jAttr = rigJointGeo.attributes.position as THREE.BufferAttribute;
        for (let j = 0; j < rigJointNodes.length; j++) {
          rigJointNodes[j].getWorldPosition(_rigWorldA).applyMatrix4(_rigInvRoot);
          jAttr.setXYZ(j, _rigWorldA.x, _rigWorldA.y, _rigWorldA.z);
        }
        jAttr.needsUpdate = true;
      }

      if (hitFlash > 0) {
        chitinMat.emissive.set('#ffffff');
        chitinMat.emissiveIntensity = 0.55;
      } else {
        chitinMat.emissive.set('#000000');
        chitinMat.emissiveIntensity = 0;
      }
    },
    dispose: () => {
      disposeObject3D(root);
    },
  };
}

export interface FirstPersonRig {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  jawGroup: THREE.Group;
  animate: (opts: {
    time: number;
    gaitPhase: number;
    speedRatio: number;
    isSprinting: boolean;
    isClimbing: boolean;
    slashTimer: number;
    slashDir: number;
    isBreathing: boolean;
    isSpittingAcid?: boolean;
    eggLayProgress?: number;
    sacTransferStage?: 'idle' | 'transferring' | 'birthing';
  }) => void;
  dispose: () => void;
}

/**
 * First-person predator forelimbs + jaw rig attached to camera (local -Z is forward).
 * Reflects Raptorial 2-finger forelimbs vs legacy claw styles and Demogorgon petal jaw cues.
 */
export function buildFirstPersonRig(
  appearance: CharacterAppearance,
  evolution: EvolutionState,
  textures?: SharedTextures
): FirstPersonRig {
  const form = resolveEvolvedForm(evolution);
  const baseCarapace = new THREE.Color(
    form === 'stalker_arachnid' ? '#171321' : appearance.carapaceColor
  ).lerp(new THREE.Color('#22282d'), 0.22);
  const accentHex = form === 'pyre_maw' ? '#ea7c2a' : appearance.accentColor;
  const glowHex = form === 'pyre_maw' ? '#f5b942' : appearance.glowColor;

  const armMat = new THREE.MeshStandardMaterial({
    color: baseCarapace,
    map: textures?.chitin ?? null,
    normalMap: textures?.chitinNormal ?? null,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures?.chitinRough ?? null,
    roughness: form === 'stalker_arachnid' ? 0.92 : 1.0,
    metalness: 0.08,
    vertexColors: true,
  });
  const fleshMat = new THREE.MeshStandardMaterial({
    color: baseCarapace.clone().lerp(new THREE.Color('#5c272f'), 0.56),
    map: textures?.flesh ?? null,
    normalMap: textures?.fleshNormal ?? null,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 1.0,
    metalness: 0.02,
    vertexColors: true,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex).lerp(new THREE.Color('#4a4035'), 0.45),
    emissive: form === 'pyre_maw' ? '#c2410c' : '#000000',
    emissiveIntensity: form === 'pyre_maw' ? 0.55 : 0,
    map: textures?.bone ?? null,
    normalMap: textures?.boneNormal ?? null,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures?.boneRough ?? null,
    roughness: 1.0,
    metalness: 0.04,
    vertexColors: true,
  });
  const emberMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });

  const root = new THREE.Group();
  const isRaptorial = appearance.limbs.forelimbType === 'raptorial_2finger';

  const makeFPArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.42, -0.34, -0.52);

    const forearm = new THREE.Mesh(
      createTaperedLimbGeo(0.44, form === 'brood_matriarch' ? 0.092 : 0.072, 0.045, 0.04, side * 0.03, 9, 8),
      armMat
    );
    forearm.rotation.x = Math.PI * 0.48;
    forearm.rotation.z = side * -0.22;
    forearm.position.set(side * -0.02, 0.01, 0.08);
    pivot.add(forearm);

    const wristCollar = new THREE.Mesh(createSocketCollarGeo(0.052, 0.045), armMat);
    wristCollar.rotation.x = -Math.PI * 0.5;
    wristCollar.position.set(side * -0.08, 0.02, -0.33);
    pivot.add(wristCollar);

    const wristJoint = new THREE.Mesh(
      applyCavityAO(new THREE.SphereGeometry(0.052, 8, 6), (_x, y) => 0.58 + 0.42 * Math.max(0, y / 0.052)),
      fleshMat
    );
    wristJoint.position.set(side * -0.08, 0.02, -0.34);
    pivot.add(wristJoint);

    if (form === 'brood_matriarch' || appearance.features.shoulderPlates) {
      const gauntlet = new THREE.Mesh(
        applyCavityAO(new THREE.DodecahedronGeometry(0.11, 0), (_x, y) => 0.6 + 0.4 * Math.max(0, y / 0.11)),
        armMat
      );
      gauntlet.scale.set(0.9, 0.8, 1.4);
      gauntlet.position.set(side * -0.09, 0.08, -0.22);
      pivot.add(gauntlet);
      for (let s = 0; s < 2; s++) {
        const spike = new THREE.Mesh(createCurvedClawGeo(0.145, 0.026, 0.45, 5, 4), clawMat);
        spike.rotation.x = -0.35;
        spike.position.set(side * -0.09, 0.11, -0.14 - s * 0.11);
        pivot.add(spike);
      }
    }

    if (form === 'pyre_maw') {
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.28), emberMat);
      vein.position.set(side * -0.08, 0.075, -0.2);
      pivot.add(vein);
    }

    // Curved 2-Finger Raptorial claws vs legacy 3-talon
    const clawCount = isRaptorial || appearance.clawStyle === 'scythe' ? 2 : 3;
    for (let c = 0; c < clawCount; c++) {
      const offset = (c - (clawCount - 1) * 0.5) * (isRaptorial ? 0.075 : 0.055);
      const len = isRaptorial ? 0.34 : appearance.clawStyle === 'scythe' ? 0.36 : appearance.clawStyle === 'crusher' ? 0.24 : 0.29;
      const rad = isRaptorial ? 0.024 : appearance.clawStyle === 'crusher' ? 0.028 : 0.018;
      const talon = new THREE.Mesh(createCurvedClawGeo(len, rad, 0.54, 7, 5), clawMat);
      talon.rotation.x = isRaptorial ? -Math.PI * 0.54 : -Math.PI * 0.44;
      talon.rotation.z = side * 0.18;
      talon.position.set(side * -0.09 + offset, 0.02, -0.34);
      pivot.add(talon);
    }

    if (form === 'stalker_arachnid' || appearance.torso.spiderLimbsCount >= 6) {
      const spiderLeg = new THREE.Mesh(createCurvedClawGeo(0.54, 0.022, 0.34, 7, 5), clawMat);
      spiderLeg.rotation.x = -Math.PI * 0.38;
      spiderLeg.rotation.z = side * 0.65;
      spiderLeg.position.set(side * 0.14, 0.02, -0.12);
      pivot.add(spiderLeg);
    }

    return pivot;
  };

  const leftArm = makeFPArm(-1);
  const rightArm = makeFPArm(1);
  root.add(leftArm, rightArm);

  // Bottom-center Demogorgon lower-petal / mandible rim for Thermal Breath eruption
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.36, -0.45);
  root.add(jawGroup);

  for (const side of [-1, 0, 1]) {
    const jawFang = new THREE.Mesh(createCurvedClawGeo(0.18, 0.028, 0.48, 5, 4), clawMat);
    jawFang.rotation.x = -Math.PI * 0.36;
    jawFang.rotation.z = side * -0.22;
    jawFang.position.set(side * 0.075, side === 0 ? -0.02 : 0.0, 0.01);
    jawGroup.add(jawFang);
  }
  const throatGlow = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), emberMat);
  throatGlow.position.set(0, -0.01, -0.04);
  jawGroup.add(throatGlow);

  return {
    root,
    leftArm,
    rightArm,
    jawGroup,
    animate: ({
      time,
      gaitPhase,
      speedRatio,
      isSprinting,
      isClimbing,
      slashTimer,
      slashDir,
      isBreathing,
      isSpittingAcid = false,
      eggLayProgress = 0,
      sacTransferStage = 'idle',
    }) => {
      const brace = eggLayProgress > 0 && eggLayProgress < 1 ? Math.sin(eggLayProgress * Math.PI) : 0;
      const bobAmp = (isSprinting ? 0.036 : 0.022) * speedRatio + 0.004;
      const bobFreq = isSprinting ? 2.5 : 2.0;
      const bobY = Math.sin(gaitPhase * bobFreq) * bobAmp;
      const bobX = Math.cos(gaitPhase * bobFreq * 0.5) * bobAmp * 0.7;
      const climbPitch = (isClimbing ? 0.35 : 0) - brace * 0.16;

      leftArm.position.set(-0.42 + bobX - brace * 0.06, -0.34 + bobY - brace * 0.05, -0.52);
      rightArm.position.set(0.42 - bobX + brace * 0.06, -0.34 - bobY * 0.7 - brace * 0.05, -0.52);

      if (slashTimer > 0) {
        const prog = 1 - slashTimer / 0.18;
        const lunge = Math.sin(prog * Math.PI);
        if (slashDir >= 0) {
          rightArm.position.z = -0.52 - lunge * 0.28;
          rightArm.position.x = 0.42 - lunge * 0.28;
          rightArm.rotation.set(lunge * 0.55, lunge * 0.45, lunge * 0.6);
          leftArm.rotation.set(climbPitch, 0, 0);
        } else {
          leftArm.position.z = -0.52 - lunge * 0.28;
          leftArm.position.x = -0.42 + lunge * 0.28;
          leftArm.rotation.set(lunge * 0.55, -lunge * 0.45, -lunge * 0.6);
          rightArm.rotation.set(climbPitch, 0, 0);
        }
      } else {
        const idleSway = Math.sin(time * 2.1) * 0.025;
        leftArm.rotation.set(climbPitch + idleSway, 0, 0);
        rightArm.rotation.set(climbPitch - idleSway, 0, 0);
      }

      const mawOpen = isBreathing || isSpittingAcid;
      jawGroup.position.y = mawOpen ? -0.3 : -0.41;
      jawGroup.rotation.x = isSpittingAcid
        ? -0.36 + Math.sin(time * 32) * 0.06
        : isBreathing
          ? -0.28 + Math.sin(time * 24) * 0.04
          : 0.15;
      if (isSpittingAcid) {
        emberMat.color.set('#a3e635');
        emberMat.emissive.set('#84cc16');
        emberMat.emissiveIntensity = 2.4;
      } else if (sacTransferStage !== 'idle') {
        const sacPulse = 1.45 + 0.55 * Math.sin(time * 10);
        emberMat.color.set(sacTransferStage === 'birthing' ? '#a5f3fc' : glowHex);
        emberMat.emissive.set(sacTransferStage === 'birthing' ? '#67e8f9' : glowHex);
        emberMat.emissiveIntensity = sacPulse;
      } else {
        emberMat.color.set(glowHex);
        emberMat.emissive.set(glowHex);
        emberMat.emissiveIntensity = 1.35;
      }
    },
    dispose: () => {
      disposeObject3D(root);
    },
  };
}

export interface Tree3DHandle {
  root: THREE.Group;
  trunkPivot: THREE.Group;
  stumpGroup: THREE.Group;
  canopyGroup: THREE.Group;
  trunkMat: THREE.MeshStandardMaterial;
  canopyMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function buildTree3D(
  radiusMeters: number,
  heightMeters: number,
  variant: number,
  textures: SharedTextures
): Tree3DHandle {
  const root = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: variant === 1 ? '#5c3c27' : '#4a3121',
    map: textures.bark,
    bumpMap: textures.barkBump,
    bumpScale: 0.055,
    roughnessMap: textures.barkRough,
    roughness: 0.9,
    metalness: 0.04,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: variant === 2 ? '#236b3d' : variant === 1 ? '#1e5c35' : '#2d7a46',
    map: textures.foliage,
    roughnessMap: textures.foliageRough,
    roughness: 0.76,
    metalness: 0.02,
  });

  const stumpGroup = new THREE.Group();
  // Embedded below-grade root skirt keeps tree trunks grounded cleanly even on steep slopes
  const stumpMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusMeters * 0.42, radiusMeters * 0.64, 1.08, 8),
    trunkMat
  );
  stumpMesh.position.y = 0.21;
  stumpMesh.castShadow = true;
  stumpMesh.receiveShadow = true;
  stumpGroup.add(stumpMesh);

  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2 + 0.3;
    const buttress = new THREE.Mesh(
      new THREE.ConeGeometry(radiusMeters * 0.26, 1.25, 5),
      trunkMat
    );
    buttress.position.set(Math.cos(a) * radiusMeters * 0.46, 0.2, Math.sin(a) * radiusMeters * 0.46);
    buttress.rotation.z = -Math.cos(a) * 0.42;
    buttress.rotation.x = Math.sin(a) * 0.42;
    buttress.castShadow = true;
    buttress.receiveShadow = true;
    stumpGroup.add(buttress);
  }
  root.add(stumpGroup);

  const trunkPivot = new THREE.Group();
  trunkPivot.position.y = 0.5;
  root.add(trunkPivot);

  const upperH = Math.max(2.6, heightMeters - 0.5);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusMeters * 0.24, radiusMeters * 0.42, upperH, 8),
    trunkMat
  );
  trunk.position.y = upperH * 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  trunkPivot.add(trunk);

  const canopyGroup = new THREE.Group();
  canopyGroup.position.y = upperH * 0.88;
  trunkPivot.add(canopyGroup);

  const crownR = radiusMeters * 1.55;
  const tiers = [
    { y: 0, s: 1.0, dx: 0, dz: 0 },
    { y: crownR * 0.52, s: 0.76, dx: crownR * 0.32, dz: -crownR * 0.2 },
    { y: crownR * 0.92, s: 0.58, dx: -crownR * 0.22, dz: crownR * 0.24 },
  ];
  for (const tier of tiers) {
    const dome = new THREE.Mesh(new THREE.DodecahedronGeometry(crownR * tier.s, 1), canopyMat);
    dome.scale.set(1.15, 0.74, 1.15);
    dome.position.set(tier.dx, tier.y, tier.dz);
    dome.castShadow = true;
    dome.receiveShadow = true;
    canopyGroup.add(dome);
  }

  return {
    root,
    trunkPivot,
    stumpGroup,
    canopyGroup,
    trunkMat,
    canopyMat,
    dispose: () => {
      disposeObject3D(root);
    },
  };
}

export function buildProp3D(
  kind: PropKind,
  radiusMeters: number,
  heightMeters: number,
  variant: number,
  textures: SharedTextures
): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'boulder') {
    const rockMat = new THREE.MeshStandardMaterial({
      color: variant === 1 ? '#57626b' : '#4a545d',
      bumpMap: textures.rockBump,
      bumpScale: 0.06,
      roughnessMap: textures.rockRough,
      roughness: 0.92,
      metalness: 0.06,
    });
    const main = new THREE.Mesh(new THREE.DodecahedronGeometry(radiusMeters * 0.92, 0), rockMat);
    main.scale.set(1.08, 0.78, 0.96);
    main.position.y = radiusMeters * 0.55;
    main.castShadow = true;
    main.receiveShadow = true;
    group.add(main);
    const sub = new THREE.Mesh(new THREE.DodecahedronGeometry(radiusMeters * 0.55, 0), rockMat);
    sub.position.set(radiusMeters * 0.45, radiusMeters * 0.32, radiusMeters * 0.25);
    sub.castShadow = true;
    sub.receiveShadow = true;
    group.add(sub);
    const mossMat = new THREE.MeshStandardMaterial({
      color: '#3b6d41',
      map: textures.foliage,
      roughnessMap: textures.foliageRough,
      roughness: 0.88,
    });
    const moss = new THREE.Mesh(new THREE.SphereGeometry(radiusMeters * 0.48, 8, 6), mossMat);
    moss.scale.set(1.2, 0.3, 1.0);
    moss.position.set(-radiusMeters * 0.1, radiusMeters * 0.95, 0);
    moss.receiveShadow = true;
    group.add(moss);
  } else if (kind === 'crate') {
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#9c6631',
      map: textures.bark,
      bumpMap: textures.barkBump,
      bumpScale: 0.04,
      roughnessMap: textures.barkRough,
      roughness: 0.78,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#5b3919', roughness: 0.85, metalness: 0.15 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(radiusMeters * 1.45, heightMeters + 0.24, radiusMeters * 1.45), woodMat);
    box.position.y = heightMeters * 0.5 - 0.12;
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);
    const band = new THREE.Mesh(new THREE.BoxGeometry(radiusMeters * 1.52, heightMeters * 0.18, radiusMeters * 1.52), trimMat);
    band.position.y = heightMeters * 0.5;
    group.add(band);
  } else if (kind === 'barricade') {
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#855327',
      map: textures.bark,
      bumpMap: textures.barkBump,
      bumpScale: 0.04,
      roughness: 0.84,
    });
    for (let i = -1; i <= 1; i++) {
      const stake = new THREE.Mesh(new THREE.ConeGeometry(0.16, heightMeters * 1.4, 6), woodMat);
      stake.position.set(i * radiusMeters * 0.55, heightMeters * 0.45, 0);
      stake.rotation.x = 0.24;
      stake.castShadow = true;
      group.add(stake);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(radiusMeters * 1.85, 0.22, 0.24), woodMat);
    cross.position.y = heightMeters * 0.45;
    group.add(cross);
  } else if (kind === 'outpost') {
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#784c28',
      map: textures.bark,
      bumpMap: textures.barkBump,
      bumpScale: 0.045,
      roughness: 0.82,
    });
    const stonePlinthMat = new THREE.MeshStandardMaterial({
      color: '#46504b',
      bumpMap: textures.rockBump,
      bumpScale: 0.05,
      roughnessMap: textures.rockRough,
      roughness: 0.9,
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughnessMap: textures.rockRough, roughness: 0.72 });
    const lampMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 1.5 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(radiusMeters * 1.72, 0.45, radiusMeters * 1.72), stonePlinthMat);
    plinth.position.y = -0.15;
    plinth.receiveShadow = true;
    group.add(plinth);
    const base = new THREE.Mesh(new THREE.BoxGeometry(radiusMeters * 1.6, heightMeters * 0.72, radiusMeters * 1.6), woodMat);
    base.position.y = heightMeters * 0.36;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(radiusMeters * 1.35, heightMeters * 0.55, 4), roofMat);
    roof.rotation.y = Math.PI * 0.25;
    roof.position.y = heightMeters * 0.92;
    roof.castShadow = true;
    group.add(roof);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), lampMat);
    lantern.position.set(0, heightMeters * 0.58, radiusMeters * 0.84);
    group.add(lantern);
  } else if (kind === 'altar') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#4c5f58',
      bumpMap: textures.rockBump,
      bumpScale: 0.05,
      roughnessMap: textures.rockRough,
      roughness: 0.82,
      metalness: 0.12,
    });
    const runeMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 1.8 });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(radiusMeters * 0.85, radiusMeters * 1.08, 0.86, 6), stoneMat);
    plinth.position.y = 0.08;
    plinth.receiveShadow = true;
    group.add(plinth);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(radiusMeters * 0.38, radiusMeters * 0.48, heightMeters, 6), stoneMat);
    pillar.position.y = heightMeters * 0.5 + 0.3;
    pillar.castShadow = true;
    group.add(pillar);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), runeMat);
    core.position.y = heightMeters + 0.72;
    group.add(core);
  } else if (kind === 'ice_patch') {
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#93d5eb',
      emissive: '#0c4a6e',
      emissiveIntensity: 0.22,
      bumpMap: textures.rockBump,
      bumpScale: 0.02,
      roughness: 0.1,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.85,
    });
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(radiusMeters, radiusMeters * 1.04, 0.12, 12), iceMat);
    slab.position.y = 0.06;
    slab.receiveShadow = true;
    group.add(slab);
    for (let i = 0; i < 3; i++) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.68, 5), iceMat);
      shard.position.set((i - 1) * radiusMeters * 0.45, 0.32, (i % 2 === 0 ? 1 : -1) * 0.28);
      shard.rotation.z = (i - 1) * 0.25;
      group.add(shard);
    }
  } else if (kind === 'acid_pool') {
    const acidMat = new THREE.MeshPhysicalMaterial({
      color: '#84cc16',
      emissive: '#4d7c0f',
      emissiveIntensity: 0.95,
      bumpMap: textures.fleshBump,
      bumpScale: 0.025,
      roughness: 0.12,
      clearcoat: 0.95,
      clearcoatRoughness: 0.05,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#363b2d',
      bumpMap: textures.rockBump,
      bumpScale: 0.04,
      roughnessMap: textures.rockRough,
      roughness: 0.9,
    });
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(radiusMeters * 0.9, radiusMeters * 0.9, 0.1, 16), acidMat);
    pool.position.y = 0.05;
    pool.receiveShadow = true;
    group.add(pool);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radiusMeters * 0.92, 0.18, 6, 16), rimMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.08;
    group.add(rim);
  } else if (kind === 'crystal_cluster') {
    const baseRockMat = new THREE.MeshStandardMaterial({
      color: '#2b3242',
      bumpMap: textures.rockBump,
      bumpScale: 0.05,
      roughness: 0.9,
    });
    const crystalColor = variant === 1 ? '#38bdf8' : variant === 2 ? '#e879f9' : '#a855f7';
    const crystalEmissive = variant === 1 ? '#0284c7' : variant === 2 ? '#a21caf' : '#7e22ce';
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: crystalColor,
      emissive: crystalEmissive,
      emissiveIntensity: 0.88,
      roughness: 0.16,
      metalness: 0.12,
      clearcoat: 0.9,
    });
    const plinth = new THREE.Mesh(new THREE.DodecahedronGeometry(radiusMeters * 0.72, 0), baseRockMat);
    plinth.scale.set(1.15, 0.45, 1.05);
    plinth.position.y = 0.18;
    group.add(plinth);
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2 + variant * 0.4;
      const h = (s === 0 ? 1.15 : 0.68 + (s % 3) * 0.22) * heightMeters;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.18 + (s === 0 ? 0.1 : 0), h, 6), crystalMat);
      spire.position.set(
        s === 0 ? 0 : Math.cos(a) * radiusMeters * 0.34,
        h * 0.48,
        s === 0 ? 0 : Math.sin(a) * radiusMeters * 0.34
      );
      spire.rotation.z = s === 0 ? 0.08 : -Math.cos(a) * 0.38;
      spire.rotation.x = s === 0 ? -0.05 : Math.sin(a) * 0.38;
      group.add(spire);
    }
  } else if (kind === 'geothermal_vent') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#2c2224',
      bumpMap: textures.rockBump,
      bumpScale: 0.06,
      roughness: 0.94,
    });
    const magmaMat = new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#ea580c',
      emissiveIntensity: 1.9,
      roughness: 0.25,
    });
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusMeters * 0.56, radiusMeters * 1.05, 0.95, 10, 1, false),
      stoneMat
    );
    cone.position.y = 0.35;
    cone.receiveShadow = true;
    group.add(cone);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(radiusMeters * 0.46, radiusMeters * 0.46, 0.18, 12), magmaMat);
    core.position.y = 0.78;
    group.add(core);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radiusMeters * 0.54, 0.16, 6, 12), stoneMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.84;
    group.add(rim);
  } else if (kind === 'fungal_cluster') {
    const stalkMat = new THREE.MeshStandardMaterial({ color: '#8ba8a2', roughness: 0.78 });
    const capColor = variant === 1 ? '#2dd4bf' : variant === 2 ? '#34d399' : '#38bdf8';
    const capMat = new THREE.MeshStandardMaterial({
      color: capColor,
      emissive: capColor,
      emissiveIntensity: 0.75,
      roughness: 0.42,
    });
    for (let m = 0; m < 4; m++) {
      const a = (m / 4) * Math.PI * 2 + 0.3;
      const dist = m === 0 ? 0 : radiusMeters * 0.45;
      const h = m === 0 ? heightMeters * 0.88 : heightMeters * (0.45 + (m % 2) * 0.22);
      const rCap = m === 0 ? 0.55 : 0.32 + (m % 2) * 0.1;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, h, 7), stalkMat);
      stalk.position.set(Math.cos(a) * dist, h * 0.5, Math.sin(a) * dist);
      group.add(stalk);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(rCap, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
        capMat
      );
      cap.scale.set(1.15, 0.55, 1.15);
      cap.position.set(Math.cos(a) * dist, h, Math.sin(a) * dist);
      group.add(cap);
    }
  } else if (kind === 'stalagmite' || kind === 'cave_pillar') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: kind === 'cave_pillar' ? '#2c3440' : '#3a4654',
      bumpMap: textures.rockBump,
      bumpScale: 0.055,
      roughnessMap: textures.rockRough,
      roughness: 0.9,
      metalness: 0.06,
    });
    const base = new THREE.Mesh(new THREE.DodecahedronGeometry(radiusMeters * 0.85, 0), stoneMat);
    base.scale.set(1.05, 0.55, 1.05);
    base.position.y = 0.25;
    group.add(base);
    if (kind === 'cave_pillar') {
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusMeters * 0.58, radiusMeters * 0.78, heightMeters, 8),
        stoneMat
      );
      shaft.position.y = heightMeters * 0.46;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      group.add(shaft);
    } else {
      for (let s = 0; s < 3; s++) {
        const off = s === 0 ? 0 : radiusMeters * 0.35;
        const a = s * 2.2;
        const h = s === 0 ? heightMeters : heightMeters * 0.62;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(radiusMeters * (s === 0 ? 0.52 : 0.34), h, 7), stoneMat);
        spire.position.set(Math.cos(a) * off, h * 0.46, Math.sin(a) * off);
        spire.castShadow = true;
        spire.receiveShadow = true;
        group.add(spire);
      }
    }
  } else if (kind === 'sky_overhang') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: variant === 1 ? '#576570' : '#4a5763',
      bumpMap: textures.rockBump,
      bumpScale: 0.055,
      roughnessMap: textures.rockRough,
      roughness: 0.9,
      metalness: 0.08,
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: '#3f784a',
      map: textures.foliage,
      roughnessMap: textures.foliageRough,
      roughness: 0.85,
    });
    const legSpan = Math.max(1.2, radiusMeters * 0.78);
    const roofY = Math.max(2.6, heightMeters * 0.85);
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, roofY, 7), stoneMat);
      pillar.position.set(0, roofY * 0.5, side * legSpan);
      pillar.rotation.x = side * 0.14;
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      group.add(pillar);
    }
    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusMeters * 0.96, radiusMeters * 1.06, 0.52, 9),
      stoneMat
    );
    roof.scale.set(1.15, 1.0, 0.96);
    roof.position.y = roofY;
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);
    const mossTop = new THREE.Mesh(new THREE.SphereGeometry(radiusMeters * 0.78, 8, 6), mossMat);
    mossTop.scale.set(1.1, 0.24, 0.9);
    mossTop.position.y = roofY + 0.24;
    group.add(mossTop);
  } else if (kind === 'updraft_vent') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#465864',
      bumpMap: textures.rockBump,
      bumpScale: 0.05,
      roughnessMap: textures.rockRough,
      roughness: 0.88,
    });
    const airMat = new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: '#0284c7',
      emissiveIntensity: 1.65,
      roughness: 0.2,
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radiusMeters * 0.76, 0.22, 6, 14), stoneMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.14;
    rim.receiveShadow = true;
    group.add(rim);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(radiusMeters * 0.58, radiusMeters * 0.45, 0.18, 12), airMat);
    core.position.y = 0.1;
    group.add(core);
  } else if (kind === 'wind_spire') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#526270',
      bumpMap: textures.rockBump,
      bumpScale: 0.055,
      roughnessMap: textures.rockRough,
      roughness: 0.86,
      metalness: 0.1,
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(radiusMeters * 0.85, radiusMeters * 1.15, 0.52, 6), stoneMat);
    plinth.position.y = 0.24;
    plinth.receiveShadow = true;
    group.add(plinth);
    const obelisk = new THREE.Mesh(new THREE.ConeGeometry(radiusMeters * 0.62, Math.max(2.2, heightMeters), 5), stoneMat);
    obelisk.position.y = Math.max(2.2, heightMeters) * 0.5 + 0.2;
    obelisk.castShadow = true;
    obelisk.receiveShadow = true;
    group.add(obelisk);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radiusMeters * 0.48, 0.08, 6, 14), runeMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = Math.max(2.2, heightMeters) * 0.65;
    group.add(ring);
  } else {
    const fernMat = new THREE.MeshStandardMaterial({
      color: variant === 1 ? '#3ca35c' : '#2e8b4e',
      map: textures.foliage,
      roughnessMap: textures.foliageRough,
      roughness: 0.78,
    });
    for (let f = 0; f < 5; f++) {
      const a = (f / 5) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.28, radiusMeters * 1.15, 4), fernMat);
      frond.scale.set(0.35, 1, 1.3);
      frond.position.set(Math.cos(a) * 0.3, 0.32, Math.sin(a) * 0.3);
      frond.rotation.z = -Math.cos(a) * 0.95;
      frond.rotation.x = Math.sin(a) * 0.95;
      frond.castShadow = true;
      group.add(frond);
    }
  }

  return group;
}

export function buildPickup3D(kind: PickupKind): THREE.Group {
  const group = new THREE.Group();
  if (kind === 'wood') {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#a16227', roughness: 0.86 });
    for (let i = 0; i < 2; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.95, 7), woodMat);
      log.rotation.z = Math.PI * 0.5;
      log.rotation.y = i * 0.45;
      log.position.y = 0.16 + i * 0.16;
      log.castShadow = true;
      group.add(log);
    }
    return group;
  }

  const colorMap: Record<Exclude<PickupKind, 'wood'>, { body: string; glow: string }> = {
    berry: { body: '#f43f5e', glow: '#fb7185' },
    tuber: { body: '#2dd4bf', glow: '#5eead4' },
    fruit: { body: '#f59e0b', glow: '#fde047' },
    nutrient: { body: '#4ade80', glow: '#86efac' },
    apex_core: { body: '#fb923c', glow: '#fef08a' },
    grub: { body: '#bef264', glow: '#d9f99d' },
    crystal_shard: { body: '#c084fc', glow: '#38bdf8' },
    root_bulb: { body: '#2dd4bf', glow: '#22d3ee' },
    sky_berry: { body: '#38bdf8', glow: '#bae6fd' },
    nesting_pod: { body: '#fbbf24', glow: '#38bdf8' },
  };
  const pal = colorMap[kind];
  const orbMat = new THREE.MeshPhysicalMaterial({
    color: pal.body,
    emissive: pal.glow,
    emissiveIntensity: kind === 'apex_core' || kind === 'crystal_shard' || kind === 'nesting_pod' ? 1.45 : 0.92,
    roughness: 0.2,
    clearcoat: 0.85,
  });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.7 });

  if (kind === 'apex_core') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), orbMat);
    core.position.y = 0.58;
    group.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 16), orbMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 0.58;
    group.add(ring);
  } else if (kind === 'crystal_shard') {
    const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), orbMat);
    main.scale.set(0.65, 1.55, 0.65);
    main.position.y = 0.54;
    group.add(main);
    const side = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 5), orbMat);
    side.position.set(0.22, 0.34, 0.12);
    side.rotation.z = -0.38;
    group.add(side);
  } else if (kind === 'nesting_pod') {
    const silkMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 });
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), orbMat);
    pod.scale.set(0.95, 1.35, 0.95);
    pod.position.y = 0.5;
    group.add(pod);
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.065, 6, 14), silkMat);
    wrap.rotation.x = Math.PI * 0.35;
    wrap.position.y = 0.48;
    group.add(wrap);
  } else if (kind === 'sky_berry') {
    const main = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), orbMat);
    main.position.y = 0.42;
    group.add(main);
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2;
      const sub = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), orbMat);
      sub.position.set(Math.cos(a) * 0.22, 0.3, Math.sin(a) * 0.22);
      group.add(sub);
    }
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 5), leafMat);
    plume.position.y = 0.72;
    group.add(plume);
  } else if (kind === 'root_bulb') {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), orbMat);
    bulb.scale.set(1.0, 1.25, 1.0);
    bulb.position.y = 0.42;
    group.add(bulb);
    for (let r = 0; r < 3; r++) {
      const a = (r / 3) * Math.PI * 2;
      const tendril = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 5), leafMat);
      tendril.position.set(Math.cos(a) * 0.22, 0.22, Math.sin(a) * 0.22);
      tendril.rotation.z = Math.cos(a) * 0.7;
      tendril.rotation.x = -Math.sin(a) * 0.7;
      group.add(tendril);
    }
  } else {
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), orbMat);
    berry.position.y = 0.36;
    group.add(berry);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.24, 5), leafMat);
    crown.position.y = 0.65;
    group.add(crown);
    const sidePod = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), orbMat);
    sidePod.position.set(0.22, 0.24, 0.14);
    group.add(sidePod);
  }
  return group;
}

export interface Enemy3DRig {
  root: THREE.Group;
  body: THREE.Group;
  spotlight?: THREE.Mesh;
  animate: (time: number, gaitPhase: number, aiState: string, hitFlash: number, burnTimer: number, acidTimer?: number) => void;
  dispose: () => void;
}

export function buildEnemy3D(kind: EnemyKind, radiusMeters: number, textures: SharedTextures): Enemy3DRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  let primary = '#be123c';
  let accent = '#fda4af';
  let eye = '#fde047';
  if (kind === 'brute') {
    primary = '#7f1d1d';
    accent = '#b45309';
    eye = '#fb923c';
  } else if (kind === 'spitter') {
    primary = '#3f6212';
    accent = '#a3e635';
    eye = '#bef264';
  } else if (kind === 'hunter') {
    primary = '#334155';
    accent = '#fbbf24';
    eye = '#38bdf8';
  } else if (kind === 'boss') {
    primary = '#450a0a';
    accent = '#f97316';
    eye = '#fef08a';
  } else if (kind === 'vine') {
    primary = '#166534';
    accent = '#f43f5e';
    eye = '#fb7185';
  } else if (kind === 'cave_stalker') {
    primary = '#273647';
    accent = '#94a3b8';
    eye = '#22d3ee';
  } else if (kind === 'crystal_beetle') {
    primary = '#28223d';
    accent = '#a855f7';
    eye = '#e879f9';
  } else if (kind === 'sky_skimmer') {
    primary = '#0f4c6e';
    accent = '#7dd3fc';
    eye = '#fde047';
  } else if (kind === 'crag_raptor') {
    primary = '#5c2d1c';
    accent = '#cbd5e1';
    eye = '#fb923c';
  }

  const mainMat = new THREE.MeshStandardMaterial({
    color: primary,
    map: textures.chitin,
    bumpMap: textures.chitinBump,
    bumpScale: 0.03,
    roughnessMap: textures.chitinRough,
    roughness: kind === 'hunter' ? 0.36 : 0.42,
    metalness: kind === 'hunter' ? 0.45 : kind === 'crystal_beetle' ? 0.25 : 0.15,
  });
  const accMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: kind === 'crystal_beetle' ? '#7e22ce' : kind === 'sky_skimmer' ? '#0369a1' : '#000000',
    emissiveIntensity: kind === 'crystal_beetle' ? 0.72 : kind === 'sky_skimmer' ? 0.35 : 0,
    bumpMap: textures.rockBump,
    bumpScale: 0.03,
    roughness: kind === 'crystal_beetle' ? 0.22 : 0.72,
    metalness: 0.15,
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: eye, emissive: eye, emissiveIntensity: 1.5 });

  let spotlight: THREE.Mesh | undefined;
  let leftWing: THREE.Object3D | undefined;
  let rightWing: THREE.Object3D | undefined;

  if (kind === 'vine') {
    const pod = new THREE.Mesh(new THREE.SphereGeometry(radiusMeters * 0.72, 12, 10), mainMat);
    pod.position.y = radiusMeters * 0.55;
    pod.castShadow = true;
    body.add(pod);
    for (let t = 0; t < 4; t++) {
      const a = (t / 4) * Math.PI * 2;
      const tendril = new THREE.Mesh(new THREE.ConeGeometry(0.15, radiusMeters * 1.4, 5), accMat);
      tendril.position.set(Math.cos(a) * 0.45, radiusMeters * 0.9, Math.sin(a) * 0.45);
      tendril.rotation.z = -Math.cos(a) * 0.5;
      tendril.rotation.x = Math.sin(a) * 0.5;
      body.add(tendril);
    }
  } else if (kind === 'cave_stalker') {
    // Eyeless acoustic predator with sensory ear-pits and scythe forelimbs
    const s = radiusMeters * 1.06;
    const torso = new THREE.Mesh(
      createSculptedSegmentGeo(s * 0.95, s * 0.55, s * 0.62, 12, 8, {
        frontTaper: 0.85,
        rearTaper: 0.72,
        dorsalRidge: 0.18,
      }),
      mainMat
    );
    torso.position.y = s * 0.78;
    torso.castShadow = true;
    body.add(torso);

    const head = new THREE.Mesh(
      createSculptedSegmentGeo(s * 0.58, s * 0.36, s * 0.44, 10, 8, { frontTaper: 0.68, rearTaper: 0.9 }),
      mainMat
    );
    head.position.set(s * 0.88, s * 0.88, 0);
    body.add(head);

    for (const side of [-1, 1]) {
      // Glowing tympanic acoustic sensor crests instead of eyes
      const pit = new THREE.Mesh(new THREE.TorusGeometry(s * 0.11, s * 0.03, 6, 12), eyeMat);
      pit.rotation.y = side * 0.45;
      pit.position.set(s * 0.96, s * 0.98, side * s * 0.24);
      body.add(pit);

      const scythe = new THREE.Mesh(createCurvedClawGeo(s * 0.85, s * 0.08, 0.52, 6, 4), accMat);
      scythe.rotation.x = side * -0.45;
      scythe.rotation.z = -0.32;
      scythe.position.set(s * 0.56, s * 0.62, side * s * 0.36);
      body.add(scythe);

      for (const xOff of [-0.45, 0.22]) {
        const leg = new THREE.Mesh(createTaperedLimbGeo(s * 0.78, s * 0.1, s * 0.03, 0.04, 0, 6, 5), mainMat);
        leg.rotation.x = side * -0.4;
        leg.position.set(xOff * s, s * 0.48, side * s * 0.42);
        body.add(leg);
      }
    }
  } else if (kind === 'crystal_beetle') {
    const s = radiusMeters * 1.1;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(s * 0.8, 12, 10), mainMat);
    shell.scale.set(1.22, 0.72, 1.02);
    shell.position.set(0, s * 0.68, 0);
    shell.castShadow = true;
    body.add(shell);

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(s * 0.38, 0), mainMat);
    head.position.set(s * 0.86, s * 0.52, 0);
    body.add(head);

    // Living crystal spines along dorsal carapace
    for (let sp = 0; sp < 5; sp++) {
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(s * 0.14, s * (0.62 + (sp % 2) * 0.24), 5), accMat);
      const cx = (sp - 2) * s * 0.34;
      const cz = (sp % 2 === 0 ? 1 : -1) * s * 0.22;
      crystal.position.set(cx, s * 1.16, cz);
      crystal.rotation.z = -0.24 + (sp - 2) * 0.08;
      crystal.rotation.x = (sp % 2 === 0 ? 1 : -1) * 0.22;
      body.add(crystal);
    }

    for (const side of [-1, 1]) {
      const mandible = new THREE.Mesh(createCurvedClawGeo(s * 0.44, s * 0.075, 0.45, 5, 4), eyeMat);
      mandible.rotation.x = side * 0.45;
      mandible.rotation.z = -Math.PI * 0.45;
      mandible.position.set(s * 1.05, s * 0.46, side * s * 0.18);
      body.add(mandible);

      for (const xOff of [-0.52, 0, 0.52]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(s * 0.12, s * 0.36, 4, 5), mainMat);
        leg.rotation.x = side * -0.55;
        leg.position.set(xOff * s, s * 0.32, side * s * 0.68);
        body.add(leg);
      }
    }
  } else if (kind === 'hunter') {
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.85, 8), mainMat);
    legs.position.y = 0.42;
    body.add(legs);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.62), mainMat);
    torso.position.y = 1.15;
    torso.castShadow = true;
    body.add(torso);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), mainMat);
    helm.position.set(0.05, 1.72, 0);
    body.add(helm);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.34), eyeMat);
    visor.position.set(0.22, 1.73, 0);
    body.add(visor);
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 0.12), accMat);
    rifle.position.set(0.45, 1.18, 0.26);
    body.add(rifle);

    const beamMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    spotlight = new THREE.Mesh(new THREE.ConeGeometry(1.9, 6.5, 14, 1, true), beamMat);
    spotlight.rotation.z = Math.PI * 0.5;
    spotlight.position.set(3.5, 1.15, 0);
    root.add(spotlight);
  } else {
    const s = radiusMeters * 1.05;
    const torso = new THREE.Mesh(new THREE.SphereGeometry(s * 0.68, 12, 10), mainMat);
    torso.scale.set(1.35, 0.9, 1.0);
    torso.position.set(0, s * 0.85, 0);
    torso.castShadow = true;
    body.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(s * 0.42, 10, 8), mainMat);
    head.position.set(s * 0.85, s * 0.98, 0);
    head.castShadow = true;
    body.add(head);

    for (const side of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(s * 0.1, 6, 6), eyeMat);
      e.position.set(s * 1.15, s * 1.08, side * s * 0.22);
      body.add(e);

      const horn = new THREE.Mesh(new THREE.ConeGeometry(s * 0.14, s * 0.72, 5), accMat);
      horn.rotation.z = kind === 'brute' || kind === 'boss' ? -0.55 : 0.45;
      horn.position.set(s * 0.72, s * 1.38, side * s * 0.28);
      body.add(horn);

      for (const xOff of [-0.45, 0.35]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(s * 0.16, s * 0.55, 4, 6), mainMat);
        leg.position.set(xOff * s, s * 0.38, side * s * 0.55);
        body.add(leg);
      }
    }

    if (kind === 'spitter') {
      const sac = new THREE.Mesh(new THREE.SphereGeometry(s * 0.46, 10, 8), eyeMat);
      sac.position.set(-s * 0.45, s * 1.18, 0);
      body.add(sac);
    }
  }

  if (kind === 'sky_skimmer' || kind === 'crag_raptor') {
    body.clear();
    const s = radiusMeters * 1.12;
    const isSkimmer = kind === 'sky_skimmer';
    const fuselage = new THREE.Mesh(
      createSculptedSegmentGeo(s * 1.15, s * 0.42, s * 0.54, 12, 8, {
        frontTaper: 0.74,
        rearTaper: 0.56,
        dorsalRidge: isSkimmer ? 0.12 : 0.22,
      }),
      mainMat
    );
    fuselage.position.y = s * 1.05;
    fuselage.castShadow = true;
    body.add(fuselage);

    const head = new THREE.Mesh(
      createSculptedSegmentGeo(s * 0.56, s * 0.32, s * 0.36, 10, 8, { frontTaper: 0.62, rearTaper: 0.9 }),
      mainMat
    );
    head.position.set(s * 0.92, s * 1.18, 0);
    body.add(head);

    const beakOrCrest = new THREE.Mesh(createCurvedClawGeo(s * 0.58, s * 0.09, isSkimmer ? 0.22 : 0.54, 6, 4), accMat);
    beakOrCrest.rotation.z = isSkimmer ? 0.25 : -0.45;
    beakOrCrest.position.set(s * 1.16, s * 1.16, 0);
    body.add(beakOrCrest);

    const wingMat = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: isSkimmer ? '#0284c7' : '#7c2d12',
      emissiveIntensity: isSkimmer ? 0.45 : 0.12,
      roughness: 0.46,
      side: THREE.DoubleSide,
    });

    const makeWing = (side: -1 | 1): THREE.Group => {
      const wp = new THREE.Group();
      wp.position.set(s * 0.16, s * 1.16, side * s * 0.28);
      const spar = new THREE.Mesh(createCurvedClawGeo(s * (isSkimmer ? 1.75 : 1.55), s * 0.075, 0.36, 6, 4), accMat);
      spar.rotation.x = side * Math.PI * 0.5;
      spar.rotation.y = -0.32;
      wp.add(spar);
      const foil = new THREE.Mesh(createCarapaceScaleGeo(s * 0.92, s * (isSkimmer ? 1.65 : 1.4), s * 0.03, 0.05), wingMat);
      foil.position.set(-s * 0.24, 0, side * s * 0.76);
      foil.rotation.y = side * -0.18;
      wp.add(foil);
      return wp;
    };

    leftWing = makeWing(-1);
    rightWing = makeWing(1);
    body.add(leftWing, rightWing);

    const tailFan = new THREE.Mesh(createCarapaceScaleGeo(s * 0.72, s * 0.65, s * 0.04, 0.04), accMat);
    tailFan.position.set(-s * 0.92, s * 1.04, 0);
    tailFan.rotation.z = -0.15;
    body.add(tailFan);

    for (const side of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(s * 0.095, 6, 6), eyeMat);
      e.position.set(s * 1.14, s * 1.24, side * s * 0.22);
      body.add(e);

      if (!isSkimmer) {
        const talon = new THREE.Mesh(createCurvedClawGeo(s * 0.56, s * 0.075, 0.58, 5, 4), accMat);
        talon.position.set(s * 0.05, s * 0.62, side * s * 0.26);
        talon.rotation.z = -0.35;
        body.add(talon);
      }
    }
  }

  return {
    root,
    body,
    spotlight,
    animate: (time, gaitPhase, aiState, hitFlash, burnTimer, acidTimer = 0) => {
      if (leftWing && rightWing) {
        const flapRate = aiState === 'windup' || aiState === 'lunge' ? 18 : 11;
        const flapAmp = aiState === 'lunge' ? 0.72 : 0.48;
        const flap = Math.sin(time * flapRate + gaitPhase * 0.35) * flapAmp;
        leftWing.rotation.x = -(0.14 + flap);
        rightWing.rotation.x = 0.14 + flap;
        body.position.y = 0.42 + Math.sin(time * 4.5 + gaitPhase * 0.2) * 0.16;
      } else {
        body.position.y = Math.abs(Math.sin(gaitPhase)) * 0.12;
      }
      body.rotation.z = aiState === 'windup' ? 0.22 : Math.sin(time * 2) * 0.03;
      if (hitFlash > 0) {
        mainMat.emissive.set('#ffffff');
        mainMat.emissiveIntensity = 0.6;
      } else if (acidTimer > 0) {
        mainMat.emissive.set('#84cc16');
        mainMat.emissiveIntensity = 0.55 + Math.sin(time * 16) * 0.2;
      } else if (burnTimer > 0) {
        mainMat.emissive.set('#f97316');
        mainMat.emissiveIntensity = 0.55;
      } else {
        mainMat.emissive.set('#000000');
        mainMat.emissiveIntensity = 0;
      }
    },
    dispose: () => disposeObject3D(root),
  };
}

export function buildAlly3D(
  variant: 'skirmisher' | 'spitter' | 'drone',
  matured: boolean,
  textures: SharedTextures
): THREE.Group {
  const group = new THREE.Group();
  const isDrone = variant === 'drone';
  const mainMat = new THREE.MeshStandardMaterial({
    color: isDrone ? '#18373e' : variant === 'spitter' ? '#334b1d' : '#1b3f4a',
    map: textures.chitin,
    normalMap: textures.chitinNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.chitinRough,
    roughness: 1.0,
    metalness: 0.08,
    vertexColors: true,
  });
  const accMat = new THREE.MeshStandardMaterial({
    color: isDrone ? '#8cbcc7' : variant === 'spitter' ? '#8fb347' : '#6eaab8',
    emissive: isDrone ? '#0d5e70' : '#000000',
    emissiveIntensity: isDrone ? 0.25 : 0,
    map: textures.bone,
    normalMap: textures.boneNormal,
    roughnessMap: textures.boneRough,
    roughness: 1.0,
    metalness: 0.04,
    vertexColors: true,
  });

  const s = isDrone && matured ? 0.62 : 0.46;
  const torso = new THREE.Mesh(
    createSculptedSegmentGeo(s * 0.96, s * 0.56, s * 0.68, 14, 10, {
      frontTaper: 0.84,
      rearTaper: 0.74,
      dorsalRidge: 0.14,
      ribFreq: 3,
      ribDepth: 0.04,
    }),
    mainMat
  );
  torso.position.y = s * 0.72;
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(
    createSculptedSegmentGeo(s * 0.52, s * 0.37, s * 0.42, 12, 8, {
      frontTaper: 0.78,
      rearTaper: 0.9,
      dorsalRidge: 0.12,
    }),
    mainMat
  );
  head.position.set(s * 0.82, s * 0.78, 0);
  head.castShadow = true;
  group.add(head);

  if (isDrone) {
    const crestPlate = new THREE.Mesh(
      createCarapaceScaleGeo(s * 0.68, s * 0.28, s * 0.14, 0.05),
      accMat
    );
    crestPlate.rotation.z = 0.42;
    crestPlate.position.set(s * 0.52, s * 1.04, 0);
    crestPlate.castShadow = true;
    group.add(crestPlate);

    for (const side of [-1, 1]) {
      const earCrest = new THREE.Mesh(
        createCurvedClawGeo(s * 0.62, s * 0.095, 0.48, 6, 5),
        accMat
      );
      earCrest.rotation.x = side * -0.65;
      earCrest.rotation.z = 0.35;
      earCrest.position.set(s * 0.58, s * 0.88, side * s * 0.24);
      earCrest.castShadow = true;
      group.add(earCrest);
    }
  } else {
    const eyeMat = new THREE.MeshStandardMaterial({
      color: variant === 'spitter' ? '#a3cc4b' : '#58b4c9',
      emissive: variant === 'spitter' ? '#84cc16' : '#22d3ee',
      emissiveIntensity: 1.25,
      roughness: 0.3,
    });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(s * 0.1, 6, 6), eyeMat);
      eye.position.set(s * 1.12, s * 0.88, side * s * 0.22);
      group.add(eye);
    }
  }

  for (const side of [-1, 1]) {
    for (const xOff of [-0.35, 0.3]) {
      const leg = new THREE.Mesh(
        createTaperedLimbGeo(s * 0.72, s * 0.1, s * 0.025, 0.05, 0, 6, 5),
        accMat
      );
      leg.rotation.x = side * -0.45;
      leg.position.set(xOff * s, s * 0.65, side * s * 0.42);
      leg.castShadow = true;
      group.add(leg);
    }
  }

  // Articulated Flying Drone Wings (chitin bone spars + glowing translucent wing membranes)
  if (isDrone) {
    const wingMembraneMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.62,
      roughness: 0.28,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });

    const makeWing = (side: -1 | 1): THREE.Group => {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.12, s * 0.94, side * s * 0.22);

      // Swept leading-edge bone spar
      const spar = new THREE.Mesh(
        createCurvedClawGeo(s * 1.45, s * 0.065, 0.42, 6, 4),
        accMat
      );
      spar.rotation.x = side * Math.PI * 0.5;
      spar.rotation.y = -0.35;
      spar.castShadow = true;
      wingPivot.add(spar);

      // Primary aerodynamic wing membrane
      const membrane = new THREE.Mesh(
        createCarapaceScaleGeo(s * 0.9, s * 1.45, s * 0.025, 0.06),
        wingMembraneMat
      );
      membrane.rotation.y = side * -0.18;
      membrane.position.set(-s * 0.25, 0, side * s * 0.72);
      wingPivot.add(membrane);

      // Secondary trailing winglet
      const secondary = new THREE.Mesh(
        createCarapaceScaleGeo(s * 0.58, s * 0.95, s * 0.02, 0.04),
        wingMembraneMat
      );
      secondary.rotation.y = side * -0.45;
      secondary.position.set(-s * 0.46, -s * 0.02, side * s * 0.42);
      wingPivot.add(secondary);

      return wingPivot;
    };

    const leftWing = makeWing(-1);
    const rightWing = makeWing(1);
    group.add(leftWing, rightWing);
    group.userData.leftWing = leftWing;
    group.userData.rightWing = rightWing;
  }

  return group;
}

export interface Egg3DHandle {
  root: THREE.Group;
  animate: (params: {
    time: number;
    age: number;
    hatchProgress: number;
    burstProgress?: number;
    pulsePhase: number;
    isLiveNewborn?: boolean;
  }) => void;
  dispose: () => void;
}

export function buildEgg3D(variant: 'skirmisher' | 'spitter' | 'drone', textures?: SharedTextures): Egg3DHandle {
  const root = new THREE.Group();
  const isDrone = variant === 'drone';
  const isSpitter = variant === 'spitter';
  const glowHex = isDrone ? '#a5f3fc' : isSpitter ? '#bef264' : '#38bdf8';

  const shellMat = new THREE.MeshStandardMaterial({
    color: isDrone ? '#1c4652' : isSpitter ? '#3d571a' : '#185468',
    emissive: isDrone ? '#187d91' : isSpitter ? '#5c8a14' : '#0b5c85',
    emissiveIntensity: 0.38,
    map: textures?.flesh ?? null,
    normalMap: textures?.fleshNormal ?? null,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 0.78,
    metalness: 0.04,
    side: THREE.DoubleSide,
    vertexColors: true,
  });

  const membraneMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.05,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    vertexColors: true,
  });

  const newbornSkinMat = new THREE.MeshStandardMaterial({
    color: isDrone ? '#225968' : isSpitter ? '#4d7c0f' : '#164e63',
    emissive: glowHex,
    emissiveIntensity: 0.42,
    roughness: 0.55,
    metalness: 0.08,
    vertexColors: true,
  });

  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: glowHex,
    emissiveIntensity: 1.6,
    roughness: 0.15,
    vertexColors: true,
  });

  const wingMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 0.85,
    roughness: 0.35,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
    vertexColors: true,
  });

  // Grounded mucus bed & basal collar ring
  const bed = new THREE.Mesh(
    applyCavityAO(new THREE.CylinderGeometry(0.45, 0.62, 0.16, 12), (_x, y) => 0.65 + 0.35 * Math.max(0, y + 0.08)),
    shellMat
  );
  bed.position.y = 0.04;
  bed.receiveShadow = true;
  root.add(bed);

  const ringGeo = applyCavityAO(
    new THREE.TorusGeometry(0.42, 0.055, 7, 14),
    (_x, y) => 0.6 + 0.4 * Math.max(0, y / 0.42)
  );
  const ring = new THREE.Mesh(ringGeo, shellMat);
  ring.rotation.x = Math.PI * 0.5;
  ring.position.y = 0.22;
  root.add(ring);

  // Pivoted egg body group for grounded rocking/wobbling & squash-bounce on drop
  const eggWobblePivot = new THREE.Group();
  eggWobblePivot.name = 'eggWobblePivot';
  eggWobblePivot.position.y = 0.08;
  root.add(eggWobblePivot);

  // Inner bioluminescent amniotic core (pulsates & brightens as shell cracks open)
  const innerCore = new THREE.Mesh(
    applyCavityAO(new THREE.SphereGeometry(0.36, 12, 10), (_x, y) => 0.72 + 0.28 * Math.max(-0.5, y / 0.36)),
    membraneMat
  );
  innerCore.scale.set(0.84, 1.24, 0.84);
  innerCore.position.y = 0.46;
  innerCore.renderOrder = 3;
  eggWobblePivot.add(innerCore);

  // Articulated curled newborn brood/drone visible inside the cracking egg & lifting out during hatch
  const embryoGroup = new THREE.Group();
  embryoGroup.name = 'eggEmbryo';
  embryoGroup.position.set(0, 0.42, 0);
  eggWobblePivot.add(embryoGroup);

  const embBody = new THREE.Mesh(
    createSculptedSegmentGeo(0.18, 0.11, 0.12, 10, 8, {
      frontTaper: 0.86,
      rearTaper: 0.74,
      dorsalRidge: 0.08,
      ribFreq: 3,
      ribDepth: 0.04,
    }),
    newbornSkinMat
  );
  embBody.rotation.z = Math.PI * 0.35;
  embBody.castShadow = true;
  embryoGroup.add(embBody);

  const embHead = new THREE.Mesh(
    createSculptedSegmentGeo(0.115, 0.095, 0.105, 10, 8, {
      frontTaper: 0.8,
      rearTaper: 0.88,
      dorsalRidge: 0.06,
      ribFreq: 2,
      ribDepth: 0.03,
    }),
    newbornSkinMat
  );
  embHead.position.set(0.05, 0.16, 0);
  embHead.castShadow = true;
  embryoGroup.add(embHead);

  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(
      applyCavityAO(new THREE.SphereGeometry(0.024, 6, 5), () => 1.0),
      eyeMat
    );
    eye.position.set(0.13, 0.18, side * 0.052);
    embryoGroup.add(eye);
  }

  const wingPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];
  for (const side of [-1, 1] as const) {
    const wPivot = new THREE.Group();
    wPivot.position.set(-0.02, 0.07, side * 0.08);
    const wing = new THREE.Mesh(
      createCarapaceScaleGeo(isDrone ? 0.34 : 0.22, isDrone ? 0.15 : 0.1, 0.016, 0.02),
      wingMat
    );
    wing.rotation.y = side * -0.4;
    wing.position.set(-0.08, 0.04, side * 0.08);
    wPivot.add(wing);
    embryoGroup.add(wPivot);
    wingPivots.push({ pivot: wPivot, side });
  }

  const legPivots: Array<{ pivot: THREE.Group; side: -1 | 1; idx: number }> = [];
  for (let lIdx = 0; lIdx < 2; lIdx++) {
    for (const side of [-1, 1] as const) {
      const lPivot = new THREE.Group();
      lPivot.position.set(0.04 - lIdx * 0.08, -0.02, side * 0.08);
      const leg = new THREE.Mesh(createCurvedClawGeo(0.2, 0.024, 0.45, 5, 4), newbornSkinMat);
      leg.rotation.z = -Math.PI * 0.72;
      leg.rotation.x = side * 0.48;
      lPivot.add(leg);
      embryoGroup.add(lPivot);
      legPivots.push({ pivot: lPivot, side, idx: lIdx });
    }
  }

  // 4 Articulated Hinged Shell Petals that peel outward as the egg cracks & hatches
  const petalPivots: THREE.Group[] = [];
  const petalGeo = applyCavityAO(
    new THREE.SphereGeometry(0.45, 10, 10, Math.PI - Math.PI * 0.27, Math.PI * 0.54, 0.04, Math.PI * 0.84),
    (_x, y) => 0.58 + 0.42 * Math.max(-0.5, y / 0.45)
  );
  for (let i = 0; i < 4; i++) {
    const az = i * (Math.PI * 0.5);
    const pPivot = new THREE.Group();
    pPivot.name = `eggShellPetal${i}`;
    pPivot.rotation.y = -az;
    pPivot.position.set(Math.cos(az) * 0.22, 0.16, Math.sin(az) * 0.22);

    const petalMesh = new THREE.Mesh(petalGeo, shellMat);
    petalMesh.scale.set(0.88, 1.32, 0.88);
    petalMesh.position.set(-0.22, 0.32, 0);
    petalMesh.castShadow = true;
    petalMesh.receiveShadow = true;
    pPivot.add(petalMesh);

    eggWobblePivot.add(pPivot);
    petalPivots.push(pPivot);
  }

  return {
    root,
    animate: ({ time, age, hatchProgress, burstProgress = 0, pulsePhase, isLiveNewborn = false }) => {
      const hp = Math.max(0, Math.min(1, hatchProgress));
      const bp = Math.max(0, Math.min(1, burstProgress));
      const isBursting = bp > 0;

      // Soft squash-and-bounce right when egg hits the ground
      let dropSquashY = 1;
      let dropBounceY = 0;
      if (!isBursting && age < 0.48) {
        const dT = age / 0.48;
        const damped = Math.exp(-dT * 6.5) * Math.sin(dT * Math.PI * 3.0);
        dropSquashY = 1 - damped * 0.24;
        dropBounceY = Math.max(0, Math.sin(dT * Math.PI * 2.2) * Math.exp(-dT * 5.0)) * 0.14;
      }

      const pulseAmp = isLiveNewborn ? 0.095 : 0.06 + hp * 0.055;
      const pulse = 1 + Math.sin(time * (6 + hp * 8) + pulsePhase) * pulseAmp;
      const shrinkFade = isBursting ? Math.max(0.02, 1 - Math.max(0, (bp - 0.38) / 0.62)) : 1;

      root.scale.set(shrinkFade, shrinkFade, shrinkFade);
      eggWobblePivot.position.y = 0.08 + dropBounceY;
      eggWobblePivot.scale.set(
        (2 - dropSquashY) * 0.5 + pulse * 0.5,
        dropSquashY * (2 - pulse),
        (2 - dropSquashY) * 0.5 + pulse * 0.5
      );

      // Escalating pre-hatch tremor & wobble
      const wobbleAmp = isBursting
        ? 0.06 * (1 - bp)
        : hp < 0.45
          ? 0.03
          : 0.03 + Math.pow((hp - 0.45) / 0.55, 1.4) * 0.22;
      const wobbleFreq = 4.5 + hp * 24;
      eggWobblePivot.rotation.z = Math.sin(time * wobbleFreq + pulsePhase) * wobbleAmp;
      eggWobblePivot.rotation.x = Math.cos(time * (wobbleFreq * 0.83) + pulsePhase) * wobbleAmp * 0.72;

      // 4 Shell Petals pry open as embryo breaks out (0.58..1.0), then burst wide open (burstProgress 0..1)
      const preCrackOpen =
        hp > 0.58 ? Math.pow((hp - 0.58) / 0.42, 1.35) * 0.62 + Math.max(0, Math.sin(time * 18)) * 0.05 : 0;
      const openAngle = isBursting ? 0.62 + Math.sin(Math.min(1, bp * 1.45) * Math.PI * 0.5) * 0.92 : preCrackOpen;
      for (let i = 0; i < petalPivots.length; i++) {
        const flutter = hp > 0.65 && !isBursting ? Math.sin(time * 22 + i * 1.5) * 0.035 : 0;
        petalPivots[i].rotation.z = -(openAngle + flutter);
      }

      // Bioluminescent seams & inner core brighten fiercely during cracking & hatching
      const seamGlow = isBursting ? Math.max(0, 1 - bp * 1.2) : hp;
      shellMat.emissiveIntensity = 0.36 + seamGlow * 0.95 + (isLiveNewborn ? 0.22 : 0);
      membraneMat.emissiveIntensity = 0.5 + seamGlow * 1.7;
      membraneMat.opacity = isBursting ? Math.max(0, 0.68 * (1 - bp * 1.35)) : 0.46 + hp * 0.34;
      innerCore.scale.set(
        0.84 + seamGlow * 0.14,
        1.24 + seamGlow * 0.18,
        0.84 + seamGlow * 0.14
      );

      // Embryo stretches upward, lifts head, kicks legs, and spreads wings as petals open
      embryoGroup.visible = !isBursting;
      if (!isBursting) {
        const emergeLift = hp > 0.58 ? (hp - 0.58) / 0.42 : 0;
        embryoGroup.position.y = 0.42 + emergeLift * 0.36 + Math.sin(time * 10 + pulsePhase) * 0.025;
        embryoGroup.rotation.y = Math.sin(time * (4 + hp * 10) + pulsePhase) * (0.12 + emergeLift * 0.35);
        embryoGroup.scale.setScalar(0.84 + emergeLift * 0.34);
        embHead.rotation.z = -0.15 + emergeLift * 0.42 + Math.sin(time * 14) * 0.08;
        for (const wp of wingPivots) {
          wp.pivot.rotation.x =
            wp.side * (0.15 + emergeLift * 0.95 + Math.sin(time * 26) * 0.38 * emergeLift);
        }
        for (const lp of legPivots) {
          lp.pivot.rotation.z = Math.sin(time * 22 + lp.idx * 1.7 + lp.side) * (0.12 + emergeLift * 0.45);
        }
      }
    },
    dispose: () => {
      disposeObject3D(root);
    },
  };
}

export interface Nest3DHandle {
  root: THREE.Group;
  canopyMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function buildNest3D(
  radiusMeters: number,
  suitability: NestSuitability,
  reinforcementLevel: number,
  textures: SharedTextures
): Nest3DHandle {
  const root = new THREE.Group();

  const floorMat = new THREE.MeshStandardMaterial({
    color: '#1b382f',
    bumpMap: textures.rockBump,
    bumpScale: 0.04,
    roughness: 0.92,
  });
  const moundMat = new THREE.MeshStandardMaterial({
    color: '#3b4f45',
    map: textures.chitin,
    bumpMap: textures.chitinBump,
    bumpScale: 0.03,
    roughness: 0.78,
  });
  const ventMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.6,
    roughness: 0.25,
  });
  const larderMat = new THREE.MeshStandardMaterial({
    color: '#84cc16',
    emissive: '#3f6212',
    emissiveIntensity: 0.65,
    bumpMap: textures.fleshBump,
    bumpScale: 0.03,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: suitability === 'stealth' ? '#1b4332' : '#2d4046',
    map: textures.foliage,
    roughness: 0.85,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });

  // Tapered subterranean earthen berm keeps burrow grounded cleanly on rocky ledges & slopes
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(radiusMeters, radiusMeters * 1.15, 0.72, 24), floorMat);
  floor.position.y = -0.22;
  floor.receiveShadow = true;
  root.add(floor);

  const mound = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), moundMat);
  mound.scale.set(1.2, 0.55, 1.0);
  mound.position.set(-2.1, 0.35, -1.4);
  root.add(mound);

  const ventRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.22, 8, 16), moundMat);
  ventRing.rotation.x = Math.PI * 0.5;
  ventRing.position.set(2.1, 0.2, -1.7);
  root.add(ventRing);
  const ventCore = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.16, 12), ventMat);
  ventCore.position.set(2.1, 0.14, -1.7);
  root.add(ventCore);

  const larder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), larderMat);
  larder.scale.set(1.2, 0.7, 1.1);
  larder.position.set(-1.6, 0.45, 2.1);
  root.add(larder);

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(radiusMeters * 0.96, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
    canopyMat
  );
  canopy.scale.set(1, 0.42, 1);
  canopy.position.y = 0.2;
  root.add(canopy);

  if (reinforcementLevel > 0) {
    const stakeMat = new THREE.MeshStandardMaterial({
      color: '#a16227',
      map: textures.bark,
      bumpMap: textures.barkBump,
      roughness: 0.85,
    });
    const count = 8 + reinforcementLevel * 4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const stake = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.65, 5), stakeMat);
      stake.position.set(Math.cos(a) * (radiusMeters + 0.3), 0.78, Math.sin(a) * (radiusMeters + 0.3));
      root.add(stake);
    }
  }

  return {
    root,
    canopyMat,
    dispose: () => disposeObject3D(root),
  };
}

export function buildNestPreview3D(radiusMeters: number): {
  root: THREE.Group;
  updateColor: (suitability: NestSuitability, valid: boolean, time: number) => void;
  dispose: () => void;
} {
  const root = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#5eead4',
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(radiusMeters - 0.28, radiusMeters, 40), ringMat);
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.16;
  root.add(ring);

  const innerFillMat = new THREE.MeshBasicMaterial({
    color: '#5eead4',
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const innerFill = new THREE.Mesh(new THREE.CircleGeometry(radiusMeters - 0.28, 36), innerFillMat);
  innerFill.rotation.x = -Math.PI * 0.5;
  innerFill.position.y = 0.14;
  root.add(innerFill);

  const pillars: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6), ringMat);
    p.position.set(Math.cos(a) * radiusMeters, 1.1, Math.sin(a) * radiusMeters);
    root.add(p);
    pillars.push(p);
  }

  return {
    root,
    updateColor: (suitability, valid, time) => {
      const hex = !valid
        ? '#f87171'
        : suitability === 'defense'
          ? '#38bdf8'
          : suitability === 'stealth'
            ? '#4ade80'
            : '#fbbf24';
      ringMat.color.set(hex);
      innerFillMat.color.set(hex);
      const pulse = 0.65 + Math.sin(time * 5) * 0.2;
      ringMat.opacity = pulse;
      for (let i = 0; i < pillars.length; i++) {
        pillars[i].position.y = 1.0 + Math.sin(time * 4 + i) * 0.16;
      }
    },
    dispose: () => disposeObject3D(root),
  };
}
