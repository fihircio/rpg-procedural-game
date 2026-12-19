import * as THREE from 'three';
import {
  CharacterAppearance,
  EvolutionState,
  computeMatriarchStats,
  resolveEvolvedForm,
} from './evolution';
import { EnemyKind, EvolvedForm, NestSuitability, PickupKind, PropKind } from './types';
import { buildCampHumanRig, buildCampProp3D } from './campModels3d';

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
  /** Monstrous Wings: leathery orange-red membrane albedo + vein/bump relief. */
  wingMembrane: THREE.CanvasTexture;
  wingMembraneBump: THREE.CanvasTexture;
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

  // 4. Monstrous-Wing Membrane (Leathery warm dermis, faint capillaries, dark veins along the spar edges)
  const wingMembrane = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#e4c6a4';
    ctx.fillRect(0, 0, w, h);
    // Mottled leathery dermis patches
    for (let i = 0; i < 100; i++) {
      const x = (i * 47 + 13) % w;
      const y = (i * 83 + 7) % h;
      const rx = 9 + (i % 7) * 5;
      const ry = 4 + (i % 5) * 4;
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(150,94,56,0.20)'
          : i % 3 === 1
            ? 'rgba(252,224,184,0.20)'
            : 'rgba(94,50,28,0.15)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, (i % 11) * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Dark vein bands hugging both spar edges (v = 0 / v = 1 map to the top / bottom edges)
    ctx.fillStyle = 'rgba(54,25,13,0.5)';
    ctx.fillRect(0, 0, w, 5);
    ctx.fillRect(0, h - 5, w, 5);
    // Branching veins fanning in from the spar edges toward the mid-membrane
    for (let i = 0; i < 12; i++) {
      const fromTop = i % 2 === 0;
      let vx = (i * 29 + 9) % w;
      let vy = fromTop ? 4 : h - 4;
      const dir = fromTop ? 1 : -1;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(66,28,14,0.5)' : 'rgba(88,40,20,0.36)';
      ctx.lineWidth = i % 3 === 0 ? 3 : 1.6;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 5; s++) {
        vx += 9 + ((i * 5 + s * 7) % 11);
        vy += dir * (5 + ((i * 3 + s * 11) % 12));
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }
    // Faint longitudinal capillaries
    for (let i = 0; i < 16; i++) {
      const y = 18 + ((i * 53) % (h - 36));
      ctx.strokeStyle = 'rgba(112,60,32,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        w * 0.3,
        y + ((i % 5) - 2) * 6,
        w * 0.68,
        y + ((i % 3) - 1) * 8,
        w,
        y + ((i % 4) - 1.5) * 5
      );
      ctx.stroke();
    }
  }, true);

  const wingMembraneBump = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(160,160,160,0.34)' : 'rgba(88,88,88,0.34)';
      ctx.beginPath();
      ctx.arc((i * 43 + 5) % w, (i * 71 + 11) % h, 3 + (i % 7), 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 12; i++) {
      const fromTop = i % 2 === 0;
      let vx = (i * 29 + 9) % w;
      let vy = fromTop ? 4 : h - 4;
      const dir = fromTop ? 1 : -1;
      ctx.strokeStyle = 'rgba(44,44,44,0.62)';
      ctx.lineWidth = i % 3 === 0 ? 3 : 1.6;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 5; s++) {
        vx += 9 + ((i * 5 + s * 7) % 11);
        vy += dir * (5 + ((i * 3 + s * 11) % 12));
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#3c3c3c';
    ctx.fillRect(0, 0, w, 4);
    ctx.fillRect(0, h - 4, w, 4);
  }, false);
  wingMembrane.wrapS = THREE.ClampToEdgeWrapping;
  wingMembrane.wrapT = THREE.ClampToEdgeWrapping;
  wingMembraneBump.wrapS = THREE.ClampToEdgeWrapping;
  wingMembraneBump.wrapT = THREE.ClampToEdgeWrapping;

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
    wingMembrane,
    wingMembraneBump,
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
      wingMembrane.dispose();
      wingMembraneBump.dispose();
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
  /** Monstrous Wings: true while the creature is gliding (wings held fully spread). */
  isGliding?: boolean;
  /** Monstrous Wings: 0..1 impulse from a fresh wing beat (downstroke then recover). */
  wingFlap?: number;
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

// ============================================================================
// MONSTROUS WINGS — shared materials, tattered membrane geometry and builders
// ============================================================================

/** Fully folded rest spread of the third-person wings (0..1). */
const WING_REST_SPREAD = 0.28;
/** Sweep back at rest / slight forward sweep when fully spread (radians, about Y). */
const WING_REST_YAW = 1.0;
const WING_SPREAD_YAW = 0.1;
/** Slight lift at rest (wings held up/back) / upward dihedral when fully spread (radians, about X). */
const WING_REST_DROOP = -0.16;
const WING_SPREAD_DIHEDRAL = 0.14;
/** Foreshortens (folds) the fan outboard at rest so the furled wings sit above the flanks. */
const WING_REST_SCALE_Z = 0.84;
/** Peak downstroke angle of a fresh wing beat (radians). */
const WING_FLAP_AMP = 0.82;

// Landing hands: the wings end in long two-segment forelimbs with 2-finger raptorial claws.
// In the rest pose they reach down to the floor and brace the body; in flight they fold away.
/** Segment lengths of the wing-hand, from the wing wrist to the planted palm. */
const WING_HAND_LEN_UPPER = 0.9;
const WING_HAND_LEN_LOWER = 0.84;
/** Height of the planted palm (claw base) above the floor: the hooked talons reach ~0.02-0.04 m. */
const WING_HAND_PALM_HEIGHT = 0.37;
/** Planted claw-base target in body-local coordinates (forward of the shoulder, outboard of the flank). */
const WING_HAND_PLANT_X = 0.62;
const WING_HAND_PLANT_OUT = 0.86;
/** Spread range over which the hands blend from planted (0) to tucked (1). */
const WING_HAND_TUCK_START = 0.34;
const WING_HAND_TUCK_END = 0.6;

const _wingDownAxis = new THREE.Vector3(0, -1, 0);
const _wingUpAxis = new THREE.Vector3(0, 1, 0);

interface WingHandHandle {
  base: THREE.Group;
  upper: THREE.Group;
  lower: THREE.Group;
  claws: THREE.Group;
  len1: number;
  len2: number;
}

interface MonstrousWingHandle {
  root: THREE.Group;
  sweep: THREE.Group;
  flap: THREE.Group;
  elbow: THREE.Group;
  wrist: THREE.Group;
  tipNode: THREE.Object3D;
  hand: WingHandHandle;
  scale: number;
}

interface FirstPersonWingHandle {
  root: THREE.Group;
  side: -1 | 1;
}

function createWingMembraneMaterial(textures?: SharedTextures): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#de7c30',
    map: textures?.wingMembrane ?? null,
    bumpMap: textures?.wingMembraneBump ?? null,
    bumpScale: 0.05,
    roughness: 0.76,
    metalness: 0.02,
    side: THREE.DoubleSide,
    vertexColors: true,
    emissive: new THREE.Color('#4d1a08'),
    emissiveIntensity: 0.16,
  });
}

function createWingArmMaterial(textures?: SharedTextures): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#463327',
    map: textures?.bone ?? null,
    normalMap: textures?.boneNormal ?? null,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: textures?.boneRough ?? null,
    roughness: 0.92,
    metalness: 0.05,
    vertexColors: true,
  });
}

/** Attaches a tapered bony segment (built along -Y) from `from` to `to`. */
function addWingSegment(
  parent: THREE.Object3D,
  from: THREE.Vector3,
  to: THREE.Vector3,
  rProximal: number,
  rDistal: number,
  mat: THREE.Material,
  segsLen = 7,
  segsRad = 6
): THREE.Mesh {
  const delta = to.clone().sub(from);
  const len = Math.max(0.001, delta.length());
  const mesh = new THREE.Mesh(
    createTaperedLimbGeo(len, rProximal, rDistal, 0.02, 0, segsLen, segsRad),
    mat
  );
  mesh.position.copy(from);
  mesh.quaternion.setFromUnitVectors(_wingDownAxis, delta.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Orients a +Y-built claw/thorn along `dir`, with an optional roll around its own axis. */
function orientWingClaw(
  mesh: THREE.Object3D,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  roll = 0
): void {
  mesh.position.copy(origin);
  mesh.quaternion.setFromUnitVectors(_wingUpAxis, dir.clone().normalize());
  if (roll !== 0) mesh.rotateY(roll);
}

/** Orients a mesh from local +Y to `yDir` and local +X to the projection of `xHint` (full basis, no roll drift). */
function orientWingBasis(mesh: THREE.Object3D, yDir: THREE.Vector3, xHint: THREE.Vector3): void {
  const y = yDir.clone().normalize();
  const x = xHint.clone().addScaledVector(y, -xHint.dot(y));
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/** Quaternion mapping local -Y onto `dir` (for the tapered hand segments). */
function wingQuatFromDown(dir: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  return out.setFromUnitVectors(_wingDownAxis, dir);
}

/** Quaternion mapping local +X onto `fwd` and local +Y onto `upHint` (for the planted/tucked claw frame). */
function wingQuatFromFwdUp(
  fwd: THREE.Vector3,
  upHint: THREE.Vector3,
  out: THREE.Quaternion
): THREE.Quaternion {
  const x = fwd.clone().normalize();
  const y = upHint.clone().addScaledVector(x, -upHint.dot(x));
  if (y.lengthSq() < 1e-6) y.set(0, 1, 0);
  y.normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/**
 * Builds one landing wing-hand: a long two-segment forelimb (upper arm + forearm) ending in a
 * 2-finger raptorial claw matching buildRaptorialForelimb (knuckle -> phalanx -> socket ->
 * hooked talon, plus an inner dewclaw spur and an elbow spur). The chain is authored along -Y
 * so applyMonstrousWingHandPose() can drive it with baked 2-bone IK: planted on the floor at
 * rest, folded back over the leading arm when gliding / beating.
 */
function buildWingHand(
  side: -1 | 1,
  armMat: THREE.Material,
  fleshMat: THREE.Material,
  clawMat: THREE.Material,
  spurMat: THREE.Material,
  len1: number,
  len2: number
): WingHandHandle {
  const base = new THREE.Group();
  base.name = side < 0 ? 'WingHand_L' : 'WingHand_R';

  const upper = new THREE.Group();
  base.add(upper);
  addWingSegment(upper, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -len1, 0), 0.088, 0.064, armMat, 11, 9);

  const lower = new THREE.Group();
  lower.position.set(0, -len1, 0);
  upper.add(lower);

  // Fleshy elbow knuckle + small back-swept condyle spur
  const elbowKnuckle = new THREE.Mesh(
    applyCavityAO(
      new THREE.DodecahedronGeometry(0.074, 1),
      (_x, y) => 0.58 + 0.42 * Math.max(0, y / 0.074)
    ),
    fleshMat
  );
  elbowKnuckle.scale.set(1.1, 0.9, 0.95);
  elbowKnuckle.castShadow = true;
  lower.add(elbowKnuckle);
  const elbowSpur = new THREE.Mesh(createCurvedClawGeo(0.16, 0.03, 0.55, 5, 5), spurMat);
  orientWingClaw(
    elbowSpur,
    new THREE.Vector3(0.02, 0.02, side * 0.05),
    new THREE.Vector3(0.32, 0.72, side * 0.62).normalize()
  );
  elbowSpur.castShadow = true;
  lower.add(elbowSpur);

  addWingSegment(lower, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -len2, 0), 0.07, 0.048, armMat, 11, 8);

  // Claw hub (palm) at the end of the forearm, carrying the 2-finger raptorial hand
  const claws = new THREE.Group();
  claws.position.set(0, -len2, 0);
  lower.add(claws);

  const palm = new THREE.Mesh(
    applyCavityAO(
      new THREE.DodecahedronGeometry(0.084, 1),
      (_x, y) => 0.58 + 0.42 * Math.max(0, y / 0.084)
    ),
    armMat
  );
  palm.scale.set(1.25, 0.85, 1.2);
  palm.castShadow = true;
  claws.add(palm);

  // 2-finger raptorial claws: knuckle -> phalanx -> talon socket -> hooked talon, splayed forward/outboard
  for (const fingerSide of [1, -1] as const) {
    const fingerRoot = new THREE.Group();
    fingerRoot.position.set(0.055, -0.01, side * fingerSide * 0.076);
    fingerRoot.rotation.y = -side * fingerSide * 0.22;
    claws.add(fingerRoot);

    const knuckle = new THREE.Mesh(
      applyCavityAO(new THREE.DodecahedronGeometry(0.044, 1)),
      fleshMat
    );
    knuckle.castShadow = true;
    fingerRoot.add(knuckle);

    addWingSegment(
      fingerRoot,
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.2, -0.085, 0),
      0.042,
      0.028,
      armMat,
      6,
      6
    );

    const talonSocket = new THREE.Mesh(createSocketCollarGeo(0.031, 0.056), fleshMat);
    orientWingClaw(talonSocket, new THREE.Vector3(0.2, -0.085, 0), new THREE.Vector3(0.9, -0.42, 0));
    fingerRoot.add(talonSocket);

    const talon = new THREE.Mesh(createCurvedClawGeo(0.38, 0.036, 0.95, 8, 6), clawMat);
    // Talon base axis keeps going forward/down; the hook curls further down into the floor.
    orientWingBasis(
      talon,
      new THREE.Vector3(0.9, -0.42, side * fingerSide * 0.1).normalize(),
      new THREE.Vector3(0, 1, 0)
    );
    talon.position.set(0.2, -0.085, 0);
    talon.castShadow = true;
    fingerRoot.add(talon);
  }

  // Inner dewclaw spur on the palm
  const dewclaw = new THREE.Mesh(createCurvedClawGeo(0.18, 0.026, 0.72, 6, 5), spurMat);
  orientWingBasis(
    dewclaw,
    new THREE.Vector3(0.62, -0.68, side * -0.38).normalize(),
    new THREE.Vector3(0.4, 0.75, 0).normalize()
  );
  dewclaw.position.set(0.02, 0.0, side * -0.078);
  dewclaw.castShadow = true;
  claws.add(dewclaw);

  return { base, upper, lower, claws, len1, len2 };
}

/**
 * Poses a wing-hand from the smoothed `spread` (0.28 rest -> 1.0 glide) and the wing-beat wave.
 * Planted (rest): baked 2-bone IK from the high wing wrist down to a floor target ahead/outboard,
 * with elbows bent and the 2-finger talons set on the floor (palm height follows the body's
 * breathing/crouch so the tips stay grounded). Tucked (glide / beat): folded back over the leading
 * arm like a wing claw, clear of the membrane. The two poses are blended with slerps, so the
 * spread lerp swings the hands down to plant and back up with a small reach/settle.
 */
function applyMonstrousWingHandPose(
  wing: MonstrousWingHandle,
  side: -1 | 1,
  spread: number,
  flapWave: number,
  time: number
): void {
  const hand = wing.hand;
  const s = THREE.MathUtils.clamp(spread, 0, 1);
  const scale = wing.scale;

  // Wrist position in bodyGroup-local coordinates (the wing root carries no rotation, so the
  // hand's local axes are the model axes: +X forward, +Y up, outboard = side * Z).
  wing.root.updateMatrix();
  wing.sweep.updateMatrix();
  wing.flap.updateMatrix();
  wing.wrist.updateMatrix();
  const chain = new THREE.Matrix4()
    .multiplyMatrices(wing.root.matrix, wing.sweep.matrix)
    .multiply(wing.flap.matrix)
    .multiply(wing.wrist.matrix);
  const P = new THREE.Vector3().setFromMatrixPosition(chain);
  const body = wing.root.parent;
  // Floor in body-local space: the model's ground plane the feet stand on (y = 0 in root space).
  // It tilts with the body on slopes, so the planted hands follow the terrain's pitch.
  const floorY = body ? -body.position.y : -0.8464;

  hand.base.position.copy(P).sub(wing.root.position);
  hand.base.quaternion.identity();

  const L1 = hand.len1;
  const L2 = hand.len2;

  // Tuck weight: 0 = planted (rest), 1 = folded away (gliding). The spread lerp drives the
  // swing down/up; a fresh wing beat also snaps the hands tucked.
  const tuckRaw = THREE.MathUtils.smoothstep(s, WING_HAND_TUCK_START, WING_HAND_TUCK_END);
  const tuck = Math.min(1, Math.max(tuckRaw, flapWave * 1.7));
  const plantW = 1 - tuck;

  // ---- Planted target: a floor point ahead/outboard; the palm follows the body's breath/crouch ----
  const settle = Math.sin(Math.PI * Math.min(1, tuckRaw / 0.3));
  const plantT = new THREE.Vector3(
    (WING_HAND_PLANT_X + 0.05 * settle) * scale,
    floorY + (WING_HAND_PALM_HEIGHT + 0.012 * settle) * scale,
    side * WING_HAND_PLANT_OUT * scale
  );
  // Elbow pole: splayed up/outboard/forward like a wyvern bracing on its wing-hands.
  const plantPole = new THREE.Vector3(0.05, 0.55, side * 0.83);

  // ---- Tucked target: a compact forward "Z" folded against the leading edge, relative to the wrist.
  //      The upper arm reaches forward/outboard above the leading spar; the forearm folds back to
  //      just over the wrist and the talons curl inboard, so each hand stays on its own side (no
  //      crossing over the back), clear of the membrane and low enough not to raise the silhouette.
  const tuckDir1 = new THREE.Vector3(0.55, 0.22, side * 0.8).normalize();
  const tuckDir2 = new THREE.Vector3(-0.6, 0.06, side * -0.8).normalize();
  const tuckElbow = new THREE.Vector3().copy(P).addScaledVector(tuckDir1, L1);
  const tuckClaw = new THREE.Vector3().copy(tuckElbow).addScaledVector(tuckDir2, L2);
  const q3t = wingQuatFromFwdUp(
    new THREE.Vector3(-0.55, 0.12, side * -0.83).normalize(),
    new THREE.Vector3(0.1, 1, 0),
    new THREE.Quaternion()
  );

  // ---- Blend the targets (not the joint angles) so the hand stays above the floor while it
  //      swings between the tucked fold and the planted brace, then solve one 2-bone IK. ----
  const target = new THREE.Vector3().copy(tuckClaw).lerp(plantT, plantW);
  // A little upward arc mid-swing keeps the claws clear of the ground until they plant.
  target.y += 0.09 * Math.sin(Math.PI * tuck) * scale;
  const pole = new THREE.Vector3().copy(tuckDir1).lerp(plantPole, plantW);
  const toT = target.sub(P);
  let dist = toT.length();
  if (dist < 1e-4) {
    toT.set(0, -1, 0);
    dist = 0.1;
  }
  const aim = toT.clone().divideScalar(dist);
  const reach = THREE.MathUtils.clamp(dist, Math.abs(L1 - L2) + 0.06, L1 + L2 - 0.02);
  const a = (L1 * L1 - L2 * L2 + reach * reach) / (2 * reach);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const perp = pole.addScaledVector(aim, -pole.dot(aim));
  if (perp.lengthSq() < 1e-6) perp.set(0, 1, 0);
  perp.normalize();
  const elbow = new THREE.Vector3().copy(P).addScaledVector(aim, a).addScaledVector(perp, h);
  const reachT = new THREE.Vector3().copy(P).addScaledVector(aim, reach);
  const dir1 = elbow.clone().sub(P).normalize();
  const dir2 = reachT.clone().sub(elbow).normalize();
  const q1 = wingQuatFromDown(dir1, new THREE.Quaternion());
  const q2 = wingQuatFromDown(dir2, new THREE.Quaternion());
  // At rest the talons keep the model axes (authored forward/down); in flight they rotate with the fold.
  const q3 = new THREE.Quaternion().slerp(q3t, tuck);
  hand.upper.quaternion.copy(q1);
  hand.lower.quaternion.copy(q1).invert().multiply(q2);
  hand.claws.quaternion.copy(q2).invert().multiply(q3);
  // Subtle planted "press": the elbows ease with breathing while grounded (vanishes when tucked).
  void time;
}

interface MembranePanelOpts {
  /** Fan apex (wrist), in the same local frame as the two tips. */
  wrist: THREE.Vector3;
  tipA: THREE.Vector3;
  tipB: THREE.Vector3;
  /** Trailing-length multiplier (panels differ -> uneven, ragged trailing edge). */
  len: number;
  /** Scallop depth between the two spars. */
  dip: number;
  /** Pointed tatters / notches: [v centre, amplitude, gaussian width]. */
  tears: Array<[number, number, number]>;
  billowDir: THREE.Vector3;
  billow: number;
  /** Distances from the wing root mapped to the dark-root -> sunlit-tip vertex-colour ramp. */
  shadeStart: number;
  shadeEnd: number;
  rows?: number;
  cols?: number;
}

/**
 * Builds one curved, tattered membrane panel fanning from the wrist between two spars.
 * The trailing edge is a wavy/notched curve (differing per panel), with pointed tatters and
 * V-notches; the sheet is cambered for a leathery billow. Vertex colours bake a warm
 * root-to-tip gradient plus darker veins hugging the spar edges; UVs map to the shared
 * wing-membrane canvas texture.
 */
function createMembranePanelGeo(opts: MembranePanelOpts): THREE.BufferGeometry {
  const { wrist, tipA, tipB, len, dip, tears, billowDir, billow, shadeStart, shadeEnd } = opts;
  const rows = opts.rows ?? 7;
  const cols = opts.cols ?? 13;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const ra = tipA.clone().sub(wrist);
  const rb = tipB.clone().sub(wrist);
  const bulge = billowDir.clone().normalize().multiplyScalar(billow);
  const colCount = cols + 1;

  for (let i = 0; i <= rows; i++) {
    const u = i / rows; // 0 at the wrist -> 1 at the trailing edge
    for (let j = 0; j <= cols; j++) {
      const v = j / cols; // across between spar A (0) and spar B (1)
      let trail = len * (1 - dip * Math.sin(Math.PI * v));
      for (let t = 0; t < tears.length; t++) {
        const [tc, amp, w] = tears[t];
        const d = (v - tc) / w;
        trail += len * amp * Math.exp(-d * d);
      }
      const r = (0.05 + 0.95 * u) * trail;
      const x0 = wrist.x + (ra.x + (rb.x - ra.x) * v) * r;
      const y0 = wrist.y + (ra.y + (rb.y - ra.y) * v) * r;
      const z0 = wrist.z + (ra.z + (rb.z - ra.z) * v) * r;
      // Gentle billow/camber: arches mid-panel, flattening onto the spars at v = 0 / 1
      const arch = Math.sin(Math.PI * u) * (0.25 + 0.75 * Math.sin(Math.PI * v));
      const x = x0 + bulge.x * arch;
      const y = y0 + bulge.y * arch;
      const z = z0 + bulge.z * arch;
      positions.push(x, y, z);
      uvs.push(Math.min(1, r / 1.3), v);

      // Root-to-tip warm gradient + darker veins hugging the spars
      const dist = Math.hypot(x, y, z);
      const rootF = Math.max(0, Math.min(1, (dist - shadeStart) / Math.max(0.001, shadeEnd - shadeStart)));
      const lum = 0.62 + 0.58 * rootF;
      const edge = Math.min(v, 1 - v);
      const vein = 0.66 + 0.34 * Math.min(1, edge / 0.17);
      colors.push(
        Math.min(1.6, lum * vein * 1.06),
        Math.min(1.6, lum * vein * (0.84 + 0.1 * rootF)),
        Math.min(1.6, lum * vein * (0.7 + 0.08 * rootF))
      );
    }
  }

  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const i0 = i * colCount + j;
      const i1 = i0 + colCount;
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

interface MembranePanelSpec {
  a: THREE.Vector3;
  b: THREE.Vector3;
  len: number;
  dip: number;
  tears: Array<[number, number, number]>;
}

/**
 * Third-person monstrous wing (one side), authored in the fully spread frame:
 * dark bony arm (root -> elbow -> wrist) with leading-edge thorns, 4 long finger spars
 * with hooked tips, 4 tattered membrane panels, and 2 nails + 1 large curved claw at the wrist.
 * Animate via applyMonstrousWingPose(); `root` is exposed as the rig's arm group.
 */
function buildMonstrousWing(
  side: -1 | 1,
  membraneMat: THREE.Material,
  armMat: THREE.Material,
  clawMat: THREE.Material,
  scale = 1,
  handArmMat: THREE.Material = armMat,
  handFleshMat: THREE.Material = armMat,
  handClawMat: THREE.Material = clawMat,
  handSpurMat: THREE.Material = clawMat
): MonstrousWingHandle {
  const root = new THREE.Group();
  root.name = side < 0 ? 'MonstrousWing_L' : 'MonstrousWing_R';
  const sweep = new THREE.Group();
  sweep.name = 'WingSweep';
  root.add(sweep);
  const flap = new THREE.Group();
  flap.name = 'WingFlap';
  sweep.add(flap);

  // Authored in the fully spread frame: +X forward, +Y up, outboard = side * Z.
  const P = (x: number, y: number, out: number) =>
    new THREE.Vector3(x * scale, y * scale, side * out * scale);

  const S = P(0, 0, 0);
  const E = P(0.0, 0.3, 0.34);
  const W = P(0.03, 0.46, 0.62);
  const T1 = P(0.08, 0.54, 1.56); // leading (outer/top) finger tip
  const T2 = P(-0.32, 0.44, 1.52);
  const T3 = P(-0.62, 0.28, 1.32);
  const T4 = P(-0.74, 0.1, 0.98); // innermost trailing finger tip
  const I = P(-0.3, 0.06, 0.16); // inner membrane anchor near the shoulder/flank

  // Shoulder socket + two dark shoulder spurs at the wing root
  const shoulderSocket = new THREE.Mesh(createSocketCollarGeo(0.085 * scale, 0.12 * scale), armMat);
  orientWingClaw(shoulderSocket, S.clone(), E.clone().sub(S));
  flap.add(shoulderSocket);

  const spurSpecs: Array<{ dir: THREE.Vector3; len: number; r: number; curve: number }> = [
    { dir: P(-0.1, 0.86, 0.46), len: 0.36, r: 0.05, curve: 0.55 },
    { dir: P(-0.42, 0.8, 0.34), len: 0.27, r: 0.04, curve: 0.5 },
  ];
  for (const spurSpec of spurSpecs) {
    const spur = new THREE.Mesh(
      createCurvedClawGeo(spurSpec.len * scale, spurSpec.r * scale, spurSpec.curve, 6, 5),
      armMat
    );
    orientWingClaw(spur, P(0.0, 0.03, 0.03), spurSpec.dir);
    spur.castShadow = true;
    flap.add(spur);
  }

  // Dark bony wing arm: shoulder -> humerus -> elbow -> forearm -> wrist
  addWingSegment(flap, S, E, 0.064 * scale, 0.046 * scale, armMat, 7, 7);
  addWingSegment(flap, E, W, 0.048 * scale, 0.03 * scale, armMat, 7, 6);

  const elbow = new THREE.Group();
  elbow.position.copy(E);
  flap.add(elbow);
  const elbowKnuckle = new THREE.Mesh(
    applyCavityAO(
      new THREE.DodecahedronGeometry(0.055 * scale, 0),
      (_x, y) => 0.56 + 0.44 * Math.max(0, y / (0.055 * scale))
    ),
    armMat
  );
  elbowKnuckle.castShadow = true;
  elbow.add(elbowKnuckle);

  const wrist = new THREE.Group();
  wrist.position.copy(W);
  flap.add(wrist);
  const wristKnuckle = new THREE.Mesh(
    applyCavityAO(
      new THREE.DodecahedronGeometry(0.068 * scale, 0),
      (_x, y) => 0.58 + 0.42 * Math.max(0, y / (0.068 * scale))
    ),
    armMat
  );
  wristKnuckle.scale.set(1.05, 0.95, 1.0);
  wristKnuckle.castShadow = true;
  wrist.add(wristKnuckle);

  // 4 long finger spars radiating from the wrist, each ending in a small hooked claw
  const fingerTips = [T1, T2, T3, T4];
  for (let i = 0; i < fingerTips.length; i++) {
    const T = fingerTips[i];
    addWingSegment(flap, W, T, 0.03 * scale, 0.008 * scale, armMat, 8, 5);
    const dir = T.clone().sub(W).normalize();
    const hook = new THREE.Mesh(
      createCurvedClawGeo((0.16 - i * 0.015) * scale, 0.021 * scale, 0.86, 6, 5),
      clawMat
    );
    orientWingClaw(hook, T.clone().addScaledVector(dir, -0.025 * scale), dir);
    hook.castShadow = true;
    flap.add(hook);
  }

  // Thorns/spikes along the leading edge (humerus, forearm and the leading finger)
  const addThorn = (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    len: number,
    baseR: number,
    curve: number
  ) => {
    const thorn = new THREE.Mesh(createCurvedClawGeo(len * scale, baseR * scale, curve, 5, 5), armMat);
    orientWingClaw(thorn, origin, dir);
    thorn.castShadow = true;
    flap.add(thorn);
  };
  const leadThornDir = (seed: number) =>
    new THREE.Vector3(
      0.1 + 0.06 * Math.sin(seed * 5.1),
      0.86,
      side * (0.44 + 0.08 * Math.cos(seed * 4.3))
    ).normalize();
  const addThornsAlong = (
    from: THREE.Vector3,
    to: THREE.Vector3,
    count: number,
    baseLen: number,
    seed: number
  ) => {
    for (let i = 0; i < count; i++) {
      const t = (i + 0.6) / (count + 0.4);
      const p = from.clone().lerp(to, t);
      p.y += 0.02 * scale;
      p.z += side * 0.02 * scale;
      addThorn(p, leadThornDir(seed + i), baseLen + (i % 2) * 0.04, 0.03, 0.42);
    }
  };
  addThornsAlong(S, E, 2, 0.25, 0.4);
  addThornsAlong(E, W, 2, 0.23, 1.7);
  addThornsAlong(W, T1, 3, 0.21, 3.1);

  // 2 nails + 1 large curved claw hook clustered at the wrist top (clearly visible from side & back)
  const bigClaw = new THREE.Mesh(createCurvedClawGeo(0.42 * scale, 0.046 * scale, 0.95, 8, 6), clawMat);
  orientWingClaw(
    bigClaw,
    W.clone().add(new THREE.Vector3(0.0, 0.045 * scale, side * 0.02 * scale)),
    new THREE.Vector3(0.18, 0.84, side * 0.5).normalize()
  );
  bigClaw.castShadow = true;
  flap.add(bigClaw);

  const nailSpecs: Array<{ off: THREE.Vector3; dir: THREE.Vector3; len: number }> = [
    {
      off: new THREE.Vector3(0.07, 0.015, side * 0.07),
      dir: new THREE.Vector3(0.55, 0.72, side * 0.42).normalize(),
      len: 0.23,
    },
    {
      off: new THREE.Vector3(-0.06, 0.02, side * 0.06),
      dir: new THREE.Vector3(-0.3, 0.83, side * 0.46).normalize(),
      len: 0.2,
    },
  ];
  for (const nailSpec of nailSpecs) {
    const nail = new THREE.Mesh(
      createCurvedClawGeo(nailSpec.len * scale, 0.025 * scale, 0.26, 6, 5),
      clawMat
    );
    orientWingClaw(nail, W.clone().addScaledVector(nailSpec.off, scale), nailSpec.dir);
    nail.castShadow = true;
    flap.add(nail);
  }

  // 4 tattered membrane panels: differing trailing lengths + pointed tatters/V-notches
  const panels: MembranePanelSpec[] = [
    { a: T1, b: T2, len: 1.02, dip: 0.26, tears: [[0.38, 0.2, 0.085], [0.7, -0.26, 0.075]] },
    { a: T2, b: T3, len: 0.96, dip: 0.24, tears: [[0.28, -0.22, 0.08], [0.58, 0.22, 0.09]] },
    { a: T3, b: T4, len: 0.9, dip: 0.28, tears: [[0.4, 0.24, 0.09], [0.72, -0.24, 0.08]] },
    { a: T4, b: I, len: 0.86, dip: 0.2, tears: [[0.36, 0.2, 0.1], [0.66, -0.2, 0.09]] },
  ];
  for (const panel of panels) {
    const geo = createMembranePanelGeo({
      wrist: W,
      tipA: panel.a,
      tipB: panel.b,
      len: panel.len,
      dip: panel.dip,
      tears: panel.tears,
      billowDir: new THREE.Vector3(0.34, 0.92, 0),
      billow: 0.075 * scale,
      shadeStart: 0.55 * scale,
      shadeEnd: 1.78 * scale,
    });
    const membrane = new THREE.Mesh(geo, membraneMat);
    membrane.castShadow = true;
    membrane.receiveShadow = true;
    flap.add(membrane);
  }

  const tipNode = new THREE.Object3D();
  tipNode.position.copy(T1);
  flap.add(tipNode);

  // Landing wing-hand: a long two-segment forelimb with a 2-finger raptorial claw, hung off the
  // wing root (not the swinging flap) so its planted pose can be solved in model axes.
  const hand = buildWingHand(
    side,
    handArmMat,
    handFleshMat,
    handClawMat,
    handSpurMat,
    WING_HAND_LEN_UPPER * scale,
    WING_HAND_LEN_LOWER * scale
  );
  root.add(hand.base);

  const handle: MonstrousWingHandle = {
    root,
    sweep,
    flap,
    elbow,
    wrist,
    tipNode,
    hand,
    scale,
  };
  applyMonstrousWingPose(handle, side, WING_REST_SPREAD, 0, 0);
  return handle;
}

/**
 * Poses a third-person wing from the smoothed `spread` (0.28 rest -> 1.0 gliding) and the
 * downstroke wave `flapWave` (radians, 0..~0.82). Rest: furled back/up over the flanks and
 * foreshortened; gliding: extended outboard with a slight upward dihedral and slight forward
 * sweep. Subtle idle sway keeps the furled wings alive.
 */
function applyMonstrousWingPose(
  wing: MonstrousWingHandle,
  side: -1 | 1,
  spread: number,
  flapWave: number,
  time: number
): void {
  const s = THREE.MathUtils.clamp(spread, 0, 1);
  const idle = 1 - s * 0.55;
  const yaw =
    THREE.MathUtils.lerp(-WING_REST_YAW, WING_SPREAD_YAW, s) -
    0.14 * flapWave +
    Math.sin(time * 0.85 + side * 0.7) * 0.035 * idle;
  const roll =
    THREE.MathUtils.lerp(WING_REST_DROOP, -WING_SPREAD_DIHEDRAL, s) +
    flapWave +
    Math.sin(time * 1.25 + side * 0.4) * 0.03 * idle;
  wing.sweep.rotation.y = side * yaw;
  wing.flap.rotation.x = side * roll;
  wing.flap.rotation.z = side * Math.sin(time * 1.05 + side * 1.3) * 0.022 * idle;
  wing.flap.scale.set(1, 1, THREE.MathUtils.lerp(WING_REST_SCALE_Z, 1, s));
  wing.root.position.set(
    0.30 - 0.02 * (1 - s) + Math.sin(time * 0.7 + side * 0.9) * 0.008 * idle,
    0.10 + 0.11 * (1 - s) + Math.sin(time * 1.1 + side * 0.5) * 0.006 * idle,
    side * (0.26 + 0.15 * (1 - s))
  );
  applyMonstrousWingHandPose(wing, side, spread, flapWave, time);
}

/**
 * First-person monstrous wing edge (one side), authored in camera-local spread coordinates
 * (outboard = side * X, -Z forward) so the wing frames the lower-left / lower-right edge of
 * the view: dark arm spar + 2 finger spars with hooks, 2 nails + 1 big curved claw at the
 * wrist top, a leading thorn, and 2 tattered membrane panels.
 */
function buildFirstPersonWing(
  side: -1 | 1,
  membraneMat: THREE.Material,
  armMat: THREE.Material,
  clawMat: THREE.Material
): FirstPersonWingHandle {
  const root = new THREE.Group();
  root.name = side < 0 ? 'FP_MonstrousWing_L' : 'FP_MonstrousWing_R';

  const P = (out: number, y: number, fwd: number) => new THREE.Vector3(side * out, y, fwd);
  const S = P(0, 0, 0);
  const E = P(0.15, 0.14, -0.11);
  const W = P(0.27, 0.33, -0.24);
  const T1 = P(0.66, 0.62, -0.4);
  const T2 = P(0.58, 0.16, -0.42);
  const I = P(0.08, -0.3, -0.08);

  addWingSegment(root, S, E, 0.05, 0.036, armMat, 7, 7);
  addWingSegment(root, E, W, 0.036, 0.024, armMat, 7, 6);

  const wristKnuckle = new THREE.Mesh(
    applyCavityAO(new THREE.DodecahedronGeometry(0.052, 0), (_x, y) => 0.56 + 0.44 * Math.max(0, y / 0.052)),
    armMat
  );
  wristKnuckle.position.copy(W);
  wristKnuckle.castShadow = true;
  root.add(wristKnuckle);

  // 2 finger spars framing the edge of the view; the leading spar ends in a hooked claw
  addWingSegment(root, W, T1, 0.028, 0.009, armMat, 8, 6);
  addWingSegment(root, W, T2, 0.024, 0.008, armMat, 8, 6);
  {
    const dir = T1.clone().sub(W).normalize();
    const hook = new THREE.Mesh(createCurvedClawGeo(0.22, 0.024, 0.85, 6, 5), clawMat);
    orientWingClaw(hook, T1.clone().addScaledVector(dir, -0.03), dir);
    hook.castShadow = true;
    root.add(hook);
  }

  // 2 nails + 1 larger curved claw at the wrist
  const bigClaw = new THREE.Mesh(createCurvedClawGeo(0.44, 0.042, 0.95, 8, 6), clawMat);
  orientWingClaw(
    bigClaw,
    W.clone().add(new THREE.Vector3(0, 0.04, 0)),
    new THREE.Vector3(side * 0.34, 0.82, -0.42).normalize()
  );
  bigClaw.castShadow = true;
  root.add(bigClaw);
  const nailSpecs: Array<{ off: THREE.Vector3; dir: THREE.Vector3; len: number; r: number }> = [
    {
      off: new THREE.Vector3(side * 0.06, 0.02, -0.02),
      dir: new THREE.Vector3(side * 0.55, 0.68, -0.44).normalize(),
      len: 0.22,
      r: 0.022,
    },
    {
      off: new THREE.Vector3(side * -0.05, 0.03, -0.03),
      dir: new THREE.Vector3(side * -0.08, 0.86, -0.38).normalize(),
      len: 0.19,
      r: 0.02,
    },
  ];
  for (const nailSpec of nailSpecs) {
    const nail = new THREE.Mesh(createCurvedClawGeo(nailSpec.len, nailSpec.r, 0.28, 6, 5), clawMat);
    orientWingClaw(nail, W.clone().add(nailSpec.off), nailSpec.dir);
    nail.castShadow = true;
    root.add(nail);
  }

  // Leading-edge thorn on the humerus
  const thorn = new THREE.Mesh(createCurvedClawGeo(0.22, 0.028, 0.42, 5, 5), armMat);
  orientWingClaw(
    thorn,
    S.clone().lerp(E, 0.62).add(new THREE.Vector3(0, 0.02, 0)),
    new THREE.Vector3(side * 0.48, 0.82, -0.16).normalize()
  );
  thorn.castShadow = true;
  root.add(thorn);

  // 2 tattered membrane panels fanning from the wrist along the screen edge
  const panels: MembranePanelSpec[] = [
    { a: T1, b: T2, len: 0.98, dip: 0.24, tears: [[0.4, 0.2, 0.09], [0.72, -0.24, 0.08]] },
    { a: T2, b: I, len: 0.94, dip: 0.22, tears: [[0.36, -0.2, 0.09], [0.66, 0.22, 0.09]] },
  ];
  for (const panel of panels) {
    const geo = createMembranePanelGeo({
      wrist: W,
      tipA: panel.a,
      tipB: panel.b,
      len: panel.len,
      dip: panel.dip,
      tears: panel.tears,
      billowDir: new THREE.Vector3(side * 0.28, 0.82, -0.3),
      billow: 0.06,
      shadeStart: 0.3,
      shadeEnd: 1.18,
    });
    const membrane = new THREE.Mesh(geo, membraneMat);
    membrane.castShadow = true;
    membrane.receiveShadow = true;
    root.add(membrane);
  }

  applyFirstPersonWingPose({ root, side }, 0, 0, 0);
  return { root, side };
}

/**
 * Poses a first-person wing: tucked low and near the edge at rest, raised and spread wider
 * toward the screen edges while gliding, with a quick downstroke/recover on a wing beat.
 */
function applyFirstPersonWingPose(
  wing: FirstPersonWingHandle,
  spread: number,
  flapWave: number,
  time: number
): void {
  const side = wing.side;
  const s = THREE.MathUtils.clamp(spread, 0, 1);
  const idle = 1 - s * 0.5;
  wing.root.position.set(
    side * (0.42 + 0.12 * s + Math.sin(time * 1.7 + side * 0.6) * 0.008 * idle),
    -0.34 + 0.05 * s - 0.06 * flapWave + Math.sin(time * 1.15 + side * 0.3) * 0.008 * idle,
    -0.52 - 0.06 * s
  );
  wing.root.rotation.set(
    -0.1 + 0.06 * s + 0.26 * flapWave,
    side * (0.14 * (1 - s) - 0.22 * s),
    side * (-0.3 * (1 - s) + 0.3 * s - 0.55 * flapWave)
  );
  wing.root.scale.setScalar(0.94 + 0.06 * s);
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
  // 6. FORELIMBS — RAPTORIAL 2-FINGER CLAWS / CLASSIC CLAWS / MONSTROUS WINGS
  // =========================================================================
  const isWinged = limbCfg.forelimbType === 'monstrous_wings';
  const wingMembraneMat = isWinged ? createWingMembraneMaterial(textures) : null;
  const wingArmMat = isWinged ? createWingArmMaterial(textures) : null;
  let wingLeft: MonstrousWingHandle | null = null;
  let wingRight: MonstrousWingHandle | null = null;
  let leftArmHandle: RaptorialArmHandle;
  let rightArmHandle: RaptorialArmHandle;

  if (isWinged && wingMembraneMat && wingArmMat) {
    // Monstrous Wings replace the clawed forelimbs entirely; the wing roots sit high on the upper back.
    wingLeft = buildMonstrousWing(
      -1,
      wingMembraneMat,
      wingArmMat,
      boneMat,
      1,
      chitinMat,
      fleshMat,
      spikeMat,
      boneMat
    );
    wingRight = buildMonstrousWing(
      1,
      wingMembraneMat,
      wingArmMat,
      boneMat,
      1,
      chitinMat,
      fleshMat,
      spikeMat,
      boneMat
    );
    bodyGroup.add(wingLeft.root, wingRight.root);
    leftArmHandle = {
      shoulder: wingLeft.root,
      elbow: wingLeft.elbow,
      wrist: wingLeft.wrist,
      tipNode: wingLeft.tipNode,
    };
    rightArmHandle = {
      shoulder: wingRight.root,
      elbow: wingRight.elbow,
      wrist: wingRight.wrist,
      tipNode: wingRight.tipNode,
    };
  } else {
    leftArmHandle =
      limbCfg.forelimbType === 'raptorial_2finger'
        ? buildRaptorialForelimb(-1, chitinMat, fleshMat, spikeMat, boneMat, 0.92)
        : buildLegacyClawAssembly(appearance.clawStyle, chitinMat, fleshMat, spikeMat, 0.92);
    leftArmHandle.shoulder.position.set(0.32, -0.02, -0.28);
    bodyGroup.add(leftArmHandle.shoulder);

    rightArmHandle =
      limbCfg.forelimbType === 'raptorial_2finger'
        ? buildRaptorialForelimb(1, chitinMat, fleshMat, spikeMat, boneMat, 0.92)
        : buildLegacyClawAssembly(appearance.clawStyle, chitinMat, fleshMat, spikeMat, 0.92);
    rightArmHandle.shoulder.position.set(0.32, -0.02, 0.28);
    bodyGroup.add(rightArmHandle.shoulder);
  }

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
  let monstrousWingSpread = WING_REST_SPREAD;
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
      dt = 1 / 60,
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
      isGliding = false,
      wingFlap = 0,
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

      // Forelimb animation — monstrous wings use spread/fold + wing-beat; claws keep the slash swing
      if (isWinged && wingLeft && wingRight) {
        const flapImpulse = THREE.MathUtils.clamp(wingFlap, 0, 1);
        const flapPhase = 1 - flapImpulse; // 0 at trigger -> 1 when the beat is spent (~0.385 s)
        // Fast downstroke (first ~38% of the beat) then a softer recover, like a real wing beat.
        const flapDown =
          flapPhase < 0.38
            ? Math.sin((flapPhase / 0.38) * Math.PI * 0.5)
            : Math.cos(((flapPhase - 0.38) / 0.62) * Math.PI * 0.5);
        const flapWave = flapImpulse > 0.001 ? flapDown * WING_FLAP_AMP : 0;

        // Rest 0.28 -> 1.0 while gliding; ~0.55 airborne without gliding (detected from the
        // terrain elevation the engine passes via worldPos + groundHeightAt; editor preview has neither).
        let wingTarget = isGliding ? 1.0 : WING_REST_SPREAD;
        if (!isGliding) {
          let wingElevation = -1;
          if (worldPos && groundHeightAt) {
            wingElevation = worldPos.y - groundHeightAt(worldPos.x, worldPos.z);
          }
          const airborneWing = treadmillMode && wingElevation > 0.35;
          if (airborneWing) wingTarget = 0.55;
        }
        if (flapImpulse > 0.001) {
          // A fresh beat snaps the wings open for the downstroke before they settle back.
          wingTarget = Math.max(wingTarget, 0.55 + 0.45 * Math.min(1, flapImpulse * 1.5));
        }
        monstrousWingSpread = THREE.MathUtils.damp(monstrousWingSpread, wingTarget, 7.5, safeDt);
        // The hands are planted in the model's own ground plane, which tilts with the body
        // (bodyGroup.rotation.z = slopePitch), so they follow the slope without extra terrain IK.
        applyMonstrousWingPose(wingLeft, -1, monstrousWingSpread, flapWave, time);
        applyMonstrousWingPose(wingRight, 1, monstrousWingSpread, flapWave, time);
      } else if (slashTimer > 0) {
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
    /** Monstrous Wings: true while gliding (wing edges spread wide toward the screen edges). */
    isGliding?: boolean;
    /** Monstrous Wings: 0..1 impulse from a fresh wing beat. */
    wingFlap?: number;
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
  const isWinged = appearance.limbs.forelimbType === 'monstrous_wings';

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

  let leftArm: THREE.Group;
  let rightArm: THREE.Group;
  let fpWingLeft: FirstPersonWingHandle | null = null;
  let fpWingRight: FirstPersonWingHandle | null = null;
  if (isWinged) {
    // Monstrous Wings replace the clawed arms: dark wing spars + tattered membrane frame the view edges.
    const fpWingMembraneMat = createWingMembraneMaterial(textures);
    const fpWingArmMat = createWingArmMaterial(textures);
    fpWingLeft = buildFirstPersonWing(-1, fpWingMembraneMat, fpWingArmMat, clawMat);
    fpWingRight = buildFirstPersonWing(1, fpWingMembraneMat, fpWingArmMat, clawMat);
    leftArm = fpWingLeft.root;
    rightArm = fpWingRight.root;
    root.add(leftArm, rightArm);
  } else {
    leftArm = makeFPArm(-1);
    rightArm = makeFPArm(1);
    root.add(leftArm, rightArm);
  }
  let fpWingSpread = 0;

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
      isGliding = false,
      wingFlap = 0,
    }) => {
      const brace = eggLayProgress > 0 && eggLayProgress < 1 ? Math.sin(eggLayProgress * Math.PI) : 0;
      const bobAmp = (isSprinting ? 0.036 : 0.022) * speedRatio + 0.004;
      const bobFreq = isSprinting ? 2.5 : 2.0;
      const bobY = Math.sin(gaitPhase * bobFreq) * bobAmp;
      const bobX = Math.cos(gaitPhase * bobFreq * 0.5) * bobAmp * 0.7;
      const climbPitch = (isClimbing ? 0.35 : 0) - brace * 0.16;

      if (isWinged && fpWingLeft && fpWingRight) {
        // Monstrous wing edges: tucked low at the screen edges at rest, raised and spread wider
        // toward the edges while gliding, with a quick downstroke/recover on a wing beat.
        const fpDt = 1 / 60;
        const flapImpulse = THREE.MathUtils.clamp(wingFlap, 0, 1);
        const flapPhase = 1 - flapImpulse;
        const flapDown =
          flapPhase < 0.38
            ? Math.sin((flapPhase / 0.38) * Math.PI * 0.5)
            : Math.cos(((flapPhase - 0.38) / 0.62) * Math.PI * 0.5);
        const flapWave = flapImpulse > 0.001 ? flapDown * WING_FLAP_AMP : 0;
        let wingTarget = isGliding ? 1 : 0;
        if (flapImpulse > 0.001) {
          wingTarget = Math.max(wingTarget, 0.55 + 0.45 * Math.min(1, flapImpulse * 1.5));
        }
        fpWingSpread = THREE.MathUtils.damp(fpWingSpread, wingTarget, 8, fpDt);
        applyFirstPersonWingPose(fpWingLeft, fpWingSpread, flapWave, time);
        applyFirstPersonWingPose(fpWingRight, fpWingSpread, flapWave, time);
      } else {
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

// ---------------------------------------------------------------------------
// Site-501 lab props — local helpers only (no existing prop is touched).
// Canvas textures are created per prop and disposed through the material that
// owns them when the engine's disposeObject3D() runs, so nothing leaks.
// ---------------------------------------------------------------------------

function propRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makePropCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

/** Centres `text` on (cx, cy), shrinking the font until it fits maxWidth. */
function fillPropText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  preferredPx: number,
  fontFamily: string,
  weight = 900
): void {
  let px = preferredPx;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  while (px > 10) {
    ctx.font = `${weight} ${px}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    px -= 2;
  }
  ctx.fillText(text, cx, cy);
}

/** Makes a material dispose the per-prop canvas textures it owns as well. */
function ownPropTextures(
  material: THREE.Material,
  ...owned: Array<THREE.Texture | null | undefined>
): void {
  const list = owned.filter((t): t is THREE.Texture => !!t);
  if (!list.length) return;
  const baseDispose = material.dispose.bind(material);
  material.dispose = () => {
    baseDispose();
    for (const tex of list) tex.dispose();
  };
}

interface PropInstance {
  p: [number, number, number];
  r?: [number, number, number];
  s?: number | [number, number, number];
}

/** One InstancedMesh for repeated bolts, ice shards, leaves or keys. */
function buildPropInstances(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  instances: PropInstance[],
  castShadow = false
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
  const dummy = new THREE.Object3D();
  instances.forEach((inst, i) => {
    dummy.position.set(inst.p[0], inst.p[1], inst.p[2]);
    if (inst.r) dummy.rotation.set(inst.r[0], inst.r[1], inst.r[2]);
    else dummy.rotation.set(0, 0, 0);
    if (typeof inst.s === 'number') dummy.scale.setScalar(inst.s);
    else if (inst.s) dummy.scale.set(inst.s[0], inst.s[1], inst.s[2]);
    else dummy.scale.setScalar(1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  return mesh;
}

/** True lowest vertex of a subtree, including InstancedMesh instances. */
function lowestPropVertexY(root: THREE.Object3D): number {
  root.updateWorldMatrix(true, true);
  const v = new THREE.Vector3();
  const im = new THREE.Matrix4();
  const wm = new THREE.Matrix4();
  let minY = Infinity;
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!(mesh as unknown as { isMesh?: boolean }).isMesh) return;
    const position = mesh.geometry?.getAttribute('position');
    if (!position) return;
    const inst = child as unknown as THREE.InstancedMesh;
    const isInst = !!(inst as unknown as { isInstancedMesh?: boolean }).isInstancedMesh;
    const count = isInst ? inst.count : 1;
    for (let i = 0; i < count; i++) {
      wm.copy(mesh.matrixWorld);
      if (isInst) {
        inst.getMatrixAt(i, im);
        wm.multiply(im);
      }
      for (let p = 0; p < position.count; p++) {
        v.fromBufferAttribute(position as THREE.BufferAttribute, p).applyMatrix4(wm);
        if (v.y < minY) minY = v.y;
      }
    }
  });
  return minY;
}

/**
 * Grounds the prop exactly: any child dipping below y = 0 (moss, shards, a
 * cable) is nudged up on its own, so the plinth/foot stays planted at y = 0.
 */
function settlePropOnGround(group: THREE.Group): void {
  group.updateMatrixWorld(true);
  for (const child of group.children) {
    const minY = lowestPropVertexY(child);
    if (Number.isFinite(minY) && minY < -0.0005) child.position.y -= minY;
  }
  group.updateMatrixWorld(true);
}

/** Worn amber/black hazard striping; 4 stripe pairs per tile. */
function makePropHazardTexture(repeatX = 4, repeatY = 1): THREE.CanvasTexture | null {
  return makePropCanvasTexture(
    256,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#131817';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d8a128';
      const stripe = 32;
      for (let x = -h; x < w + h; x += stripe * 2) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + stripe, h);
        ctx.lineTo(x + stripe + h, 0);
        ctx.lineTo(x + h, 0);
        ctx.closePath();
        ctx.fill();
      }
      // chipped, dirty paint
      const rnd = propRand(5011);
      for (let i = 0; i < 34; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const rw = 6 + rnd() * 34;
        const rh = 2 + rnd() * 8;
        ctx.fillStyle = `rgba(18, 21, 20, ${0.18 + rnd() * 0.38})`;
        ctx.fillRect(x - rw / 2, y - rh / 2, rw, rh);
      }
      const edge = ctx.createLinearGradient(0, 0, 0, h);
      edge.addColorStop(0, 'rgba(8, 10, 9, 0.6)');
      edge.addColorStop(0.28, 'rgba(8, 10, 9, 0)');
      edge.addColorStop(0.74, 'rgba(8, 10, 9, 0)');
      edge.addColorStop(1, 'rgba(8, 10, 9, 0.62)');
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, w, h);
    },
    repeatX,
    repeatY
  );
}

/** Stencilled steel plate: "SCP-50109802" (main line) + vault sub-line. */
function makePropStencilTexture(): THREE.CanvasTexture | null {
  return makePropCanvasTexture(1024, 256, (ctx, w, h) => {
    const plate = ctx.createLinearGradient(0, 0, 0, h);
    plate.addColorStop(0, '#3a4345');
    plate.addColorStop(0.5, '#283032');
    plate.addColorStop(1, '#1c2224');
    ctx.fillStyle = plate;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#938c6d';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = 'rgba(12, 14, 13, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(25, 25, w - 50, h - 50);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#eee7cd';
    fillPropText(
      ctx,
      'SCP-50109802',
      w / 2,
      h * 0.43,
      w * 0.86,
      154,
      '"Stencil", "Stencil Std", Impact, "Arial Black", "Arial Narrow", sans-serif',
      900
    );
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#c9a94e';
    fillPropText(
      ctx,
      'SPECIMEN VAULT  //  SITE-501',
      w / 2,
      h * 0.79,
      w * 0.8,
      46,
      '"Arial Narrow", "Arial Black", Arial, sans-serif',
      700
    );

    // weathered paint: streaks, chipped spots and a couple of scratches
    const rnd = propRand(50109802);
    for (let i = 0; i < 26; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      ctx.fillStyle = `rgba(15, 18, 17, ${0.1 + rnd() * 0.22})`;
      ctx.fillRect(x, y, 12 + rnd() * 80, 2 + rnd() * 6);
    }
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = `rgba(200, 204, 190, ${0.12 + rnd() * 0.16})`;
      ctx.lineWidth = 1 + rnd() * 1.5;
      ctx.beginPath();
      const sx = rnd() * w;
      const sy = rnd() * h;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 20 + rnd() * 60, sy + (rnd() - 0.5) * 18);
      ctx.stroke();
    }
    // painted-on corner rivets
    for (const cx of [38, w - 38]) {
      for (const cy of [38, h - 38]) {
        ctx.fillStyle = '#6d6c5e';
        ctx.beginPath();
        ctx.arc(cx, cy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(10, 12, 11, 0.6)';
        ctx.beginPath();
        ctx.arc(cx + 2, cy + 2, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/** Angled teal archive screen: the unread log waiting at a field terminal. */
function makePropScreenTexture(): THREE.CanvasTexture | null {
  return makePropCanvasTexture(640, 360, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#062a2c');
    bg.addColorStop(0.55, '#031a1c');
    bg.addColorStop(1, '#032427');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(0, y, w, 2);
    }
    ctx.save();
    ctx.shadowColor = '#2dd4bf';
    ctx.shadowBlur = 16;
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.restore();
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.42)';
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 22, w - 44, h - 44);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = '700 22px "Consolas", "Courier New", monospace';
    ctx.fillStyle = '#5eead4';
    ctx.fillText('SITE-501', 40, 46);
    ctx.textAlign = 'right';
    ctx.font = '700 18px "Consolas", "Courier New", monospace';
    ctx.fillStyle = '#2dd4bf';
    ctx.fillText('FIELD TERMINAL / 04', w - 40, 46);
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 66);
    ctx.lineTo(w - 40, 66);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.save();
    ctx.shadowColor = '#5eead4';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#d9fffb';
    ctx.font = '900 48px "Consolas", "Courier New", monospace';
    ctx.fillText('> UNREAD LOG', 40, 112);
    ctx.restore();

    ctx.save();
    ctx.shadowColor = '#2dd4bf';
    ctx.shadowBlur = 8;
    ctx.font = '700 24px "Consolas", "Courier New", monospace';
    ctx.fillStyle = '#8ff5eb';
    ctx.fillText('SPECIMEN 50109802', 48, 160);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('REVIVAL TRIAL: REACTIVE', 48, 196);
    ctx.fillStyle = '#fb7185';
    ctx.fillText('CONTAINMENT: BREACHED', 48, 232);
    ctx.restore();

    ctx.fillStyle = 'rgba(45, 212, 191, 0.17)';
    ctx.fillRect(40, 272, 372, 48);
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 272, 372, 48);
    ctx.fillStyle = '#d9fffb';
    ctx.font = '700 23px "Consolas", "Courier New", monospace';
    ctx.fillText('PRESS [J] TO READ', 62, 297);
    ctx.fillStyle = '#5eead4';
    ctx.fillRect(384, 282, 11, 28);

    // signal bars on the right of the button row
    for (let b = 0; b < 4; b++) {
      ctx.fillStyle = b < 3 ? 'rgba(94, 234, 212, 0.8)' : 'rgba(94, 234, 212, 0.25)';
      ctx.fillRect(554 + b * 12, 304 - b * 7, 7, 16 + b * 7);
    }

    const sheen = ctx.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.1)');
    sheen.addColorStop(0.4, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Pale, cracked frost seen through the vault porthole. */
function makePropFrostTexture(): THREE.CanvasTexture | null {
  return makePropCanvasTexture(256, 256, (ctx, w, h) => {
    const base = ctx.createRadialGradient(w * 0.5, h * 0.46, 6, w * 0.5, h * 0.5, w * 0.64);
    base.addColorStop(0, '#a6d9e6');
    base.addColorStop(0.4, '#74b3c8');
    base.addColorStop(0.75, '#417f97');
    base.addColorStop(1, '#28566b');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const rnd = propRand(1027);
    for (let i = 0; i < 24; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const r = 8 + rnd() * 34;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(235, 252, 255, 0.5)');
      g.addColorStop(1, 'rgba(235, 252, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // angular ice crystals clustered around the rim
    for (let i = 0; i < 10; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = 26 + rnd() * 74;
      const cx = w / 2 + Math.cos(a) * rr;
      const cy = h * 0.48 + Math.sin(a) * rr;
      const s = 9 + rnd() * 20;
      ctx.fillStyle = i % 2 ? 'rgba(235, 253, 255, 0.62)' : 'rgba(28, 78, 98, 0.5)';
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.72, cy);
      ctx.lineTo(cx, cy + s);
      ctx.lineTo(cx - s * 0.72, cy);
      ctx.closePath();
      ctx.fill();
    }
    // radiating ice needles
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + (rnd() - 0.5) * 0.2;
      const r0 = 10 + rnd() * 22;
      const r1 = 62 + rnd() * 62;
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.28 + rnd() * 0.4})`;
      ctx.lineWidth = 1 + rnd() * 2.4;
      ctx.beginPath();
      ctx.moveTo(w / 2 + Math.cos(a) * r0, h * 0.48 + Math.sin(a) * r0);
      ctx.lineTo(w / 2 + Math.cos(a) * r1, h * 0.48 + Math.sin(a) * r1);
      ctx.stroke();
    }
    // darker fracture lines
    for (let i = 0; i < 7; i++) {
      let x = w * 0.18 + rnd() * w * 0.64;
      let y = h * 0.16 + rnd() * h * 0.68;
      ctx.strokeStyle = 'rgba(28, 74, 92, 0.42)';
      ctx.lineWidth = 1.2 + rnd() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rnd() - 0.5) * 34;
        y += 14 + rnd() * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // frost creeping in from the rim
    const rim = ctx.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.52);
    rim.addColorStop(0, 'rgba(235, 252, 255, 0)');
    rim.addColorStop(1, 'rgba(220, 248, 255, 0.4)');
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Cracked-glass colour + alpha pair for the shattered containment tube. */
function makePropGlassCrackTextures(): {
  map: THREE.CanvasTexture | null;
  alpha: THREE.CanvasTexture | null;
} {
  const draw = (alphaMode: boolean) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    if (alphaMode) {
      ctx.fillStyle = '#787878';
      ctx.fillRect(0, 0, w, h);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#8fd8d8');
      g.addColorStop(0.35, '#6cc3c6');
      g.addColorStop(0.8, '#469ea6');
      g.addColorStop(1, '#35848d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    const rnd = propRand(50109802);
    // frosted, cloudy patches
    for (let i = 0; i < 26; i++) {
      const x = rnd() * w;
      const y = 100 + rnd() * 400;
      const r = 18 + rnd() * 70;
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      if (alphaMode) {
        rg.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
        rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      } else {
        rg.addColorStop(0, 'rgba(225, 252, 252, 0.24)');
        rg.addColorStop(1, 'rgba(225, 252, 252, 0)');
      }
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const strokePath = (pts: Array<[number, number]>, width: number) => {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      if (!alphaMode) {
        ctx.strokeStyle = 'rgba(16, 62, 68, 0.55)';
        ctx.lineWidth = width + 2.4;
        ctx.stroke();
      }
      ctx.strokeStyle = alphaMode ? '#ffffff' : 'rgba(240, 255, 255, 0.96)';
      ctx.lineWidth = width;
      ctx.stroke();
    };
    const growCrack = (
      x: number,
      y: number,
      angle: number,
      length: number,
      width: number,
      depth: number
    ) => {
      const pts: Array<[number, number]> = [[x, y]];
      let px = x;
      let py = y;
      let a = angle;
      const steps = 4 + Math.floor(rnd() * 4);
      for (let s = 0; s < steps; s++) {
        a += (rnd() - 0.5) * 0.8;
        const step = length / steps;
        px += Math.cos(a) * step;
        py += Math.sin(a) * step;
        pts.push([px, py]);
        if (depth < 2 && rnd() < 0.26) {
          growCrack(
            px,
            py,
            a + (rnd() < 0.5 ? 1 : -1) * (0.55 + rnd() * 0.5),
            length * 0.44,
            Math.max(0.9, width * 0.65),
            depth + 1
          );
        }
      }
      strokePath(pts, width);
    };
    // long cracks running down from the broken rim
    for (let i = 0; i < 10; i++) {
      const x = ((i + 0.5) / 10) * w + (rnd() - 0.5) * 22;
      growCrack(x, 0, Math.PI / 2 + (rnd() - 0.5) * 1.1, 110 + rnd() * 190, 2.4, 0);
    }
    // impact star where the front-right of the tube blew out
    for (let i = 0; i < 8; i++) {
      growCrack(69, 68, rnd() * Math.PI * 2, 38 + rnd() * 78, 2.2, 0);
    }
    // secondary fracture at the back-left notch
    for (let i = 0; i < 5; i++) {
      growCrack(371, 92, rnd() * Math.PI * 2, 30 + rnd() * 64, 1.8, 0);
    }
    // small chipped facets near the rim
    for (let i = 0; i < 8; i++) {
      const x = rnd() * w;
      const y = rnd() * 70;
      const r = 7 + rnd() * 18;
      ctx.fillStyle = alphaMode ? '#ffffff' : 'rgba(230, 255, 255, 0.8)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + r, y + r * 0.45);
      ctx.lineTo(x + r * 0.35, y + r * 1.15);
      ctx.closePath();
      ctx.fill();
    }
    // blast soot smeared around the front-right break
    const soot = ctx.createRadialGradient(69, 46, 4, 69, 76, 128);
    if (alphaMode) {
      soot.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      soot.addColorStop(0.55, 'rgba(255, 255, 255, 0.42)');
      soot.addColorStop(1, 'rgba(255, 255, 255, 0)');
    } else {
      soot.addColorStop(0, 'rgba(14, 12, 10, 0.82)');
      soot.addColorStop(0.55, 'rgba(24, 22, 16, 0.36)');
      soot.addColorStop(1, 'rgba(24, 22, 16, 0)');
    }
    ctx.fillStyle = soot;
    ctx.fillRect(0, 0, 220, 230);
  };
  return {
    map: makePropCanvasTexture(512, 512, draw(false)),
    alpha: makePropCanvasTexture(512, 512, draw(true), 1, 1, false),
  };
}

export function buildProp3D(
  kind: PropKind,
  radiusMeters: number,
  heightMeters: number,
  variant: number,
  textures: SharedTextures
): THREE.Group {
  // Camp props live in campModels3d.ts (canvas tents, campfire, livestream tripod).
  if (kind === 'tent' || kind === 'campfire' || kind === 'camera_tripod') {
    return buildCampProp3D(kind, radiusMeters, heightMeters, variant, textures);
  }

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
  } else if (kind === 'lab_tube') {
    // Site-501 centrepiece: the containment tube SCP-50109802 broke out of.
    // World slot: r 1.7 m, h 4.2 m. Everything is a child of `group` so the
    // engine's disposeObject3D(), hit, melt and echo passes see the whole prop.
    const tubeR = 0.72;
    const glassBaseY = 0.58;

    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#565b53',
      bumpMap: textures.rockBump,
      bumpScale: 0.07,
      roughnessMap: textures.rockRough,
      roughness: 0.93,
      metalness: 0.04,
    });
    const plinthSteelMat = new THREE.MeshStandardMaterial({
      color: '#394349',
      bumpMap: textures.rockBump,
      bumpScale: 0.035,
      roughnessMap: textures.rockRough,
      roughness: 0.58,
      metalness: 0.55,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#232b30',
      bumpMap: textures.rockBump,
      bumpScale: 0.025,
      roughness: 0.52,
      metalness: 0.62,
    });
    const boltMat = new THREE.MeshStandardMaterial({ color: '#68757a', roughness: 0.44, metalness: 0.72 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#1b211f', roughness: 0.72, metalness: 0.14 });
    const sealMat = new THREE.MeshStandardMaterial({
      color: '#5c5343',
      bumpMap: textures.rockBump,
      bumpScale: 0.04,
      roughnessMap: textures.rockRough,
      roughness: 0.68,
      metalness: 0.32,
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: '#3f784a',
      map: textures.foliage,
      roughnessMap: textures.foliageRough,
      roughness: 0.86,
      flatShading: true,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#4d8a44',
      map: textures.foliage,
      roughness: 0.8,
    });
    const hazardTex = makePropHazardTexture(4);
    const hazardMat = new THREE.MeshStandardMaterial({
      map: hazardTex,
      bumpMap: textures.rockBump,
      bumpScale: 0.03,
      roughnessMap: textures.rockRough,
      roughness: 0.74,
      metalness: 0.22,
    });
    ownPropTextures(hazardMat, hazardTex);
    const glassTextures = makePropGlassCrackTextures();
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: glassTextures.map,
      alphaMap: glassTextures.alpha,
      emissive: '#1b6469',
      emissiveIntensity: 0.24,
      transparent: true,
      opacity: 0.66,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    ownPropTextures(glassMat, glassTextures.map, glassTextures.alpha);
    const redLampMat = new THREE.MeshStandardMaterial({
      color: '#c22014',
      emissive: '#ff0f00',
      emissiveIntensity: 1.45,
      roughness: 0.26,
      metalness: 0.0,
    });
    const sootMat = new THREE.MeshStandardMaterial({
      color: '#0b0908',
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      ry = 0,
      cast = true,
      receive = true
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(unitBox, mat);
      mesh.scale.set(w, h, d);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      group.add(mesh);
      return mesh;
    };

    // --- heavy two-step concrete plinth with hazard band and steel collar ---
    const foundation = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.08, 0.16, 12), concreteMat);
    foundation.position.y = 0.08;
    foundation.rotation.y = Math.PI / 12;
    foundation.castShadow = true;
    foundation.receiveShadow = true;
    group.add(foundation);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.94, 0.98, 0.28, 12), concreteMat);
    drum.position.y = 0.3;
    drum.rotation.y = Math.PI / 12;
    drum.castShadow = true;
    drum.receiveShadow = true;
    group.add(drum);

    const hazardBand = new THREE.Mesh(new THREE.CylinderGeometry(0.962, 0.985, 0.13, 24, 1, true), hazardMat);
    hazardBand.position.y = 0.305;
    hazardBand.receiveShadow = true;
    group.add(hazardBand);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.86, 0.18, 20), plinthSteelMat);
    collar.position.y = 0.53;
    collar.castShadow = true;
    collar.receiveShadow = true;
    group.add(collar);

    const gasket = new THREE.Mesh(new THREE.TorusGeometry(0.735, 0.03, 6, 24), rubberMat);
    gasket.rotation.x = Math.PI / 2;
    gasket.position.y = 0.622;
    group.add(gasket);

    const boltInstances: PropInstance[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.31;
      boltInstances.push({
        p: [Math.sin(a) * 0.855, 0.53, Math.cos(a) * 0.855],
        r: [i * 0.6, i * 1.1, i * 0.4],
      });
    }
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * (Math.PI / 2);
      boltInstances.push({
        p: [Math.sin(a) * 1.0, 0.175, Math.cos(a) * 1.0],
        r: [i * 0.8, i * 0.5, i * 0.3],
        s: 0.9,
      });
    }
    group.add(buildPropInstances(new THREE.IcosahedronGeometry(0.038, 0), boltMat, boltInstances));

    // --- shattered glass cylinder: jagged rim, deep bite at the front-right ---
    const tubeTop = (a: number): number => {
      const back = 0.5 - 0.5 * Math.cos(a);
      let h = 1.62 + 1.48 * back;
      h += 0.2 * Math.sin(a * 7 + 0.8) + 0.11 * Math.sin(a * 13 + 2.1) + 0.05 * Math.sin(a * 3 + 0.4);
      const biteA = Math.exp(-Math.pow((a - 0.85) / 0.25, 2));
      const biteB = Math.exp(-Math.pow((a - 4.55) / 0.26, 2));
      const biteC = Math.exp(-Math.pow((a - 2.1) / 0.17, 2));
      h -= biteA * 0.95 + biteB * 0.52 + biteC * 0.5;
      return Math.max(0.8, h);
    };
    const segs = 40;
    const rows = 3;
    const yMid = glassBaseY + 0.72;
    const tubePositions: number[] = [];
    const tubeUvs: number[] = [];
    const tubeIndices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const topY = glassBaseY + tubeTop(a);
      const sx = Math.sin(a) * tubeR;
      const sz = Math.cos(a) * tubeR;
      const vMid = (yMid - glassBaseY) / (topY - glassBaseY);
      tubePositions.push(sx, glassBaseY, sz, sx, yMid, sz, sx, topY, sz);
      tubeUvs.push(i / segs, 0, i / segs, vMid, i / segs, 1);
    }
    for (let i = 0; i < segs; i++) {
      const a0 = i * rows;
      const a1 = (i + 1) * rows;
      tubeIndices.push(a0, a1, a0 + 1, a1, a1 + 1, a0 + 1);
      tubeIndices.push(a0 + 1, a1 + 1, a0 + 2, a1 + 1, a1 + 2, a0 + 2);
    }
    const tubeGeo = new THREE.BufferGeometry();
    tubeGeo.setAttribute('position', new THREE.Float32BufferAttribute(tubePositions, 3));
    tubeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tubeUvs, 2));
    tubeGeo.setIndex(tubeIndices);
    tubeGeo.computeVertexNormals();
    const tubeGlass = new THREE.Mesh(tubeGeo, glassMat);
    tubeGlass.castShadow = false;
    tubeGlass.receiveShadow = false;
    group.add(tubeGlass);

    // thin slivers of glass still clinging to the rim
    const rimSpikeGeo = new THREE.ConeGeometry(0.06, 1, 4);
    const rimSpikes: Array<[number, number, number]> = [
      [2.45, 0.3, 0.95],
      [2.9, 0.24, 1.05],
      [3.35, 0.24, 0.9],
      [5.05, 0.28, 0.85],
      [5.55, 0.22, 0.95],
      [0.25, 0.36, 0.8],
    ];
    for (const [a, len, thick] of rimSpikes) {
      const spike = new THREE.Mesh(rimSpikeGeo, glassMat);
      spike.scale.set(thick, len, thick);
      spike.position.set(
        Math.sin(a) * tubeR,
        glassBaseY + tubeTop(a) + len * 0.3,
        Math.cos(a) * tubeR
      );
      spike.rotation.x = Math.cos(a) * 0.16;
      spike.rotation.z = -Math.sin(a) * 0.16;
      spike.castShadow = false;
      group.add(spike);
    }

    // --- torn seal ring and torn strip around the collar ---
    const sealArc = Math.PI * 1.42;
    const sealRing = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.058, 8, 32, sealArc), sealMat);
    sealRing.rotation.order = 'YXZ';
    sealRing.rotation.x = Math.PI / 2;
    // centre the gap on the front-right (the direction of the blow-out)
    sealRing.rotation.y = (sealArc + Math.PI * 2) / 2 - Math.PI / 4;
    sealRing.position.y = 0.638;
    sealRing.castShadow = true;
    group.add(sealRing);
    // loose torn end lying in the gap on the collar top
    const tornEnd = addBox(0.27, 0.045, 0.085, 0.69, 0.668, 0.19, sealMat, -1.8);
    tornEnd.rotation.z = 0.16;

    // --- scattered glass shards on the plinth and ground ---
    const longShardGeo = new THREE.ConeGeometry(0.13, 0.7, 3);
    const chipShardGeo = new THREE.ConeGeometry(0.085, 0.34, 4);
    const addShard = (
      geo: THREE.BufferGeometry,
      x: number,
      y: number,
      z: number,
      rx: number,
      ry: number,
      rz: number,
      sx: number,
      sy: number,
      sz: number
    ): void => {
      const shard = new THREE.Mesh(geo, glassMat);
      shard.position.set(x, y, z);
      shard.rotation.set(rx, ry, rz);
      shard.scale.set(sx, sy, sz);
      shard.castShadow = false;
      group.add(shard);
    };
    addShard(longShardGeo, 0.85, 0.16, 0.9, 0.12, 0.55, 1.5, 1.0, 1.0, 0.9);
    addShard(longShardGeo, -0.7, 0.15, 1.0, 0.15, -0.5, 1.62, 0.95, 0.92, 0.82);
    addShard(longShardGeo, 0.05, 0.14, 1.25, -0.1, 1.3, 1.55, 0.9, 0.86, 0.8);
    addShard(longShardGeo, -1.05, 0.15, 0.42, 0.2, 0.9, 1.4, 0.92, 0.9, 0.8);
    addShard(longShardGeo, 1.12, 0.15, 0.0, -0.15, 2.0, 1.65, 0.85, 0.82, 0.78);
    // two shards still leaning on the plinth where they were blown out
    addShard(longShardGeo, 0.86, 0.34, 0.62, 0.25, 0.3, 0.95, 0.95, 0.95, 0.82);
    addShard(longShardGeo, -0.82, 0.32, 0.64, 0.2, -0.25, -0.88, 0.9, 0.9, 0.8);
    // chips resting on the foundation step and the plinth top
    addShard(chipShardGeo, 0.66, 0.215, 0.68, 0.3, 0.8, 1.4, 0.7, 0.7, 0.7);
    addShard(chipShardGeo, -0.72, 0.215, 0.6, 0.2, -0.7, 1.5, 0.65, 0.65, 0.65);
    addShard(chipShardGeo, 0.87, 0.475, 0.16, 0.1, 0.4, 1.5, 0.55, 0.55, 0.55);
    addShard(chipShardGeo, -0.84, 0.475, 0.2, 0.2, -0.5, 1.6, 0.5, 0.5, 0.5);

    // --- emergency beacon on the plinth (front-left) ---
    const lampX = -0.705;
    const lampZ = 0.537;
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.092, 0.16, 10), darkMetalMat);
    lampBase.position.set(lampX, 0.52, lampZ);
    lampBase.castShadow = true;
    group.add(lampBase);
    const lampLens = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), redLampMat);
    lampLens.position.set(lampX, 0.662, lampZ);
    group.add(lampLens);
    const lampCage = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.009, 5, 16), darkMetalMat);
    lampCage.rotation.x = Math.PI / 2;
    lampCage.position.set(lampX, 0.674, lampZ);
    group.add(lampCage);

    // --- scorch marks on the ground where the blast hit ---
    const scorchOuter = new THREE.Mesh(new THREE.CircleGeometry(0.66, 9), sootMat);
    scorchOuter.rotation.x = -Math.PI / 2;
    scorchOuter.position.set(0.26, 0.022, 0.92);
    scorchOuter.scale.set(1.12, 0.86, 1);
    group.add(scorchOuter);
    const scorchInner = new THREE.Mesh(new THREE.CircleGeometry(0.42, 8), sootMat);
    scorchInner.rotation.x = -Math.PI / 2;
    scorchInner.position.set(0.3, 0.026, 0.95);
    scorchInner.scale.set(1.08, 0.9, 1);
    group.add(scorchInner);
    const sootShellMat = new THREE.MeshStandardMaterial({
      color: '#17130f',
      bumpMap: textures.rockBump,
      bumpScale: 0.04,
      roughness: 0.92,
      metalness: 0.28,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const sootShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.835, 0.868, 0.2, 18, 1, true, -0.35, 1.9),
      sootShellMat
    );
    sootShell.position.y = 0.53;
    group.add(sootShell);

    // --- limp cable spilling off the collar, over the plinth, onto the ground ---
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.74, 0.58, -0.43),
      new THREE.Vector3(0.92, 0.5, -0.52),
      new THREE.Vector3(1.02, 0.22, -0.45),
      new THREE.Vector3(1.16, 0.065, -0.25),
      new THREE.Vector3(1.34, 0.032, 0.05),
      new THREE.Vector3(1.33, 0.028, 0.4),
      new THREE.Vector3(1.16, 0.035, 0.62),
    ]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 28, 0.028, 6, false), rubberMat);
    cable.castShadow = true;
    group.add(cable);
    addBox(0.14, 0.08, 0.09, 1.15, 0.067, 0.66, darkMetalMat, -0.25);

    // --- moss and creep around the base (chunky low-poly clumps) ---
    const mossGeo = new THREE.DodecahedronGeometry(1, 0);
    const mossInstances: PropInstance[] = [
      { p: [0.95, 0.13, -0.62], r: [0.2, 0.4, 0.1], s: [0.34, 0.13, 0.26] },
      { p: [0.74, 0.09, -0.53], r: [0.1, 1.3, 0.2], s: [0.2, 0.09, 0.16] },
      { p: [1.12, 0.09, -0.7], r: [0.2, 2.4, 0.1], s: [0.18, 0.08, 0.15] },
      { p: [-0.97, 0.12, 0.68], r: [0.2, 0.7, 0.1], s: [0.3, 0.11, 0.24] },
      { p: [-1.12, 0.08, 0.55], r: [0.1, 1.7, 0.2], s: [0.18, 0.08, 0.15] },
      { p: [-0.78, 0.09, 0.8], r: [0.2, 2.9, 0.1], s: [0.17, 0.08, 0.14] },
      { p: [0.96, 0.2, 0.22], r: [0.1, 0.9, 0.1], s: [0.26, 0.08, 0.2] },
      { p: [0.86, 0.19, 0.36], r: [0.2, 2.1, 0.2], s: [0.16, 0.06, 0.13] },
      { p: [-0.86, 0.46, 0.14], r: [0.1, 0.5, 0.1], s: [0.16, 0.055, 0.13] },
      { p: [-0.76, 0.46, 0.26], r: [0.2, 1.9, 0.2], s: [0.11, 0.05, 0.1] },
    ];
    group.add(buildPropInstances(mossGeo, mossMat, mossInstances, true));
    const leafGeo = new THREE.ConeGeometry(0.05, 0.26, 4);
    const leafInstances: PropInstance[] = [
      { p: [0.78, 0.16, -0.76], r: [1.2, 0.4, 0.2], s: [1.4, 1.0, 0.4] },
      { p: [0.92, 0.2, -0.82], r: [1.0, 1.7, 0.4], s: [1.3, 1.0, 0.4] },
      { p: [1.06, 0.16, -0.73], r: [1.3, 2.8, -0.2], s: [1.4, 0.95, 0.4] },
      { p: [0.85, 0.18, -0.55], r: [1.1, 4.0, 0.3], s: [1.2, 0.9, 0.38] },
      { p: [-0.82, 0.16, 0.8], r: [1.2, 0.7, 0.3], s: [1.4, 1.0, 0.4] },
      { p: [-0.96, 0.2, 0.84], r: [1.0, 2.1, 0.2], s: [1.3, 0.95, 0.4] },
      { p: [-1.08, 0.15, 0.74], r: [1.25, 3.3, -0.3], s: [1.4, 1.0, 0.4] },
      { p: [-0.88, 0.17, 0.56], r: [1.15, 4.6, 0.25], s: [1.25, 0.9, 0.38] },
      { p: [0.86, 0.28, 0.32], r: [0.9, 1.3, 0.5], s: [1.15, 0.85, 0.36] },
      { p: [1.04, 0.27, 0.3], r: [1.0, 3.0, 0.3], s: [1.1, 0.85, 0.36] },
      { p: [-0.94, 0.58, 0.2], r: [1.0, 0.9, 0.5], s: [1.1, 0.8, 0.35] },
    ];
    group.add(buildPropInstances(leafGeo, leafMat, leafInstances, true));

    settlePropOnGround(group);
  } else if (kind === 'lab_tank') {
    // Site-501 specimen vault: the bulkhead and vault door SCP-50109802 was kept behind.
    // World slot: r 1.9 m, h 4.4 m. Door assembly is ~2.3 m wide; the vault body
    // tops out at ~4.1 m, with overgrowth to ~4.4 m.
    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#4f544d',
      bumpMap: textures.rockBump,
      bumpScale: 0.07,
      roughnessMap: textures.rockRough,
      roughness: 0.92,
      metalness: 0.05,
    });
    const paintMat = new THREE.MeshStandardMaterial({
      color: '#435046',
      bumpMap: textures.rockBump,
      bumpScale: 0.055,
      roughnessMap: textures.rockRough,
      roughness: 0.74,
      metalness: 0.3,
    });
    const doorMat = new THREE.MeshStandardMaterial({
      color: '#2e393f',
      bumpMap: textures.rockBump,
      bumpScale: 0.035,
      roughnessMap: textures.rockRough,
      roughness: 0.52,
      metalness: 0.62,
    });
    const panelMat = new THREE.MeshStandardMaterial({
      color: '#3c484e',
      bumpMap: textures.rockBump,
      bumpScale: 0.03,
      roughnessMap: textures.rockRough,
      roughness: 0.48,
      metalness: 0.66,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#1f272b',
      bumpMap: textures.rockBump,
      bumpScale: 0.02,
      roughness: 0.5,
      metalness: 0.6,
    });
    const wheelMat = new THREE.MeshStandardMaterial({
      color: '#4c463b',
      bumpMap: textures.rockBump,
      bumpScale: 0.025,
      roughness: 0.5,
      metalness: 0.58,
    });
    const boltMat = new THREE.MeshStandardMaterial({ color: '#6b777b', roughness: 0.42, metalness: 0.74 });
    const hazardTex = makePropHazardTexture(4);
    const hazardMat = new THREE.MeshStandardMaterial({
      map: hazardTex,
      bumpMap: textures.rockBump,
      bumpScale: 0.03,
      roughnessMap: textures.rockRough,
      roughness: 0.74,
      metalness: 0.22,
    });
    ownPropTextures(hazardMat, hazardTex);
    const stencilTex = makePropStencilTexture();
    const stencilMat = new THREE.MeshStandardMaterial({
      map: stencilTex,
      emissiveMap: stencilTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.34,
      roughness: 0.62,
      metalness: 0.22,
      bumpMap: textures.rockBump,
      bumpScale: 0.02,
    });
    ownPropTextures(stencilMat, stencilTex);
    const frostTex = makePropFrostTexture();
    const frostMat = new THREE.MeshStandardMaterial({
      map: frostTex,
      emissiveMap: frostTex,
      emissive: '#a9dcea',
      emissiveIntensity: 0.32,
      roughness: 0.34,
      metalness: 0.0,
      bumpMap: textures.rockBump,
      bumpScale: 0.06,
    });
    ownPropTextures(frostMat, frostTex);
    const iceCrystalMat = new THREE.MeshPhysicalMaterial({
      color: '#e2fbff',
      emissive: '#7fd3e6',
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
    const portGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#cfeef4',
      transparent: true,
      opacity: 0.2,
      roughness: 0.04,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const deadLampMat = new THREE.MeshStandardMaterial({
      color: '#3c1514',
      emissive: '#5c1717',
      emissiveIntensity: 0.32,
      roughness: 0.3,
      metalness: 0.1,
    });
    const cableMat = new THREE.MeshStandardMaterial({
      color: '#1b2024',
      bumpMap: textures.rockBump,
      bumpScale: 0.02,
      roughness: 0.8,
      metalness: 0.15,
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: '#3f784a',
      map: textures.foliage,
      roughnessMap: textures.foliageRough,
      roughness: 0.86,
      flatShading: true,
    });
    const vineMat = new THREE.MeshStandardMaterial({
      color: '#7d9a5f',
      map: textures.foliage,
      bumpMap: textures.barkBump,
      bumpScale: 0.02,
      roughness: 0.86,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#4d8a44',
      map: textures.foliage,
      roughness: 0.8,
    });

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      ry = 0,
      cast = true,
      receive = true
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(unitBox, mat);
      mesh.scale.set(w, h, d);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      group.add(mesh);
      return mesh;
    };

    // --- bulkhead: concrete threshold, painted steel pillars, header and cap ---
    addBox(2.34, 0.22, 1.0, 0, 0.11, 0, concreteMat);
    addBox(0.36, 3.42, 0.62, -1.0, 1.93, 0, paintMat);
    addBox(0.36, 3.42, 0.62, 1.0, 1.93, 0, paintMat);
    addBox(2.36, 0.46, 0.68, 0, 3.87, 0, paintMat);
    addBox(2.44, 0.08, 0.76, 0, 4.14, 0, trimMat);

    // --- single vault door, raised face panel, stencilled plate ---
    addBox(1.64, 3.42, 0.26, 0, 1.93, 0.1, doorMat);
    addBox(1.46, 3.2, 0.06, 0, 1.93, 0.26, panelMat);
    const faceZ = 0.29;
    addBox(1.46, 0.44, 0.045, 0, 3.08, faceZ + 0.0225, trimMat);
    const stencilMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), stencilMat);
    stencilMesh.position.set(0, 3.08, faceZ + 0.048);
    stencilMesh.castShadow = false;
    stencilMesh.receiveShadow = false;
    group.add(stencilMesh);

    // --- hinges on the left edge ---
    const hingeGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.42, 8);
    for (const hy of [0.7, 1.93, 3.16]) {
      const hinge = new THREE.Mesh(hingeGeo, trimMat);
      hinge.position.set(-0.86, hy, 0.24);
      hinge.castShadow = true;
      group.add(hinge);
    }

    // --- round porthole with pale frost inside ---
    const portholeY = 2.36;
    const portOuter = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.075, 8, 28), trimMat);
    portOuter.position.set(0, portholeY, faceZ + 0.05);
    portOuter.castShadow = true;
    group.add(portOuter);
    const portInner = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.035, 8, 24), panelMat);
    portInner.position.set(0, portholeY, faceZ + 0.068);
    portInner.castShadow = true;
    group.add(portInner);
    const frostDisc = new THREE.Mesh(new THREE.CircleGeometry(0.36, 28), frostMat);
    frostDisc.position.set(0, portholeY, faceZ + 0.012);
    group.add(frostDisc);
    const portGlass = new THREE.Mesh(new THREE.CircleGeometry(0.36, 28), portGlassMat);
    portGlass.position.set(0, portholeY, faceZ + 0.078);
    portGlass.renderOrder = 2;
    group.add(portGlass);
    const iceInstances: PropInstance[] = [];
    for (let k = 0; k < 6; k++) {
      const th = Math.PI + ((k + 0.5) / 6) * Math.PI;
      const rr = 0.27 + (k % 2) * 0.02;
      iceInstances.push({
        p: [Math.cos(th) * rr, portholeY + Math.sin(th) * rr, faceZ + 0.05],
        r: [0, 0, th + Math.PI / 2],
        s: [0.9, 0.85 + (k % 3) * 0.2, 0.9],
      });
    }
    group.add(buildPropInstances(new THREE.ConeGeometry(0.052, 0.22, 4), iceCrystalMat, iceInstances));

    // --- vault wheel + lock hub below the porthole ---
    const wheelY = 1.35;
    const wheelZ = faceZ + 0.09;
    const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 24), wheelMat);
    wheelRing.position.set(0, wheelY, wheelZ);
    wheelRing.castShadow = true;
    group.add(wheelRing);
    addBox(0.52, 0.065, 0.05, 0, wheelY, wheelZ, wheelMat);
    addBox(0.065, 0.52, 0.05, 0, wheelY, wheelZ, wheelMat);
    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.11, 12), wheelMat);
    wheelHub.rotation.x = Math.PI / 2;
    wheelHub.position.set(0, wheelY, faceZ + 0.045);
    wheelHub.castShadow = true;
    group.add(wheelHub);

    // --- hazard bands ---
    addBox(1.5, 0.22, 0.03, 0, 3.87, 0.355, hazardMat, 0, false, true);
    addBox(1.9, 0.16, 0.03, 0, 0.11, 0.515, hazardMat, 0, false, true);
    addBox(1.36, 0.16, 0.02, 0, 0.62, 0.3, hazardMat, 0, false, true);

    // --- dead status light, conduit and junction box on the right side ---
    addBox(0.22, 0.13, 0.07, 0.93, 3.87, 0.365, trimMat, 0, false, true);
    const statusLens = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), deadLampMat);
    statusLens.position.set(0.93, 3.87, 0.405);
    group.add(statusLens);
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 8), trimMat);
    conduit.position.set(1.04, 1.95, 0.35);
    conduit.castShadow = true;
    group.add(conduit);
    addBox(0.17, 0.24, 0.09, 1.04, 3.32, 0.355, trimMat, 0, true, true);

    // --- cables: one drops from the junction box, one hangs off the left pillar ---
    const cableCurveA = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.05, 3.2, 0.39),
      new THREE.Vector3(1.12, 2.8, 0.37),
      new THREE.Vector3(1.06, 2.2, 0.35),
      new THREE.Vector3(1.1, 1.6, 0.36),
      new THREE.Vector3(1.08, 0.95, 0.36),
      new THREE.Vector3(1.04, 0.6, 0.38),
      new THREE.Vector3(1.1, 0.32, 0.5),
      new THREE.Vector3(1.25, 0.12, 0.62),
      new THREE.Vector3(1.36, 0.045, 0.8),
      new THREE.Vector3(1.36, 0.03, 0.95),
    ]);
    const cableA = new THREE.Mesh(new THREE.TubeGeometry(cableCurveA, 26, 0.028, 6, false), cableMat);
    cableA.castShadow = true;
    group.add(cableA);
    const cableCurveB = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.2, 2.15, 0.24),
      new THREE.Vector3(-1.24, 1.6, 0.29),
      new THREE.Vector3(-1.23, 1.0, 0.33),
      new THREE.Vector3(-1.28, 0.55, 0.4),
      new THREE.Vector3(-1.36, 0.22, 0.52),
      new THREE.Vector3(-1.46, 0.07, 0.68),
      new THREE.Vector3(-1.5, 0.035, 0.84),
      new THREE.Vector3(-1.42, 0.03, 0.98),
    ]);
    const cableB = new THREE.Mesh(new THREE.TubeGeometry(cableCurveB, 24, 0.028, 6, false), cableMat);
    cableB.castShadow = true;
    group.add(cableB);

    // --- overgrowth: chunky moss clumps, climbing vines, leaves ---
    const mossGeo = new THREE.DodecahedronGeometry(1, 0);
    const mossInstances: PropInstance[] = [
      { p: [-1.32, 0.13, 0.62], r: [0.2, 0.4, 0.1], s: [0.36, 0.13, 0.27] },
      { p: [-1.52, 0.09, 0.48], r: [0.1, 1.3, 0.2], s: [0.22, 0.09, 0.17] },
      { p: [-1.13, 0.08, 0.79], r: [0.2, 2.4, 0.1], s: [0.2, 0.08, 0.15] },
      { p: [0.98, 0.32, 0.42], r: [0.1, 0.7, 0.1], s: [0.3, 0.12, 0.21] },
      { p: [1.1, 0.31, 0.32], r: [0.2, 1.8, 0.2], s: [0.18, 0.08, 0.14] },
      { p: [0.86, 0.3, 0.48], r: [0.1, 2.7, 0.1], s: [0.16, 0.07, 0.12] },
      { p: [-0.98, 4.26, 0.16], r: [0.1, 0.5, 0.1], s: [0.34, 0.1, 0.25] },
      { p: [-0.72, 4.25, 0.22], r: [0.2, 1.6, 0.2], s: [0.2, 0.08, 0.15] },
      { p: [-1.2, 4.24, 0.06], r: [0.2, 2.8, 0.1], s: [0.16, 0.07, 0.12] },
    ];
    group.add(buildPropInstances(mossGeo, mossMat, mossInstances, true));
    const vineCurves: THREE.Vector3[][] = [
      [
        new THREE.Vector3(-1.3, 0.05, 0.55),
        new THREE.Vector3(-1.22, 0.42, 0.44),
        new THREE.Vector3(-1.15, 0.9, 0.35),
        new THREE.Vector3(-1.1, 1.5, 0.34),
        new THREE.Vector3(-1.04, 2.2, 0.34),
        new THREE.Vector3(-1.1, 2.9, 0.34),
      ],
      [
        new THREE.Vector3(1.3, 0.045, 0.5),
        new THREE.Vector3(1.24, 0.5, 0.38),
        new THREE.Vector3(1.2, 1.1, 0.24),
        new THREE.Vector3(1.2, 1.8, 0.1),
        new THREE.Vector3(1.18, 2.5, 0.06),
        new THREE.Vector3(1.12, 3.1, 0.12),
        new THREE.Vector3(1.04, 3.55, 0.24),
        new THREE.Vector3(0.92, 3.92, 0.34),
      ],
      [
        new THREE.Vector3(-0.92, 4.1, 0.36),
        new THREE.Vector3(-0.96, 3.6, 0.38),
        new THREE.Vector3(-0.9, 3.1, 0.37),
        new THREE.Vector3(-0.95, 2.6, 0.36),
        new THREE.Vector3(-0.9, 2.2, 0.35),
      ],
    ];
    for (const pts of vineCurves) {
      const vine = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.027, 6, false),
        vineMat
      );
      vine.castShadow = true;
      group.add(vine);
    }
    const leafGeo = new THREE.ConeGeometry(0.06, 0.26, 4);
    const leafInstances: PropInstance[] = [
      { p: [-1.14, 1.15, 0.41], r: [0.7, 0.4, 0.9], s: [1.4, 1.0, 0.4] },
      { p: [-1.03, 1.85, 0.4], r: [1.0, 1.6, 0.6], s: [1.5, 1.1, 0.42] },
      { p: [-1.12, 2.55, 0.39], r: [0.6, 2.8, 1.0], s: [1.3, 0.95, 0.38] },
      { p: [1.26, 0.75, 0.36], r: [0.8, 0.9, 0.8], s: [1.4, 1.0, 0.4] },
      { p: [1.24, 1.55, 0.22], r: [1.0, 2.2, 0.5], s: [1.5, 1.1, 0.42] },
      { p: [1.14, 2.95, 0.17], r: [0.7, 3.5, 0.9], s: [1.3, 0.95, 0.38] },
      { p: [-0.88, 3.45, 0.41], r: [1.1, 0.4, 0.4], s: [1.3, 0.95, 0.38] },
      { p: [-0.93, 2.82, 0.4], r: [0.8, 2.0, 0.8], s: [1.4, 1.0, 0.4] },
      { p: [-1.28, 0.24, 0.72], r: [0.7, 0.5, 1.1], s: [1.5, 1.05, 0.42] },
      { p: [-1.14, 0.2, 0.83], r: [0.9, 1.9, 0.6], s: [1.4, 0.95, 0.4] },
      { p: [1.06, 0.27, 0.5], r: [0.8, 2.8, 0.9], s: [1.3, 0.95, 0.4] },
    ];
    group.add(buildPropInstances(leafGeo, leafMat, leafInstances, true));

    // --- bolts and rivets across frame, door, porthole and plate ---
    const boltInstances: PropInstance[] = [];
    const addBolt = (x: number, y: number, z: number, s = 1): void => {
      boltInstances.push({ p: [x, y, z], r: [x * 3.1, y * 2.7, z * 4.3], s });
    };
    for (const side of [-1, 1]) {
      for (const bx of [0.88, 1.1]) {
        for (const by of [0.58, 1.9, 3.48]) addBolt(side * bx, by, 0.325);
      }
    }
    for (const bx of [-1.05, 1.05]) {
      addBolt(bx, 3.74, 0.365);
      addBolt(bx, 4.02, 0.365);
    }
    for (const side of [-1, 1]) {
      for (const by of [0.85, 1.55, 2.25, 2.82]) addBolt(side * 0.64, by, faceZ + 0.006);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      addBolt(Math.cos(a) * 0.44, portholeY + Math.sin(a) * 0.44, faceZ + 0.12, 0.95);
    }
    for (const bx of [-0.7, 0.7]) {
      addBolt(bx, 2.87, faceZ + 0.05, 0.8);
      addBolt(bx, 3.29, faceZ + 0.05, 0.8);
    }
    for (const bx of [-1.08, 1.08]) addBolt(bx, 0.11, 0.515, 0.9);
    group.add(buildPropInstances(new THREE.IcosahedronGeometry(0.036, 0), boltMat, boltInstances));

    settlePropOnGround(group);
  } else if (kind === 'lab_console') {
    // Site-501 field terminal: the unread archive log standing in the ruins.
    // World slot: r 0.7 m, h 1.0 m. Frame is ~0.8 m wide and ~1.06 m tall;
    // the angled screen faces up/forward so it reads from the game camera.
    const frameMat = new THREE.MeshStandardMaterial({
      color: variant === 1 ? '#5a5840' : '#3f4d54',
      bumpMap: textures.rockBump,
      bumpScale: 0.035,
      roughnessMap: textures.rockRough,
      roughness: 0.66,
      metalness: 0.38,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: '#20282c',
      bumpMap: textures.rockBump,
      bumpScale: 0.02,
      roughness: 0.52,
      metalness: 0.55,
    });
    const keyMat = new THREE.MeshStandardMaterial({ color: '#1b2326', roughness: 0.62, metalness: 0.18 });
    const boltMat = new THREE.MeshStandardMaterial({ color: '#6b767a', roughness: 0.4, metalness: 0.75 });
    const screenTex = makePropScreenTexture();
    const screenMat = new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: '#ffffff',
      emissiveIntensity: 1.4,
      roughness: 0.3,
      metalness: 0.0,
    });
    ownPropTextures(screenMat, screenTex);
    const hazardTex = makePropHazardTexture(1);
    const hazardMat = new THREE.MeshStandardMaterial({
      map: hazardTex,
      bumpMap: textures.rockBump,
      bumpScale: 0.025,
      roughnessMap: textures.rockRough,
      roughness: 0.74,
      metalness: 0.22,
    });
    ownPropTextures(hazardMat, hazardTex);
    const amberMat = new THREE.MeshStandardMaterial({
      color: '#ff9f26',
      emissive: '#ff8a00',
      emissiveIntensity: 1.15,
      roughness: 0.3,
      metalness: 0.0,
    });
    const cableMat = new THREE.MeshStandardMaterial({
      color: '#1b2024',
      bumpMap: textures.rockBump,
      bumpScale: 0.02,
      roughness: 0.8,
      metalness: 0.15,
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: '#3f784a',
      map: textures.foliage,
      roughnessMap: textures.foliageRough,
      roughness: 0.86,
      flatShading: true,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#4d8a44',
      map: textures.foliage,
      roughness: 0.8,
    });

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const addBox = (
      parent: THREE.Object3D,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      ry = 0,
      cast = true,
      receive = true
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(unitBox, mat);
      mesh.scale.set(w, h, d);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      parent.add(mesh);
      return mesh;
    };

    // --- pedestal: foot, column, service panel, hazard strip, neck and shelf ---
    addBox(group, 0.62, 0.07, 0.46, 0, 0.035, 0, darkMat);
    addBox(group, 0.38, 0.56, 0.28, 0, 0.35, 0, frameMat);
    addBox(group, 0.26, 0.3, 0.03, 0, 0.42, 0.155, darkMat);
    addBox(group, 0.32, 0.065, 0.014, 0, 0.18, 0.149, hazardMat, 0, false, true);
    addBox(group, 0.26, 0.14, 0.22, 0, 0.69, 0.01, darkMat);
    addBox(group, 0.46, 0.07, 0.2, 0, 0.62, 0.18, darkMat);

    // --- angled terminal head with glowing screen and amber lamp ---
    const panelGroup = new THREE.Group();
    panelGroup.position.set(0, 0.84, 0.05);
    panelGroup.rotation.x = -0.58;
    group.add(panelGroup);
    addBox(panelGroup, 0.8, 0.42, 0.14, 0, 0, 0, frameMat);
    addBox(panelGroup, 0.68, 0.39, 0.028, 0, 0, 0.062, darkMat, 0, false, true);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3375), screenMat);
    screen.position.set(0, 0, 0.0775);
    screen.castShadow = false;
    screen.receiveShadow = false;
    panelGroup.add(screen);
    addBox(panelGroup, 0.07, 0.06, 0.045, 0.345, 0.165, 0.085, darkMat, 0, false, true);
    const amberLens = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), amberMat);
    amberLens.position.set(0.345, 0.165, 0.112);
    panelGroup.add(amberLens);

    // --- sloped keyboard slab with an instanced key grid and spacebar ---
    const kbGroup = new THREE.Group();
    kbGroup.position.set(0, 0.655, 0.23);
    kbGroup.rotation.x = 0.3;
    group.add(kbGroup);
    addBox(kbGroup, 0.6, 0.045, 0.24, 0, 0, 0, darkMat);
    const keyInstances: PropInstance[] = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 8; c++) {
        keyInstances.push({
          p: [-0.217 + c * 0.062, 0.0305, -0.05 + r * 0.05],
          s: [0.048, 0.016, 0.036],
        });
      }
    }
    kbGroup.add(buildPropInstances(unitBox, keyMat, keyInstances));
    addBox(kbGroup, 0.22, 0.016, 0.036, 0, 0.0305, 0.095, keyMat, 0, false, false);

    // --- side cable trailing off from the column ---
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.21, 0.44, -0.04),
      new THREE.Vector3(0.32, 0.34, -0.12),
      new THREE.Vector3(0.42, 0.15, -0.19),
      new THREE.Vector3(0.52, 0.045, -0.21),
      new THREE.Vector3(0.59, 0.03, -0.08),
      new THREE.Vector3(0.57, 0.028, 0.08),
    ]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 22, 0.024, 6, false), cableMat);
    cable.castShadow = true;
    group.add(cable);
    addBox(group, 0.08, 0.075, 0.07, 0.205, 0.44, -0.04, darkMat);

    // --- bolts: foot corners, service panel, and screen bezel ---
    const boltInstances: PropInstance[] = [];
    for (const bx of [-0.27, 0.27]) {
      for (const bz of [-0.19, 0.19]) {
        boltInstances.push({ p: [bx, 0.075, bz], r: [bx * 2.0, 0.5, bz * 2.0], s: 0.85 });
      }
    }
    for (const bx of [-0.09, 0.09]) {
      for (const by of [0.32, 0.52]) {
        boltInstances.push({ p: [bx, by, 0.173], r: [bx * 3.0, by * 2.0, 0.4], s: 0.75 });
      }
    }
    const panelCos = Math.cos(-0.58);
    const panelSin = Math.sin(-0.58);
    for (const lx of [-0.35, 0.35]) {
      for (const ly of [-0.16, 0.16]) {
        boltInstances.push({
          p: [lx, 0.84 + ly * panelCos - 0.08 * panelSin, 0.05 + ly * panelSin + 0.08 * panelCos],
          r: [lx * 4.0, ly * 3.0, 0.7],
          s: 0.8,
        });
      }
    }
    group.add(buildPropInstances(new THREE.IcosahedronGeometry(0.024, 0), boltMat, boltInstances));

    // --- a little jungle creep at the foot ---
    const mossLumpGeo = new THREE.DodecahedronGeometry(1, 0);
    const moss1 = new THREE.Mesh(mossLumpGeo, mossMat);
    moss1.position.set(-0.36, 0.085, 0.14);
    moss1.rotation.set(0.15, 0.4, 0.1);
    moss1.scale.set(0.21, 0.085, 0.15);
    moss1.castShadow = true;
    moss1.receiveShadow = true;
    group.add(moss1);
    const moss2 = new THREE.Mesh(mossLumpGeo, mossMat);
    moss2.position.set(-0.47, 0.065, 0.2);
    moss2.rotation.set(0.2, 1.7, 0.15);
    moss2.scale.set(0.13, 0.065, 0.1);
    moss2.castShadow = true;
    moss2.receiveShadow = true;
    group.add(moss2);
    const frondInstances: PropInstance[] = [
      { p: [-0.44, 0.15, 0.18], r: [0.9, 0.4, 0.7], s: [1.4, 1.0, 0.4] },
      { p: [-0.34, 0.17, 0.24], r: [1.1, 2.0, 0.5], s: [1.5, 1.1, 0.42] },
      { p: [-0.46, 0.16, 0.06], r: [0.8, 3.4, 0.9], s: [1.3, 0.95, 0.38] },
    ];
    group.add(buildPropInstances(new THREE.ConeGeometry(0.05, 0.26, 4), leafMat, frondInstances, true));

    settlePropOnGround(group);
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
  // Passive Site-501 residents are harmless wanderers with their own articulated rigs
  // (calm / panic / cower — never attack). They are built by dedicated factories and
  // early-return here so every hostile kind below keeps its exact geometry, mesh count
  // and animation behaviour.
  if (kind === 'dodo') return buildDodoRig(radiusMeters, textures);
  if (kind === 'researcher') return buildResearcherRig(radiusMeters, textures);
  // The Gigantic Ultra is an ultra titan with its own dedicated rig (early-return so every
  // hostile path below keeps its exact geometry, mesh count and animation behaviour).
  if (kind === 'ultra') return buildUltraRig(radiusMeters, textures);
  // The Jungle Campsite humans (campers, vloggers, adventure hunters) live in campModels3d.ts.
  if (kind === 'camper' || kind === 'vlogger' || kind === 'adventurer') return buildCampHumanRig(kind, radiusMeters, textures);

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

/**
 * The Gigantic Ultra — the Prime's elder: an ultra titan roughly 2.5× her linear size,
 * with three times the matriarch's vitality. Authored in metres for radiusMeters = 4.8
 * (about a 10.8 m nose-to-tail footprint, ~5.8 m wide, ~6.4 m to the horn tips, soles at
 * y = 0), facing +X like every other enemy rig. Obsidian/crimson plates, magenta heat,
 * pale white-hot eyes and a forest of swept-back horns; her three tongues — ember orange,
 * brood violet and wind teal — hang beneath the glowing maw.
 */
function buildUltraRig(radiusMeters: number, textures: SharedTextures): Enemy3DRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const rig = new THREE.Group();
  rig.scale.setScalar(Math.max(0.5, radiusMeters / 5.8));
  body.add(rig);

  const carapaceMat = new THREE.MeshStandardMaterial({
    color: '#3a0e18',
    map: textures.chitin,
    bumpMap: textures.chitinBump,
    bumpScale: 0.06,
    roughnessMap: textures.chitinRough,
    roughness: 0.62,
    metalness: 0.08,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: '#5a0d1d',
    map: textures.chitin,
    bumpMap: textures.chitinBump,
    bumpScale: 0.045,
    roughnessMap: textures.chitinRough,
    roughness: 0.54,
    metalness: 0.14,
  });
  const hotMat = new THREE.MeshStandardMaterial({
    color: '#e11d48',
    emissive: '#f43f5e',
    emissiveIntensity: 0.95,
    roughness: 0.34,
    metalness: 0.2,
  });
  const emberMat = new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#f97316', emissiveIntensity: 0.95, roughness: 0.4 });
  const broodMat = new THREE.MeshStandardMaterial({ color: '#a78bfa', emissive: '#8b5cf6', emissiveIntensity: 0.95, roughness: 0.4 });
  const windMat = new THREE.MeshStandardMaterial({ color: '#67e8f9', emissive: '#22d3ee', emissiveIntensity: 0.95, roughness: 0.4 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#ffffff', emissiveIntensity: 1.5, roughness: 0.2, metalness: 0 });
  const tuskMat = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.52, metalness: 0.14 });

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = rig
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // ---- Heavy barrel thorax + underside plate ----
  const thorax = add(
    createSculptedSegmentGeo(3.1, 2.3, 2.65, 18, 12, { frontTaper: 0.8, rearTaper: 0.72, dorsalRidge: 0.22, ribFreq: 4, ribDepth: 0.075 }),
    carapaceMat,
    0.2,
    3.1,
    0
  );
  thorax.castShadow = true;
  const belly = add(new THREE.SphereGeometry(2.0, 14, 10), plateMat, 0.25, 2.2, 0);
  belly.scale.set(1.55, 0.6, 1.32);

  // ---- Abdomen and spiked tail ----
  add(
    createSculptedSegmentGeo(2.4, 1.85, 2.15, 16, 10, { frontTaper: 0.96, rearTaper: 0.56, dorsalRidge: 0.26, ribFreq: 3, ribDepth: 0.065 }),
    carapaceMat,
    -2.7,
    2.95,
    0
  );
  const tailA = add(new THREE.CapsuleGeometry(0.72, 1.5, 4, 8), plateMat, -4.85, 2.45, 0);
  tailA.rotation.z = Math.PI * 0.42;
  const tailB = add(new THREE.CapsuleGeometry(0.54, 1.2, 4, 8), carapaceMat, -6.05, 2.05, 0);
  tailB.rotation.z = Math.PI * 0.38;
  const tailBarb = add(new THREE.ConeGeometry(0.42, 1.5, 6), hotMat, -6.95, 1.72, 0);
  tailBarb.rotation.z = -Math.PI * 0.62;

  // ---- Four pillar legs (hips low on the thorax, feet planted wide) ----
  const legs: Array<{ group: THREE.Group; side: -1 | 1; order: number }> = [];
  const makeLeg = (hx: number, side: -1 | 1, order: number): void => {
    const hip = new THREE.Group();
    hip.position.set(hx, 2.8, side * 1.95);
    rig.add(hip);
    const upper = add(new THREE.CapsuleGeometry(0.5, 1.15, 4, 8), carapaceMat, 0, -0.55, side * 0.26, hip);
    upper.rotation.x = side * 0.42;
    add(new THREE.SphereGeometry(0.5, 10, 8), plateMat, 0.12, -1.12, side * 0.52, hip);
    const shin = add(new THREE.CapsuleGeometry(0.42, 1.05, 4, 8), plateMat, 0.16, -1.6, side * 0.74, hip);
    shin.rotation.x = -side * 0.22;
    const foot = add(new THREE.SphereGeometry(0.64, 10, 8), carapaceMat, 0.3, -2.38, side * 0.8, hip);
    foot.scale.set(1.32, 0.5, 1.06);
    // hot claw tips at the knee and the toe
    const kneeClaw = add(new THREE.ConeGeometry(0.16, 0.72, 6), hotMat, 0.38, -1.16, side * 0.98, hip);
    kneeClaw.rotation.x = side * 0.95;
    const toeClaw = add(new THREE.ConeGeometry(0.13, 0.6, 6), hotMat, 0.98, -2.36, side * 0.86, hip);
    toeClaw.rotation.z = -1.35;
    legs.push({ group: hip, side, order });
  };
  makeLeg(1.7, -1, 0);
  makeLeg(1.7, 1, 1);
  makeLeg(-1.25, -1, 2);
  makeLeg(-1.25, 1, 3);

  // ---- Two massive club-arms ----
  const arms: Array<{ group: THREE.Group; side: -1 | 1 }> = [];
  const makeArm = (side: -1 | 1): void => {
    const shoulder = new THREE.Group();
    shoulder.position.set(2.35, 3.75, side * 2.15);
    rig.add(shoulder);
    const upper = add(new THREE.CapsuleGeometry(0.56, 1.35, 4, 8), carapaceMat, 0.22, -0.72, side * 0.55, shoulder);
    upper.rotation.x = side * 0.38;
    upper.rotation.z = -0.2;
    const elbow = add(new THREE.SphereGeometry(0.58, 10, 8), plateMat, 0.52, -1.42, side * 0.95, shoulder);
    elbow.scale.set(1, 0.95, 1);
    const fore = add(new THREE.CapsuleGeometry(0.62, 1.5, 4, 8), carapaceMat, 0.82, -2.05, side * 1.12, shoulder);
    fore.rotation.x = side * 0.16;
    fore.rotation.z = -0.22;
    const club = add(new THREE.SphereGeometry(0.86, 12, 10), plateMat, 1.02, -2.62, side * 1.22, shoulder);
    club.scale.set(1.18, 0.94, 0.98);
    // three hot knuckle spikes on each club
    const knuckleA = add(new THREE.ConeGeometry(0.2, 0.92, 6), hotMat, 1.52, -2.48, side * 1.1, shoulder);
    knuckleA.rotation.z = -1.15;
    const knuckleB = add(new THREE.ConeGeometry(0.18, 0.82, 6), hotMat, 1.3, -2.52, side * 1.72, shoulder);
    knuckleB.rotation.x = side * 0.8;
    knuckleB.rotation.z = -1.0;
    const knuckleC = add(new THREE.ConeGeometry(0.16, 0.74, 6), hotMat, 1.18, -3.36, side * 1.22, shoulder);
    knuckleC.rotation.z = 0.3;
    arms.push({ group: shoulder, side });
  };
  makeArm(-1);
  makeArm(1);

  // ---- Crown of swept-back horns: head pair rows + a forest on the shoulders/back ----
  const makeHorn = (x: number, y: number, z: number, len: number, rad: number, backTilt: number, mat: THREE.Material = plateMat): THREE.Mesh => {
    const horn = add(new THREE.ConeGeometry(rad, len, 7), mat, x, y, z);
    horn.rotation.z = backTilt;
    horn.rotation.x = z === 0 ? 0 : Math.sign(z) * 0.18;
    return horn;
  };
  // shoulder / back forest (swept back toward the tail and up)
  const backHorns: Array<[number, number, number, number, number]> = [
    [-0.35, 5.25, -1.15, 3.1, 0.46],
    [-0.35, 5.25, 1.15, 3.1, 0.46],
    [-1.45, 5.05, -0.8, 3.8, 0.52],
    [-1.45, 5.05, 0.8, 3.8, 0.52],
    [-2.45, 4.7, 0, 4.2, 0.58],
    [-2.95, 4.35, -0.75, 2.8, 0.4],
    [-2.95, 4.35, 0.75, 2.8, 0.4],
  ];
  for (const [hx, hy, hz, len, rad] of backHorns) {
    makeHorn(hx, hy, hz, len, rad, 0.5 + (Math.abs(hz) * 0.1), busyCarapace(hy, len));
  }
  function busyCarapace(hy: number, len: number): THREE.Material {
    // the tallest crown horns carry a hot tip; others are plated
    return len >= 3.0 ? plateMat : carapaceMat;
  }
  // hot tips on the three tallest horns
  for (const [hx, hy, hz, len, rad] of [
    [-1.45, 5.05, -0.8, 3.8, 0.52],
    [-1.45, 5.05, 0.8, 3.8, 0.52],
    [-2.45, 4.7, 0, 4.2, 0.58],
  ]) {
    const tip = add(new THREE.ConeGeometry(rad * 0.42, len * 0.34, 7), hotMat, hx - Math.sin(0.5) * len * 0.42, hy + Math.cos(0.5) * len * 0.42, hz);
    tip.rotation.z = 0.5;
    tip.rotation.x = hz === 0 ? 0 : Math.sign(hz) * 0.18;
  }

  // ---- Dorsal spine spikes ----
  for (let i = 0; i < 5; i++) {
    const sx = 2.15 - i * 1.0;
    const spike = add(new THREE.ConeGeometry(0.36, 1.15 + (i === 0 || i === 2 ? 0.35 : 0), 6), i % 2 === 0 ? hotMat : plateMat, sx, 5.42 - Math.abs(sx) * 0.12, 0);
    spike.rotation.z = 0.42;
  }

  // ---- Head: horned skull, heavy jaw, glowing maw, tusks, white-hot eyes ----
  const headGroup = new THREE.Group();
  headGroup.position.set(3.15, 3.72, 0);
  rig.add(headGroup);
  add(new THREE.SphereGeometry(1.22, 14, 12), carapaceMat, 0.5, 0.18, 0).scale.set(1.2, 0.98, 1.06);
  const brow = add(new THREE.SphereGeometry(0.85, 12, 8), plateMat, 0.72, 0.72, 0);
  brow.scale.set(1.35, 0.55, 1.25);
  const snout = add(new THREE.SphereGeometry(0.94, 12, 10), plateMat, 1.42, -0.28, 0);
  snout.scale.set(1.28, 0.76, 0.94);
  const jaw = add(new THREE.SphereGeometry(0.78, 12, 8), carapaceMat, 1.46, -0.86, 0);
  jaw.scale.set(1.24, 0.5, 0.9);
  // glowing maw: deep hot core with an ember heart
  const maw = add(new THREE.SphereGeometry(0.56, 12, 10), hotMat, 1.86, -0.62, 0);
  maw.scale.set(0.7, 0.86, 0.9);
  add(new THREE.SphereGeometry(0.3, 10, 8), emberMat, 1.98, -0.62, 0).scale.set(0.7, 0.8, 0.86);
  // curved tusks sweeping forward and up
  for (const side of [-1, 1] as const) {
    const tusk = add(new THREE.ConeGeometry(0.28, 2.0, 7), tuskMat, 2.12, -0.64, side * 0.62);
    tusk.rotation.z = -1.15;
    tusk.rotation.x = side * 0.3;
    const tuskTip = add(new THREE.ConeGeometry(0.12, 0.6, 6), hotMat, 2.82, 0.02, side * 0.74);
    tuskTip.rotation.z = -1.0;
    tuskTip.rotation.x = side * 0.3;
  }
  // crown horns on the skull (two rows, swept back)
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1] as const) {
      makeHorn(0.42 - i * 0.46, 1.1 + i * 0.16, side * (0.48 + i * 0.14), 2.7 - i * 0.32, 0.38 - i * 0.04, 0.62 + i * 0.08, i === 0 ? hotMat : plateMat);
    }
  }
  // white-hot eyes: two large mains, two smaller above, plus brow spikes
  for (const side of [-1, 1] as const) {
    add(new THREE.SphereGeometry(0.27, 10, 8), eyeMat, 1.48, 0.4, side * 0.62);
    add(new THREE.SphereGeometry(0.18, 8, 8), eyeMat, 0.96, 0.78, side * 0.92);
    const browSpike = add(new THREE.ConeGeometry(0.16, 0.86, 6), hotMat, 1.08, 0.9, side * 0.5);
    browSpike.rotation.z = -0.5;
  }

  // ---- Chest vents: glowing slits either side of the sternum ----
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 3; i++) {
      const vent = add(new THREE.BoxGeometry(0.16, 0.72 - i * 0.1, 0.22), hotMat, 2.62 - i * 0.28, 2.55 + i * 0.42, side * (0.86 - i * 0.12));
      vent.rotation.x = side * 0.24;
      vent.rotation.z = 0.28;
    }
  }

  // ---- The three tongues hanging under the maw (ember / brood / wind) ----
  const tongues: THREE.Group[] = [];
  const tongueMats = [emberMat, broodMat, windMat];
  for (let i = 0; i < 3; i++) {
    const tongue = new THREE.Group();
    tongue.position.set(2.95, 2.3, (i - 1) * 0.62);
    tongue.rotation.z = -1.15;
    rig.add(tongue);
    const strand = add(new THREE.ConeGeometry(0.14, 1.9, 6), tongueMats[i], 0, -0.95, 0, tongue);
    strand.rotation.z = 0.06 * (i - 1);
    const bulb = add(new THREE.SphereGeometry(0.18, 8, 8), tongueMats[i], 0.02, -1.9, 0, tongue);
    bulb.scale.set(1, 1.25, 1);
    tongues.push(tongue);
  }

  return {
    root,
    body,
    animate: (time, gaitPhase, aiState, hitFlash, burnTimer, acidTimer = 0) => {
      const moving = aiState === 'approach' || aiState === 'lunge';
      const walkAmp = moving ? 1 : 0.32;
      const bob = Math.abs(Math.sin(gaitPhase)) * (moving ? 0.2 : 0.08);
      const lift = aiState === 'windup' ? 0.34 : aiState === 'charge' ? -0.16 : aiState === 'ko' ? -0.5 : 0;
      body.position.y = bob + lift;
      const lean =
        aiState === 'windup'
          ? 0.25
          : aiState === 'barrage'
            ? 0.1
            : aiState === 'charge'
              ? -0.14
              : aiState === 'lunge'
                ? -0.26
                : aiState === 'recover'
                  ? -0.08
                  : aiState === 'ko'
                    ? -0.42
                    : 0;
      body.rotation.z = lean + Math.sin(time * 1.1) * 0.014;
      body.rotation.x = Math.sin(time * 0.85) * 0.022;

      for (const leg of legs) {
        const phase = gaitPhase + (leg.order < 2 ? 0 : Math.PI) + (leg.side > 0 ? 0.5 : 0);
        leg.group.rotation.z = Math.sin(phase) * 0.24 * walkAmp;
      }
      for (const arm of arms) {
        let pitch = Math.sin(time * 1.15 + (arm.side > 0 ? 1.7 : 0)) * 0.08;
        let spread = arm.side * 0.06;
        if (aiState === 'windup') {
          pitch = -0.72;
          spread = arm.side * 0.38;
        } else if (aiState === 'barrage') {
          pitch = -0.34;
          spread = arm.side * 0.58;
        } else if (aiState === 'charge') {
          pitch = 0.34;
          spread = arm.side * 0.42;
        } else if (aiState === 'lunge') {
          pitch = 0.64;
          spread = arm.side * 0.25;
        } else if (aiState === 'recover') {
          pitch = 0.2;
          spread = arm.side * 0.14;
        } else if (aiState === 'ko') {
          pitch = 0.5;
          spread = arm.side * 0.2;
        }
        arm.group.rotation.z = pitch;
        arm.group.rotation.x = spread;
      }
      headGroup.rotation.z =
        aiState === 'charge' ? -0.2 : aiState === 'lunge' ? -0.1 : aiState === 'windup' ? 0.2 : aiState === 'ko' ? -0.3 : Math.sin(time * 1.4) * 0.045;
      headGroup.rotation.y = aiState === 'recover' ? Math.sin(time * 3) * 0.1 : Math.sin(time * 0.8) * 0.035;

      for (let i = 0; i < tongues.length; i++) {
        tongues[i].rotation.x = Math.sin(time * 2.1 + i * 2.1) * 0.22;
        tongues[i].rotation.z = -1.15 + Math.sin(time * 1.7 + i * 1.3) * 0.12;
      }

      hotMat.emissiveIntensity = 0.85 + Math.sin(time * 3.2) * 0.2 + (aiState === 'windup' || aiState === 'charge' ? 0.35 : 0);
      emberMat.emissiveIntensity = 0.85 + Math.sin(time * 4 + 0.5) * 0.2;
      broodMat.emissiveIntensity = 0.85 + Math.sin(time * 4 + 2.5) * 0.2;
      windMat.emissiveIntensity = 0.85 + Math.sin(time * 4 + 4.5) * 0.2;
      eyeMat.emissiveIntensity = 1.4 + Math.sin(time * 5.5) * 0.25;

      if (hitFlash > 0) {
        carapaceMat.emissive.set('#ffffff');
        carapaceMat.emissiveIntensity = 0.6;
        plateMat.emissive.set('#ffffff');
        plateMat.emissiveIntensity = 0.5;
      } else if (acidTimer > 0) {
        carapaceMat.emissive.set('#84cc16');
        carapaceMat.emissiveIntensity = 0.55 + Math.sin(time * 16) * 0.2;
        plateMat.emissive.set('#84cc16');
        plateMat.emissiveIntensity = 0.48;
      } else if (burnTimer > 0) {
        carapaceMat.emissive.set('#f97316');
        carapaceMat.emissiveIntensity = 0.55;
        plateMat.emissive.set('#f97316');
        plateMat.emissiveIntensity = 0.48;
      } else {
        carapaceMat.emissive.set('#000000');
        carapaceMat.emissiveIntensity = 0;
        plateMat.emissive.set('#000000');
        plateMat.emissiveIntensity = 0;
      }
    },
    dispose: () => disposeObject3D(root),
  };
}

/**
 * Project DODO's only success: a plump, harmless Revenant Dodo. Authored in metres for
 * a 0.70 m collision radius, facing +X like every other enemy rig, with its soles on
 * y = 0. Only calm (idle + waddle), panicked flee and hunkered recover poses exist.
 */
function buildDodoRig(radiusMeters: number, textures: SharedTextures): Enemy3DRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const rig = new THREE.Group();
  body.add(rig);
  rig.scale.setScalar(Math.max(0.3, radiusMeters / 0.7));

  const featherMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.86,
    metalness: 0.02,
    emissive: '#000000',
    emissiveIntensity: 0,
    bumpMap: textures.chitinBump,
    bumpScale: 0.012,
  });
  const tuftMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.84, metalness: 0.02 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#f1e7d0', roughness: 0.92, metalness: 0 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#d9c39a', roughness: 0.54, metalness: 0.02 });
  const beakTipMat = new THREE.MeshStandardMaterial({ color: '#a8906a', roughness: 0.5, metalness: 0.02 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#e8a33d', roughness: 0.62, metalness: 0.02 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 0.38,
    roughness: 0.22,
  });
  const pupilMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.18 });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#fff7ed' });

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = rig
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Plump blue-grey body over a big cream belly/chest; its underside sits ~0.21 m up
  // on short, stout legs.
  const torso = add(new THREE.SphereGeometry(0.36, 16, 12), featherMat, 0, 0.52, 0);
  torso.scale.set(1.08, 0.86, 0.96);
  const belly = add(new THREE.SphereGeometry(0.3, 14, 10), bellyMat, 0.12, 0.43, 0);
  belly.scale.set(1.0, 0.86, 0.93);

  // Head group pivots at the base of the neck so pecks and the fleeing head-stretch
  // read clearly. Its children are authored in world metres minus the pivot (0.22, 0.70, 0).
  const head = new THREE.Group();
  head.position.set(0.22, 0.7, 0);
  rig.add(head);
  const neck = add(new THREE.CylinderGeometry(0.1, 0.145, 0.22, 10), featherMat, 0.04, 0.035, 0, head);
  neck.rotation.z = -0.55;
  const skull = add(new THREE.SphereGeometry(0.155, 14, 10), featherMat, 0.14, 0.1, 0, head);
  skull.scale.set(1.02, 0.97, 0.97);

  for (const side of [-1, 1] as const) {
    // Big round amber eyes with dark pupils and a tiny catch-light.
    add(new THREE.SphereGeometry(0.048, 10, 8), eyeMat, 0.202, 0.145, side * 0.122, head);
    add(new THREE.SphereGeometry(0.025, 8, 6), pupilMat, 0.23, 0.154, side * 0.143, head);
    add(new THREE.SphereGeometry(0.011, 6, 5), glintMat, 0.245, 0.168, side * 0.149, head);
  }

  // Large pale hooked beak: deep upper mandible, downward-curving dark tip and a small
  // lower jaw beneath it.
  const upperBeak = add(new THREE.CylinderGeometry(0.05, 0.105, 0.26, 10), beakMat, 0.295, 0.105, 0, head);
  upperBeak.rotation.z = -1.7;
  upperBeak.scale.z = 1.06;
  const hook = add(new THREE.ConeGeometry(0.052, 0.18, 8), beakTipMat, 0.483, 0.02, 0, head);
  hook.rotation.z = -2.42;
  const lowerBeak = add(new THREE.CylinderGeometry(0.018, 0.07, 0.2, 8), beakTipMat, 0.28, 0.015, 0, head);
  lowerBeak.rotation.z = -1.86;

  // Little swept-back blue-grey crest tuft.
  const crestCenter = add(new THREE.ConeGeometry(0.036, 0.15, 7), tuftMat, 0.019, 0.262, 0, head);
  crestCenter.rotation.z = 1.05;
  for (const side of [-1, 1] as const) {
    const crest = add(new THREE.ConeGeometry(0.033, 0.14, 7), tuftMat, 0.02, 0.258, side * 0.06, head);
    crest.rotation.z = 0.95;
    crest.rotation.x = side * 0.28;
  }

  // Short tufted tail: a cream fan of feathers on a feathered rump.
  const tail = new THREE.Group();
  tail.position.set(-0.33, 0.64, 0);
  rig.add(tail);
  const rump = add(new THREE.SphereGeometry(0.11, 10, 8), featherMat, 0, 0, 0, tail);
  rump.scale.set(0.9, 1.0, 1.05);
  const tailCenter = add(new THREE.ConeGeometry(0.06, 0.32, 7), bellyMat, -0.144, 0.1, 0, tail);
  tailCenter.rotation.z = 1.12;
  for (const side of [-1, 1] as const) {
    const feather = add(new THREE.ConeGeometry(0.055, 0.28, 7), tuftMat, -0.116, 0.0865, side * 0.091, tail);
    feather.rotation.z = 0.98;
    feather.rotation.x = side * 0.55;
  }

  // A pair of small shoulder tufts behind the neck; the cream tail fan below stays the
  // rear silhouette, so the back does not read as a row of spines.
  for (const side of [-1, 1] as const) {
    const tuft = add(new THREE.ConeGeometry(0.036, 0.13, 7), tuftMat, -0.103, 0.791, side * 0.127);
    tuft.rotation.z = 1.3;
    tuft.rotation.x = side * 0.4;
  }

  // Stubby wings: rounded coverts plus two layered primary tips each. Pivots sit at the
  // shoulders so the approach state can flutter them.
  const makeWing = (side: -1 | 1): THREE.Group => {
    const wing = new THREE.Group();
    wing.position.set(0.1, 0.63, side * 0.3);
    rig.add(wing);
    const cover = add(new THREE.SphereGeometry(0.15, 10, 8), tuftMat, -0.04, -0.12, side * 0.085, wing);
    cover.scale.set(0.72, 1.35, 0.42);
    cover.rotation.z = -0.18;
    const primaryA = add(new THREE.ConeGeometry(0.034, 0.14, 6), featherMat, -0.159, -0.186, side * 0.088, wing);
    primaryA.rotation.z = 2.15;
    primaryA.rotation.x = -side * 0.35;
    const primaryB = add(new THREE.ConeGeometry(0.03, 0.13, 6), featherMat, -0.128, -0.197, side * 0.153, wing);
    primaryB.rotation.z = 2.05;
    primaryB.rotation.x = -side * 0.45;
    return wing;
  };
  const wingL = makeWing(-1);
  const wingR = makeWing(1);

  // Stout orange-yellow legs and three-toed feet; each leg pivots at the hip to step.
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(0.01, 0.31, side * 0.17);
    rig.add(leg);
    add(new THREE.CylinderGeometry(0.042, 0.06, 0.245, 8), legMat, 0, -0.1225, 0, leg);
    const pad = add(new THREE.SphereGeometry(0.058, 8, 6), legMat, 0.015, -0.252, 0, leg);
    pad.scale.set(1.05, 0.72, 1.0);
    for (const a of [-0.42, 0, 0.42]) {
      const toe = add(
        new THREE.ConeGeometry(0.034, 0.15, 6),
        legMat,
        0.01 + Math.cos(a) * 0.075,
        -0.276,
        Math.sin(a) * 0.075,
        leg
      );
      toe.rotation.z = -Math.PI * 0.5;
      toe.rotation.y = -a;
    }
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // Drop the whole rig so the toe soles rest exactly on y = 0.
  snapLowestVertexToGround(rig);

  let move = 0;
  let lastGait = 0;
  let lastTime = -1;

  return {
    root,
    body,
    animate: (time, gaitPhase, aiState, hitFlash, burnTimer, acidTimer = 0) => {
      // gaitPhase only advances while the engine moves the dodo, so its rate tells us
      // when to blend from the idle peck/look-around into the waddle.
      if (lastTime < 0 || time < lastTime) {
        lastGait = gaitPhase;
        lastTime = time;
      } else if (time > lastTime) {
        const dt = Math.min(0.1, Math.max(0.001, time - lastTime));
        const target = Math.min(1, Math.abs(gaitPhase - lastGait) / dt / 0.9);
        move += (target - move) * Math.min(1, dt * 9);
        lastGait = gaitPhase;
        lastTime = time;
      }
      const calm = move;
      const idle = 1 - calm;
      const swing = Math.sin(gaitPhase);
      let bob = 0;
      let roll = 0;
      let lean = 0;
      let headDx = 0;
      let headDy = 0;
      let headYaw = 0;
      let headPitch = 0;
      let legSwing = 0;
      let legLift = 0;
      let wingAngle = 0;
      let wingTwitch = 0;
      let tailYaw = 0;
      let tailPitch = 0;
      let tailTilt = 0;

      if (aiState === 'approach') {
        // Panicked waddle: rock hard, stubby wings fluttering, neck stretched forward.
        roll = Math.sin(gaitPhase) * 0.2;
        bob = Math.abs(swing) * 0.04;
        lean = -0.07 + Math.sin(gaitPhase * 2) * 0.025;
        headDx = 0.07;
        headDy = 0.02;
        headPitch = Math.sin(gaitPhase * 2) * 0.07;
        headYaw = Math.sin(time * 3.6) * 0.14;
        legSwing = 0.82;
        wingAngle = 0.55;
        wingTwitch = 0.5;
        tailYaw = Math.sin(gaitPhase) * 0.34;
        tailPitch = 0.12 + Math.sin(gaitPhase * 2) * 0.08;
        tailTilt = 0.03;
      } else if (aiState === 'recover') {
        // Hunkered low, wings tucked tight, head pulled in.
        const tremble = Math.sin(time * 20) * 0.004;
        legLift = 0.07;
        bob = -0.07 + tremble;
        lean = -0.1;
        headDx = -0.02;
        headDy = -0.02;
        headPitch = -0.5 + Math.sin(time * 8) * 0.025;
        headYaw = Math.sin(time * 5.6) * 0.1;
        wingAngle = -0.07;
        tailYaw = Math.sin(time * 4) * 0.08;
        tailPitch = 0.2;
      } else {
        // Calm: an inquisitive idle (gentle bob, look-around, occasional peck, tail wag)
        // blended with a rolling waddle driven by gaitPhase when the dodo is wandering.
        roll = swing * 0.15 * calm;
        bob = (0.5 + 0.5 * Math.sin(time * 2.0)) * 0.008 * idle + Math.abs(swing) * 0.03 * calm;
        lean = -0.025 * calm;
        headYaw = (Math.sin(time * 0.66) * 0.26 + Math.sin(time * 1.9 + 0.8) * 0.1) * idle;
        const peckCycle = (time + 0.9) % 5.3;
        const peck = peckCycle < 0.7 ? Math.sin((peckCycle / 0.7) * Math.PI) * idle : 0;
        headPitch = Math.sin(time * 1.9) * 0.05 * idle + Math.sin(gaitPhase * 2) * 0.06 * calm - peck * 0.95;
        headDx = peck * 0.035;
        headDy = -peck * 0.03;
        legSwing = 0.46;
        wingAngle = 0.03 + Math.sin(time * 1.6) * 0.025 * idle + (0.11 + Math.abs(swing) * 0.1) * calm;
        tailYaw = (Math.sin(time * 3.0) * 0.22 + Math.sin(time * 1.3) * 0.08) * idle + Math.sin(gaitPhase * 2) * 0.28 * calm;
        tailPitch = Math.sin(time * 2.2) * 0.04 * idle + Math.sin(gaitPhase * 2) * 0.03 * calm;
        tailTilt = Math.sin(time * 1.7) * 0.05 * idle;
      }

      // The waddle rolls about the foot line; lift the body slightly so the planted foot
      // (toes reach z ~ 0.24) does not sink through the ground at the extremes of the roll.
      body.position.set(0, bob + Math.abs(Math.sin(roll)) * 0.24, 0);
      body.rotation.set(roll, 0, lean);
      legL.rotation.z = swing * legSwing;
      legR.rotation.z = -swing * legSwing;
      legL.position.y = 0.31 + legLift;
      legR.position.y = 0.31 + legLift;
      head.position.set(0.22 + headDx, 0.7 + headDy, 0);
      head.rotation.set(0, headYaw, headPitch);
      tail.rotation.set(tailTilt, tailYaw, tailPitch);
      // Left wing lifts with positive rotation.x, right wing with negative; mirror it.
      wingL.rotation.x = wingAngle + Math.sin(time * 26 + 0.4) * wingTwitch;
      wingR.rotation.x = -(wingAngle + Math.sin(time * 26 + 1.1) * wingTwitch);

      if (hitFlash > 0) {
        featherMat.emissive.set('#ffffff');
        featherMat.emissiveIntensity = 0.6;
      } else if (acidTimer > 0) {
        featherMat.emissive.set('#84cc16');
        featherMat.emissiveIntensity = 0.55 + Math.sin(time * 16) * 0.2;
      } else if (burnTimer > 0) {
        featherMat.emissive.set('#f97316');
        featherMat.emissiveIntensity = 0.55;
      } else {
        featherMat.emissive.set('#000000');
        featherMat.emissiveIntensity = 0;
      }
    },
    dispose: () => disposeObject3D(root),
  };
}

/**
 * The surviving Site-501 professor: a harmless lab-coated researcher who potters about
 * taking nervous notes on a glowing datapad, bolts with arms flailing and cowers when
 * cornered. Authored in metres for a 0.75 m collision radius, facing +X, shoes on y = 0.
 */
function buildResearcherRig(radiusMeters: number, textures: SharedTextures): Enemy3DRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const rig = new THREE.Group();
  body.add(rig);
  rig.scale.setScalar(Math.max(0.3, radiusMeters / 0.75));

  // Warm off-white with a whisper of self-illumination: the ruins' green hemisphere light
  // otherwise tints a white coat mint, and this keeps it reading as a lab coat at distance.
  const coatMat = new THREE.MeshStandardMaterial({
    color: '#f0ece3',
    roughness: 0.84,
    metalness: 0.02,
    emissive: '#ffe9c9',
    emissiveIntensity: 0.14,
    bumpMap: textures.rockBump,
    bumpScale: 0.005,
    side: THREE.DoubleSide,
  });
  const shirtMat = new THREE.MeshStandardMaterial({ color: '#78909c', roughness: 0.8, metalness: 0.02 });
  const tieMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.62, metalness: 0.04 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.86, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#1b2430', roughness: 0.5, metalness: 0.08 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e8b98f', roughness: 0.72, metalness: 0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#6f757e', roughness: 0.9, metalness: 0 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.38, metalness: 0.35 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: '#dbeafe',
    roughness: 0.12,
    metalness: 0.12,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    emissive: '#93c5fd',
    emissiveIntensity: 0.12,
  });
  const amberMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.42, metalness: 0.15 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    emissive: '#22d3ee',
    emissiveIntensity: 1.35,
    roughness: 0.24,
    metalness: 0.05,
  });

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = rig
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // ---- Legs: dark trousers and rounded shoes, each pivoting at the hip ----
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(0, 0.88, side * 0.115);
    rig.add(leg);
    add(new THREE.CylinderGeometry(0.082, 0.066, 0.82, 8), trouserMat, 0, -0.405, 0, leg);
    const shoe = add(new THREE.CapsuleGeometry(0.06, 0.16, 4, 8), shoeMat, 0.05, -0.815, 0, leg);
    shoe.rotation.z = Math.PI * 0.5;
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // ---- Lab coat: tapered torso, flared split skirt and two hanging coat tails ----
  const torso = add(new THREE.CylinderGeometry(0.215, 0.175, 0.48, 14), coatMat, 0, 1.2, 0);
  torso.scale.set(0.78, 1, 1.2);
  // Open-ended flared skirt with a wide slit at the back (-X); it starts 4 cm proud of the
  // waist at y = 1.0 so its polygonal rim cleanly overlaps the torso (no sawtooth seam),
  // and the slit is wider than the coat tails so those never intersect the shell either.
  const skirt = add(
    new THREE.CylinderGeometry(0.205, 0.27, 0.34, 14, 1, true, -Math.PI * 0.5 + 0.72, Math.PI * 2 - 1.44),
    coatMat,
    0,
    0.83,
    0
  );
  skirt.scale.set(0.76, 1, 1.16);

  const makeCoatTail = (side: -1 | 1): THREE.Group => {
    const tail = new THREE.Group();
    tail.position.set(-0.156, 1.035, side * 0.078);
    rig.add(tail);
    const flap = add(new THREE.BoxGeometry(0.055, 0.46, 0.145), coatMat, 0, -0.23, side * 0.004, tail);
    flap.rotation.y = side * 0.04;
    return tail;
  };
  const coatTailL = makeCoatTail(-1);
  const coatTailR = makeCoatTail(1);

  // Shirt front, teal tie, folded coat lapels and an amber-clipped ID badge on the left chest.
  add(new THREE.BoxGeometry(0.026, 0.22, 0.115), shirtMat, 0.162, 1.335, 0);
  add(new THREE.BoxGeometry(0.022, 0.042, 0.058), tieMat, 0.179, 1.405, 0);
  add(new THREE.BoxGeometry(0.018, 0.17, 0.038), tieMat, 0.178, 1.3, 0);
  for (const side of [-1, 1] as const) {
    const lapel = add(new THREE.BoxGeometry(0.024, 0.28, 0.075), coatMat, 0.17, 1.335, side * 0.105);
    lapel.rotation.x = -side * 0.3;
  }
  const badge = new THREE.Group();
  badge.position.set(0.132, 1.3, -0.158);
  badge.rotation.y = 0.62;
  rig.add(badge);
  add(new THREE.BoxGeometry(0.014, 0.09, 0.066), coatMat, 0, 0, 0, badge);
  add(new THREE.BoxGeometry(0.02, 0.024, 0.04), amberMat, 0.004, 0.052, 0, badge);
  add(new THREE.BoxGeometry(0.008, 0.02, 0.046), tieMat, 0.008, 0.008, 0, badge);

  // ---- Head: skin, nose, ears, balding grey hair, worried brows, glasses, dark eyes ----
  // Pivot at the neck base; children are authored in world metres minus (0, 1.46, 0).
  const head = new THREE.Group();
  head.position.set(0, 1.46, 0);
  rig.add(head);
  add(new THREE.CylinderGeometry(0.052, 0.062, 0.11, 8), skinMat, 0, 0.02, 0, head);
  const skull = add(new THREE.SphereGeometry(0.12, 14, 10), skinMat, 0.015, 0.115, 0, head);
  skull.scale.set(1.02, 1.16, 0.97);
  const nose = add(new THREE.ConeGeometry(0.027, 0.07, 7), skinMat, 0.148, 0.095, 0, head);
  nose.rotation.z = -Math.PI * 0.5 - 0.18;
  for (const side of [-1, 1] as const) {
    const ear = add(new THREE.SphereGeometry(0.032, 8, 6), skinMat, 0, 0.115, side * 0.118, head);
    ear.scale.set(0.65, 1.0, 0.55);
  }

  // Balding professor: a horseshoe of grey hair around the back and sides (temples to just
  // above the ears, leaving the crown and forehead bare) and a thin comb-over wisp on top.
  const hairBand = add(
    new THREE.SphereGeometry(0.127, 18, 8, -Math.PI * 0.62, Math.PI * 1.24, Math.PI * 0.36, Math.PI * 0.22),
    hairMat,
    0.015,
    0.115,
    0,
    head
  );
  hairBand.scale.set(1.02, 1.16, 0.97);
  const combOver = add(new THREE.SphereGeometry(0.045, 10, 6), hairMat, 0.028, 0.243, 0, head);
  combOver.scale.set(1.45, 0.3, 0.82);
  combOver.rotation.z = -0.18;
  for (const side of [-1, 1] as const) {
    const brow = add(new THREE.BoxGeometry(0.016, 0.015, 0.062), hairMat, 0.085, 0.195, side * 0.06, head);
    brow.rotation.x = side * 0.25;
    brow.rotation.y = -side * 0.35;
  }
  for (const side of [-1, 1] as const) {
    add(new THREE.SphereGeometry(0.022, 10, 8), frameMat, 0.108, 0.14, side * 0.058, head);
  }

  // Thin dark frames + pale semi-transparent lenses, with temples running back to the ears.
  const glasses = new THREE.Group();
  glasses.position.set(0.13, 0.142, 0);
  head.add(glasses);
  for (const side of [-1, 1] as const) {
    const lens = add(new THREE.BoxGeometry(0.01, 0.058, 0.066), lensMat, 0, 0, side * 0.062, glasses);
    lens.rotation.y = -side * 0.3;
    const rim = add(new THREE.TorusGeometry(0.032, 0.006, 5, 14), frameMat, 0.004, 0, side * 0.062, glasses);
    rim.rotation.y = Math.PI * 0.5 - side * 0.3;
    rim.scale.set(1.05, 0.9, 1);
    const temple = add(new THREE.BoxGeometry(0.13, 0.011, 0.011), frameMat, -0.068, 0.006, side * 0.107, glasses);
    temple.rotation.y = -side * 0.2;
  }
  add(new THREE.BoxGeometry(0.012, 0.012, 0.062), frameMat, 0.004, 0.01, 0, glasses);

  // ---- Arms: coat sleeves with shoulder caps, elbows and hands ----
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 1.385, side * 0.29);
    rig.add(shoulder);
    const cap = add(new THREE.SphereGeometry(0.084, 10, 8), coatMat, 0, 0, 0, shoulder);
    cap.scale.set(1, 0.95, 0.92);
    add(new THREE.CylinderGeometry(0.072, 0.06, 0.3, 8), coatMat, 0, -0.16, 0, shoulder);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.31, 0);
    shoulder.add(elbow);
    add(new THREE.CylinderGeometry(0.058, 0.05, 0.25, 8), coatMat, 0, -0.13, 0, elbow);
    const hand = add(new THREE.SphereGeometry(0.052, 9, 7), skinMat, 0, -0.285, 0, elbow);
    hand.scale.set(0.86, 1.05, 0.9);
    return { shoulder, elbow };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Glowing datapad in the right hand. Its screen faces back toward the researcher (and
  // any player behind them) and is tilted up so the teal glow reads at gameplay distance.
  const pad = new THREE.Group();
  pad.position.set(0.06, -0.345, 0);
  pad.rotation.z = -0.38;
  armR.elbow.add(pad);
  add(new THREE.BoxGeometry(0.24, 0.03, 0.17), frameMat, 0, 0, 0, pad);
  add(new THREE.BoxGeometry(0.185, 0.014, 0.125), screenMat, 0, 0.017, 0, pad);
  // Thin glowing edge bar on the outer face so the datapad reads as "on" from the front too.
  add(new THREE.BoxGeometry(0.185, 0.008, 0.014), screenMat, 0, -0.017, 0.074, pad);

  // Shoes on y = 0 (the lowest vertex is snapped exactly to the floor).
  snapLowestVertexToGround(rig);

  let move = 0;
  let lastGait = 0;
  let lastTime = -1;

  return {
    root,
    body,
    animate: (time, gaitPhase, aiState, hitFlash, burnTimer, acidTimer = 0) => {
      // gaitPhase only advances while the engine moves the researcher, so its rate tells
      // us when to blend the nervous idle into a brisk walk.
      if (lastTime < 0 || time < lastTime) {
        lastGait = gaitPhase;
        lastTime = time;
      } else if (time > lastTime) {
        const dt = Math.min(0.1, Math.max(0.001, time - lastTime));
        const target = Math.min(1, Math.abs(gaitPhase - lastGait) / dt / 0.9);
        move += (target - move) * Math.min(1, dt * 9);
        lastGait = gaitPhase;
        lastTime = time;
      }
      const calm = move;
      const idle = 1 - calm;
      const swing = Math.sin(gaitPhase);

      let bPY = 0;
      let bPZ = 0;
      let bRX = 0;
      let bRY = 0;
      let bRZ = 0;
      let hipLift = 0;
      let legLZ = 0;
      let legRZ = 0;
      let shLZ = 0;
      let shLX = 0;
      let elLZ = 0;
      let shRZ = 0;
      let shRX = 0;
      let elRZ = 0;
      let headYaw = 0;
      let headPitch = 0;
      let headRoll = 0;
      let headX = 0;
      let headY = 0;
      let tailSwing = -0.06;
      let tailFlare = 0.1;

      if (aiState === 'approach') {
        // Arms-up flailing run; coat tails stream behind.
        bPY = Math.abs(swing) * 0.05;
        bRX = swing * 0.05;
        bRZ = -0.16;
        legLZ = swing * 0.72;
        legRZ = -swing * 0.72;
        shLZ = 1.95 + Math.sin(time * 12.5 + 0.3) * 0.42;
        shLX = -0.3;
        elLZ = 0.85 + Math.sin(time * 11.4 + 1.9) * 0.38;
        shRZ = 1.72 + Math.sin(time * 11.0 + 1.3) * 0.45;
        shRX = 0.3;
        elRZ = 0.82 + Math.sin(time * 12.0 + 0.6) * 0.35;
        headYaw = Math.sin(time * 3.1) * 0.24;
        headPitch = -0.02 + Math.sin(time * 8.5) * 0.04;
        tailSwing = -0.55 + Math.sin(gaitPhase * 2) * 0.14;
        tailFlare = 0.17;
      } else if (aiState === 'recover') {
        // Cornered: drop into a crouch, tuck the head and shield it with both arms.
        const drop = 0.2;
        const tremble = Math.sin(time * 20) * 0.003;
        bPY = -drop + tremble;
        bRX = Math.sin(time * 19) * 0.006;
        bRZ = -0.18;
        hipLift = drop + 0.03;
        legLZ = 0.1;
        legRZ = -0.05;
        // Forearms fold up in front of the face and hands frame the temples: the classic
        // "cover your head" cower, with the datapad held up like a little shield.
        shLZ = 1.68 + Math.sin(time * 18.5) * 0.05;
        shLX = 0.42;
        elLZ = 2.02 + Math.sin(time * 17.5 + 0.8) * 0.06;
        shRZ = 1.62 + Math.sin(time * 18.0 + 0.5) * 0.05;
        shRX = -0.42;
        elRZ = 2.06 + Math.sin(time * 17.0 + 1.7) * 0.06;
        headRoll = 0.05;
        headX = 0.02;
        headY = -0.08;
        headYaw = Math.sin(time * 3.3) * 0.16;
        headPitch = -0.5 + Math.sin(time * 2.1) * 0.04;
        tailSwing = 0.05 + Math.sin(time * 17.5) * 0.02;
        tailFlare = 0.16;
      } else {
        // Calm: nervous look-around, weight shift, fidgeting free hand and the datapad held
        // up; blends into a brisk walk with arm/leg swing when gaitPhase advances.
        bPZ = Math.sin(time * 0.85) * 0.014 * idle;
        bPY = Math.sin(time * 1.25) * 0.006 * idle + Math.abs(swing) * 0.028 * calm;
        bRX = Math.sin(time * 0.85) * 0.028 * idle + swing * 0.04 * calm;
        bRY = Math.sin(time * 0.55 + 0.6) * 0.05 * idle;
        bRZ = -0.045 * calm + Math.sin(time * 1.1) * 0.012 * idle;
        legLZ = swing * 0.5 * calm;
        legRZ = -swing * 0.5 * calm;
        // Free left arm: hangs and fidgets when idle, swings opposite the left leg in stride.
        shLZ = 0.1 - swing * 0.42 * calm + Math.sin(time * 1.1) * 0.06 * idle + Math.sin(time * 2.7) * 0.03 * idle;
        shLX = 0.12;
        elLZ = 0.32 + 0.18 * calm + Math.sin(time * 1.6 + 0.5) * 0.22 * idle;
        // Datapad arm: stays raised in front of the chest; only a small walking bob.
        shRZ = 0.52 + Math.sin(time * 1.2) * 0.03 * idle + Math.sin(gaitPhase * 2) * 0.04 * calm;
        shRX = 0.2;
        elRZ = 0.98 + Math.sin(time * 1.7 + 0.3) * 0.05 * idle + swing * 0.05 * calm;
        headYaw = (Math.sin(time * 0.72) * 0.34 + Math.sin(time * 1.9 + 1.2) * 0.1) * (1 - 0.75 * calm);
        headPitch = -0.035 + Math.sin(time * 1.42 + 0.4) * 0.05 * idle + Math.sin(gaitPhase * 2) * 0.02 * calm;
        headRoll = Math.sin(time * 0.72 + 0.4) * 0.03 * idle;
        tailSwing = -0.06 - 0.16 * calm + Math.sin(gaitPhase * 2) * 0.07 * calm + Math.sin(time * 1.4) * 0.03 * idle;
        tailFlare = 0.1 + 0.04 * calm;
      }

      // Whole-body sway/lean. The lean pivots at the ground line; legs are children of the
      // rig and the cower state lifts the hips to keep the shoes on the floor while crouching.
      body.position.set(0, bPY, bPZ);
      body.rotation.set(bRX, bRY, bRZ);
      legL.position.y = 0.88 + hipLift;
      legR.position.y = 0.88 + hipLift;
      legL.rotation.z = legLZ;
      legR.rotation.z = legRZ;
      armL.shoulder.rotation.set(shLX, 0, shLZ);
      armL.elbow.rotation.z = elLZ;
      armR.shoulder.rotation.set(shRX, 0, shRZ);
      armR.elbow.rotation.z = elRZ;
      head.position.set(headX, 1.46 + headY, 0);
      head.rotation.set(headRoll, headYaw, headPitch);
      coatTailL.rotation.set(tailFlare, 0, tailSwing);
      coatTailR.rotation.set(-tailFlare, 0, tailSwing);

      if (hitFlash > 0) {
        coatMat.emissive.set('#ffffff');
        coatMat.emissiveIntensity = 0.6;
      } else if (acidTimer > 0) {
        coatMat.emissive.set('#84cc16');
        coatMat.emissiveIntensity = 0.55 + Math.sin(time * 16) * 0.2;
      } else if (burnTimer > 0) {
        coatMat.emissive.set('#f97316');
        coatMat.emissiveIntensity = 0.55;
      } else {
        coatMat.emissive.set('#ffe9c9');
        coatMat.emissiveIntensity = 0.14;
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

// ============================================================================
// LARVAL BODIES — facehugger → cocoon → nymph
// ============================================================================
// The hand-built bodies for the first half of the matriarch's larval ladder
// (egg → facehugger → cocoon → nymph → juvenile → matriarch → apex, see lifecycle.ts).
// Same conventions as the adult: facing +X, bottom-centre at y = 0, metres, and
// every texture optional. Shared geometries and a hard mesh ceiling keep the
// whole ladder affordable at 60 fps.
//
// Stage forms (lifecycle.ts STAGE_FORMS) reskin these three builders through an
// optional `variant` argument. A variant is a parameterisation of the same body —
// proportions, palette and a handful of extra/removed parts — so the base form is
// unchanged and all bodies share the same geometry helpers.

export interface LifeFormRig {
  root: THREE.Group;
  animate: (params: {
    time: number;
    gaitPhase: number;
    speedRatio: number;
    isLatching: boolean;
    hitFlash?: number;
  }) => void;
  dispose: () => void;
}

/** Facehugger body forms chosen at the first selection moment. */
export type FacehuggerVariant = 'base' | 'clasper' | 'skitter';
/** Cocoon body forms chosen at pupation. */
export type CocoonVariant = 'base' | 'brood_sac' | 'iron_sac';
/** Nymph body forms chosen at emergence (also the lineage commitment). */
export type NymphVariant = 'base' | 'pyre_nymph' | 'stalker_nymph' | 'brood_nymph';

// ---- shared larval helpers -------------------------------------------------

/** Hit flash colour shared by the larval bodies; every flash leaves the rest look intact. */
const HIT_FLASH_COLOR = new THREE.Color(0.55, 0.12, 0.07);

interface FlashTarget {
  mat: THREE.MeshStandardMaterial;
  restEmissive: THREE.Color;
  restIntensity: number;
  gain: number;
}

/** Remembers a material's rest emissive so `applyFlash` can tint it and restore it exactly. */
function flashTarget(mat: THREE.MeshStandardMaterial, gain = 0): FlashTarget {
  return {
    mat,
    restEmissive: mat.emissive.clone(),
    restIntensity: mat.emissiveIntensity,
    gain,
  };
}

function applyFlash(targets: FlashTarget[], flash: number, color: THREE.Color = HIT_FLASH_COLOR): void {
  for (const target of targets) {
    target.mat.emissive.copy(target.restEmissive).lerp(color, flash);
    target.mat.emissiveIntensity = target.restIntensity + flash * target.gain;
  }
}

const _groundProbe = new THREE.Vector3();

/** Lowest world-space vertex of an object hierarchy (a Box3 over-estimates on rotated bones). */
function lowestVertexYOf(obj: THREE.Object3D): number {
  obj.updateMatrixWorld(true);
  let min = Infinity;
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const posAttr = mesh.geometry.attributes.position;
    if (!posAttr) return;
    for (let i = 0; i < posAttr.count; i++) {
      _groundProbe.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      if (_groundProbe.y < min) min = _groundProbe.y;
    }
  });
  return min;
}

/**
 * Drops/raises a group so its lowest vertex rests on y = 0. Callers snap an inner
 * group (never `root`) because the engine repositions `root` every frame.
 */
function snapLowestVertexToGround(group: THREE.Group): number {
  const lowest = lowestVertexYOf(group);
  if (Number.isFinite(lowest)) group.position.y -= lowest;
  return lowest;
}

/**
 * Vertical ovoid profile from y = 0 (base) to y = height (crown). `power` < 1
 * pushes the widest point below the middle so the shape reads as an egg with a
 * broad base; `roundness` < 1 blunts both poles into rounded egg caps instead of
 * the pointed spindle used by the silk cocoon; optional banding builds the ridged
 * iron shell.
 */
function createEggLatheGeo(
  radius: number,
  height: number,
  rings: number,
  radialSegments: number,
  power = 0.8,
  bandDepth = 0,
  bandFreq = 0,
  roundness = 1
): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= rings; i++) {
    const u = i / rings;
    const shape = Math.pow(Math.sin(Math.pow(u, power) * Math.PI), roundness);
    const band = 1 + bandDepth * Math.sin(u * Math.PI * bandFreq);
    profile.push(new THREE.Vector2(Math.max(0.002, radius * shape * band), u * height));
  }
  return applyCavityAO(
    new THREE.LatheGeometry(profile, radialSegments),
    (_x, y) => 0.62 + 0.38 * Math.min(1, Math.max(0, y / (height * 0.42)))
  );
}

/** Orients a unit-height cylinder mesh (Y-centred) between two points in its parent. */
function orientStrut(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = Math.max(1e-4, dir.length());
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.scale.set(1, len, 1);
}

/**
 * The facehugger: the second life stage, rebuilt from the old blind grub into a low,
 * wide clamp ~0.55 m long, ~0.35 m across and ~0.11 m tall. It has no eyes. Eight
 * two-segment bone-pale limbs splay out from under the hull and curve forward to
 * cage a face; a flat circular palm ringed by eight closing clamps presses over the
 * mouth, with a small dark maw at its centre; and a segmented tail hooks out behind
 * and under it. The grub's sticky under-setae survive as a few short rows on the
 * belly, tucked between the hips, that press flat when it clamps on.
 *
 * Variants share the hull/limb/tail builder and swap proportions, palette and parts:
 *  - `clasper`: squat and strong — shorter, thicker limbs on a wider stance, a
 *    longer tail that curls further (10 segments, curling up at the tip), darker
 *    carapace with bone-pale grip tips.
 *  - `skitter`: spindly and quick — a narrow (~0.31 m across) pale hull riding
 *    higher on long, thin legs, a shortened 5-segment tail, longer fangs and dark
 *    bands across the chitin and tail.
 *
 * Same conventions as the rest of the ladder: facing +X, bottom-centre at y = 0,
 * metres, optional shared textures, shared geometries, and `dispose()` frees the
 * whole hierarchy. Base: 63 meshes; clasper: 64; skitter: 64 — all under the
 * ladder's 75-mesh ceiling.
 */
export function buildFacehugger3D(
  textures?: SharedTextures,
  variant: FacehuggerVariant = 'base'
): LifeFormRig {
  const isClasper = variant === 'clasper';
  const isSkitter = variant === 'skitter';

  const root = new THREE.Group();
  const rigGroup = new THREE.Group();
  rigGroup.name = 'fhw_rig';
  root.add(rigGroup);
  // The hull carries body, mouth and tail; the limbs live beside it, so the hull can
  // squash down onto a host without driving the tarsal claws through the floor.
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'fhw_hull';
  rigGroup.add(bodyGroup);
  const limbGroup = new THREE.Group();
  limbGroup.name = 'fhw_limbs';
  rigGroup.add(limbGroup);
  // Skitter carries its hull higher on longer legs; every hull part shares this lift
  // pivot so mouth, setae and tail ride up with it while the two body groups still
  // take the gait bob and latch squash.
  const coreGroup = new THREE.Group();
  coreGroup.name = 'fhw_core';
  coreGroup.position.y = isSkitter ? 0.022 : 0;
  bodyGroup.add(coreGroup);

  // Pale chitin carapace, darker dorsal plates, soft belly, bone-pale limbs and
  // near-black keratin for the claw tips — all reusing the shared PBR maps.
  // Clasper darkens the shell and brings bone-pale grip tips; skitter pales the
  // chitin and adds dark banding.
  const carapaceColor = isClasper ? '#584636' : isSkitter ? '#d5c3a0' : '#a89272';
  const plateColor = isClasper ? '#3d3026' : isSkitter ? '#a08a66' : '#8a7358';
  const bellyColor = isClasper ? '#b29b7a' : isSkitter ? '#e9dabb' : '#d8cbb0';
  const limbColor = isClasper ? '#cdb88e' : isSkitter ? '#e2d3af' : '#dcccaa';
  const clawColor = isClasper ? '#2b2119' : isSkitter ? '#34281e' : '#3b2c21';
  const mawColor = isClasper ? '#1d1310' : '#241714';
  const setaColor = isClasper ? '#ecdfbf' : isSkitter ? '#f6ebd2' : '#f3e7cd';
  const setaEmissive = isClasper ? '#dcc79c' : isSkitter ? '#ead9b0' : '#e6d3ab';

  const carapaceMat = new THREE.MeshStandardMaterial({
    color: carapaceColor,
    emissive: '#000000',
    map: textures?.chitin ?? null,
    normalMap: textures?.chitinNormal ?? null,
    normalScale: new THREE.Vector2(isClasper ? 1.15 : 0.9, isClasper ? 1.15 : 0.9),
    roughnessMap: textures?.chitinRough ?? null,
    roughness: isClasper ? 0.5 : 0.58,
    metalness: isClasper ? 0.16 : 0.1,
    vertexColors: true,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: plateColor,
    map: textures?.chitin ?? null,
    normalMap: textures?.chitinNormal ?? null,
    normalScale: new THREE.Vector2(isClasper ? 1.3 : 1.15, isClasper ? 1.3 : 1.15),
    roughnessMap: textures?.chitinRough ?? null,
    roughness: isClasper ? 0.48 : 0.52,
    metalness: isClasper ? 0.18 : 0.14,
    vertexColors: true,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: bellyColor,
    map: textures?.flesh ?? null,
    normalMap: textures?.fleshNormal ?? null,
    normalScale: new THREE.Vector2(isClasper ? 0.7 : 0.6, isClasper ? 0.7 : 0.6),
    roughnessMap: textures?.fleshRough ?? null,
    roughness: isClasper ? 0.44 : 0.46,
    metalness: isClasper ? 0.04 : 0.03,
    vertexColors: true,
  });
  const limbMat = new THREE.MeshStandardMaterial({
    color: limbColor,
    map: textures?.bone ?? null,
    normalMap: textures?.boneNormal ?? null,
    normalScale: new THREE.Vector2(isClasper ? 0.9 : 0.8, isClasper ? 0.9 : 0.8),
    roughnessMap: textures?.boneRough ?? null,
    roughness: isClasper ? 0.46 : 0.5,
    metalness: isClasper ? 0.06 : 0.05,
    vertexColors: true,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: clawColor,
    map: textures?.bone ?? null,
    normalMap: textures?.boneNormal ?? null,
    roughness: isClasper ? 0.4 : 0.44,
    metalness: isClasper ? 0.12 : 0.08,
    vertexColors: true,
  });
  const mawMat = new THREE.MeshStandardMaterial({
    color: mawColor,
    map: textures?.flesh ?? null,
    roughness: 0.36,
    metalness: 0.02,
    vertexColors: true,
  });
  const setaMat = new THREE.MeshStandardMaterial({
    color: setaColor,
    emissive: setaEmissive,
    emissiveIntensity: 0.12,
    roughness: 0.34,
    metalness: 0.02,
    transparent: true,
    opacity: 0.82,
    vertexColors: true,
  });
  // Clasper's bone-pale grip tips (tarsal claws, fingers, tail spike).
  const gripMat = isClasper
    ? new THREE.MeshStandardMaterial({
        color: '#eadfbd',
        map: textures?.bone ?? null,
        normalMap: textures?.boneNormal ?? null,
        roughnessMap: textures?.boneRough ?? null,
        roughness: 0.42,
        metalness: 0.04,
        vertexColors: true,
      })
    : null;
  // Skitter's dark banding on the pale chitin.
  const bandMat = isSkitter
    ? new THREE.MeshStandardMaterial({
        color: '#33291f',
        map: textures?.chitin ?? null,
        normalMap: textures?.chitinNormal ?? null,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughnessMap: textures?.chitinRough ?? null,
        roughness: 0.5,
        metalness: 0.2,
        vertexColors: true,
      })
    : null;
  // Every body material takes the flash tint and is restored to its rest emissive;
  // the optional grip/band materials join the list for their variants.
  const flashTargets: FlashTarget[] = [
    carapaceMat,
    plateMat,
    bellyMat,
    limbMat,
    clawMat,
    mawMat,
    setaMat,
  ].map((mat) => flashTarget(mat, 0));
  if (gripMat) flashTargets.push(flashTarget(gripMat, 0));
  if (bandMat) flashTargets.push(flashTarget(bandMat, 0));

  // ---- hull -----------------------------------------------------------------
  // Low wide carapace: widest just behind the shoulders, tapering fore and aft.
  const hullSpec = isClasper
    ? {
        rx: 0.142,
        ry: 0.046,
        rz: 0.122,
        x: 0.008,
        y: 0.056,
        frontTaper: 0.7,
        rearTaper: 0.68,
        dorsalRidge: 0.12,
        ventralPinch: 0.3,
        ribFreq: 4,
        ribDepth: 0.05,
      }
    : isSkitter
      ? {
          rx: 0.14,
          ry: 0.038,
          rz: 0.086,
          x: 0.015,
          y: 0.058,
          frontTaper: 0.76,
          rearTaper: 0.74,
          dorsalRidge: 0.08,
          ventralPinch: 0.36,
          ribFreq: 5,
          ribDepth: 0.04,
        }
      : {
          rx: 0.135,
          ry: 0.041,
          rz: 0.104,
          x: 0.015,
          y: 0.058,
          frontTaper: 0.74,
          rearTaper: 0.72,
          dorsalRidge: 0.1,
          ventralPinch: 0.34,
          ribFreq: 4,
          ribDepth: 0.045,
        };
  const hull = new THREE.Mesh(
    createSculptedSegmentGeo(hullSpec.rx, hullSpec.ry, hullSpec.rz, 20, 12, {
      frontTaper: hullSpec.frontTaper,
      rearTaper: hullSpec.rearTaper,
      dorsalRidge: hullSpec.dorsalRidge,
      ventralPinch: hullSpec.ventralPinch,
      ribFreq: hullSpec.ribFreq,
      ribDepth: hullSpec.ribDepth,
    }),
    carapaceMat
  );
  hull.position.set(hullSpec.x, hullSpec.y, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  coreGroup.add(hull);

  // Darker dorsal carapace plate, overhanging the hull at the sides.
  const shellSpec = isClasper
    ? { rx: 0.126, ry: 0.028, rz: 0.124, x: 0, y: 0.071, frontTaper: 0.5, rearTaper: 0.72, ribDepth: 0.07 }
    : isSkitter
      ? { rx: 0.127, ry: 0.022, rz: 0.088, x: 0, y: 0.072, frontTaper: 0.56, rearTaper: 0.8, ribDepth: 0.05 }
      : { rx: 0.12, ry: 0.024, rz: 0.104, x: 0, y: 0.072, frontTaper: 0.52, rearTaper: 0.76, ribDepth: 0.06 };
  const shell = new THREE.Mesh(
    createSculptedSegmentGeo(shellSpec.rx, shellSpec.ry, shellSpec.rz, 18, 10, {
      frontTaper: shellSpec.frontTaper,
      rearTaper: shellSpec.rearTaper,
      dorsalRidge: isClasper ? 0.18 : isSkitter ? 0.12 : 0.16,
      ribFreq: isSkitter ? 4 : 3,
      ribDepth: shellSpec.ribDepth,
    }),
    plateMat
  );
  shell.position.set(shellSpec.x, shellSpec.y, 0);
  shell.castShadow = true;
  coreGroup.add(shell);

  // Soft belly plate the sticky setae root into.
  const bellySpec = isClasper
    ? { rx: 0.134, ry: 0.031, rz: 0.108, x: 0.008, y: 0.036, frontTaper: 0.78, rearTaper: 0.72, ribDepth: 0.035 }
    : isSkitter
      ? { rx: 0.124, ry: 0.026, rz: 0.07, x: 0.012, y: 0.04, frontTaper: 0.82, rearTaper: 0.78, ribDepth: 0.028 }
      : { rx: 0.122, ry: 0.028, rz: 0.086, x: 0.012, y: 0.038, frontTaper: 0.8, rearTaper: 0.74, ribDepth: 0.03 };
  const belly = new THREE.Mesh(
    createSculptedSegmentGeo(bellySpec.rx, bellySpec.ry, bellySpec.rz, 14, 9, {
      frontTaper: bellySpec.frontTaper,
      rearTaper: bellySpec.rearTaper,
      dorsalRidge: 0.0,
      ventralPinch: isClasper ? 0.14 : 0.12,
      ribFreq: 3,
      ribDepth: bellySpec.ribDepth,
    }),
    bellyMat
  );
  belly.position.set(bellySpec.x, bellySpec.y, 0);
  belly.receiveShadow = true;
  coreGroup.add(belly);

  // Short neck housing that carries the face clamp; kept wide so the palm blends
  // into the hull instead of reading as a ball on a stick.
  const neckSpec = isClasper
    ? { rx: 0.055, ry: 0.044, rz: 0.07, x: 0.16, y: 0.058 }
    : isSkitter
      ? { rx: 0.062, ry: 0.032, rz: 0.05, x: 0.164, y: 0.058 }
      : { rx: 0.05, ry: 0.038, rz: 0.056, x: 0.158, y: 0.06 };
  const neck = new THREE.Mesh(
    createSculptedSegmentGeo(neckSpec.rx, neckSpec.ry, neckSpec.rz, 12, 9, {
      frontTaper: 0.86,
      rearTaper: 0.9,
      dorsalRidge: 0.08,
      ribFreq: 2,
      ribDepth: 0.03,
    }),
    plateMat
  );
  neck.position.set(neckSpec.x, neckSpec.y, 0);
  neck.castShadow = true;
  coreGroup.add(neck);

  // ---- mouth: flat palm + 8 finger clamps + dark maw --------------------------
  // Palm is a flattened disc facing +X: the "headcrab mouth" faceplate. Clasper's
  // clamp is bigger and heavier; skitter's is narrower, with longer fangs.
  // Clasper's clamp sits a touch high on the hull so its heavier lip stays clear of
  // the floor even through the latch squash; the tarsal claws remain the contact.
  const mouthY = isClasper ? 0.06 : 0.058;
  const mouthX = isClasper ? 0.214 : isSkitter ? 0.213 : 0.212;
  const mouthZ = isClasper ? 0.06 : isSkitter ? 0.046 : 0.052;
  const mouthRy = isClasper ? 0.048 : isSkitter ? 0.04 : 0.046;
  const palm = new THREE.Mesh(
    applyCavityAO(new THREE.SphereGeometry(1, 16, 12), (_x, y) => (y < 0 ? 0.7 : 1)),
    limbMat
  );
  palm.scale.set(isClasper ? 0.018 : isSkitter ? 0.016 : 0.017, mouthRy, mouthZ);
  palm.position.set(mouthX, mouthY, 0);
  palm.castShadow = true;
  coreGroup.add(palm);

  // Raised keratin lip around the clamp ring (wider than it is tall, like a face).
  const mouthLip = new THREE.Mesh(
    applyCavityAO(new THREE.TorusGeometry(0.048, 0.006, 6, 20), () => 0.92),
    plateMat
  );
  mouthLip.rotation.y = Math.PI * 0.5;
  mouthLip.position.set(mouthX + 0.012, mouthY, 0);
  mouthLip.scale.set(mouthZ / 0.048, mouthRy / 0.048, 1);
  coreGroup.add(mouthLip);

  // Small dark maw at the centre of the palm: the funnel's dark rim stands just
  // proud of the faceplate so it reads as a mouth rather than being swallowed.
  const maw = new THREE.Mesh(
    createThroatCavityGeo(isClasper ? 0.025 : isSkitter ? 0.019 : 0.022, isClasper ? 0.03 : isSkitter ? 0.026 : 0.028),
    mawMat
  );
  maw.position.set(mouthX, mouthY, 0);
  maw.name = 'fhw_maw';
  coreGroup.add(maw);

  const mouthGroup = new THREE.Group();
  mouthGroup.name = 'fhw_mouth';
  coreGroup.add(mouthGroup);

  // Fingers: the eight "fangs" around the clamp. Clasper's are thicker, skitter's
  // are noticeably longer and thinner so they lead the silhouette; clasper's tips
  // stay bone-pale while everyone else's darken to keratin.
  const FINGER_LEN = isClasper ? 0.05 : isSkitter ? 0.08 : 0.052;
  const FINGER_RING_Y = isClasper ? 0.046 : isSkitter ? 0.034 : 0.04;
  const FINGER_RING_Z = isClasper ? 0.056 : isSkitter ? 0.041 : 0.047;
  const PALM_X = mouthX + 0.007;
  const FINGER_SPLAY_Y = isClasper ? 0.16 : isSkitter ? 0.2 : 0.14;
  const FINGER_SPLAY_Z = isClasper ? 0.34 : isSkitter ? 0.38 : 0.26;
  const FINGER_TIP_DARK = isClasper ? 0.14 : isSkitter ? 0.88 : 0.82;
  const boneAxis = new THREE.Vector3(0, -1, 0);
  const fingerGeo = createTaperedLimbGeo(
    FINGER_LEN,
    isClasper ? 0.0092 : isSkitter ? 0.0056 : 0.0074,
    isClasper ? 0.0036 : isSkitter ? 0.0019 : 0.0026,
    0.07,
    0,
    7,
    6
  );
  // Bake keratin-dark tips into the finger vertex colours — dark tips without an
  // extra mesh per finger (the whole rig stays under 70 meshes).
  {
    const fpos = fingerGeo.attributes.position;
    const fcol = fingerGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < fpos.count; i++) {
      const t = Math.min(1, Math.max(0, -fpos.getY(i) / FINGER_LEN));
      const dark = 1 - FINGER_TIP_DARK * Math.pow(t, 2.1);
      fcol.setXYZ(i, fcol.getX(i) * dark, fcol.getY(i) * dark, fcol.getZ(i) * dark);
    }
    fcol.needsUpdate = true;
  }
  const fingers: Array<{ pivot: THREE.Group; base: THREE.Quaternion; closeAxis: THREE.Vector3 }> = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const radial = new THREE.Vector3(0, Math.sin(a), Math.cos(a));
    // The clamp ring is wider than it is tall so it can cup a face; the fingers
    // splay only slightly at rest and converge hard when they close.
    const dir = new THREE.Vector3(1, radial.y * FINGER_SPLAY_Y, radial.z * FINGER_SPLAY_Z).normalize();
    const pivot = new THREE.Group();
    pivot.position.set(PALM_X, mouthY + radial.y * FINGER_RING_Y, radial.z * FINGER_RING_Z);
    const base = new THREE.Quaternion().setFromUnitVectors(boneAxis, dir);
    pivot.quaternion.copy(base);
    const finger = new THREE.Mesh(fingerGeo, limbMat);
    finger.name = 'fhw_maw_finger';
    finger.castShadow = true;
    pivot.add(finger);
    mouthGroup.add(pivot);
    // Rotating about -(dir x radial) drives the fingertip toward the maw axis.
    const closeAxis = new THREE.Vector3().crossVectors(dir, radial).normalize().negate();
    fingers.push({ pivot, base, closeAxis });
  }

  // ---- four pairs of two-segment limbs ---------------------------------------
  // Every upper bone has the same length and the same hip-to-knee drop, and every
  // lower bone shares one geometry whose tarsal apex lands exactly on y = 0, so all
  // eight claws are co-planar on the floor by construction. Clasper shortens and
  // thickens both bones and widens the stance; skitter lengthens and thins them.
  const HIP_Y = isClasper ? 0.066 : isSkitter ? 0.086 : 0.062;
  const UPPER_LEN = isClasper ? 0.1 : isSkitter ? 0.15 : 0.12;
  const UPPER_DROP = isClasper ? 0.018 : isSkitter ? 0.02 : 0.017;
  const KNEE_Y = HIP_Y - UPPER_DROP;
  const LOWER_LEN = isClasper ? 0.07 : isSkitter ? 0.1 : 0.085;
  const TIP_LEN = isClasper ? 0.016 : isSkitter ? 0.014 : 0.014;
  const TARSUS_R = isClasper ? 0.0068 : isSkitter ? 0.004 : 0.0052;
  const JOINT_R = isClasper ? 0.012 : isSkitter ? 0.0068 : 0.009;
  const LOWER_VY = -KNEE_Y / (LOWER_LEN + TIP_LEN);
  const UPPER_HORIZ = Math.sqrt(UPPER_LEN * UPPER_LEN - UPPER_DROP * UPPER_DROP);
  const upperGeo = createTaperedLimbGeo(
    UPPER_LEN,
    isClasper ? 0.0155 : isSkitter ? 0.0082 : 0.0115,
    isClasper ? 0.0105 : isSkitter ? 0.0052 : 0.0078,
    0.035,
    0,
    8,
    7
  );
  const lowerGeo = createTaperedLimbGeo(
    LOWER_LEN,
    isClasper ? 0.0102 : isSkitter ? 0.0054 : 0.0072,
    isClasper ? 0.0054 : isSkitter ? 0.0024 : 0.0036,
    0.02,
    0,
    7,
    6
  );
  const tarsusMat = isClasper ? gripMat ?? clawMat : clawMat;
  const tarsusGeo = applyCavityAO(new THREE.ConeGeometry(TARSUS_R, TIP_LEN, 5), (_x, y) =>
    y < 0 ? 0.4 : 0.9
  );
  const jointGeo = applyCavityAO(new THREE.SphereGeometry(JOINT_R, 8, 6), () => 0.9);
  const upAxis = new THREE.Vector3(0, 1, 0);
  // Base `tipZ` values are the historic lower-bone z targets; clasper/skitter tipZ
  // values are solved to land the tarsal apex on that z, so the wider/narrower
  // stance is exact rather than a side-effect of limb length.
  const tipSpan = isClasper || isSkitter ? LOWER_LEN + TIP_LEN : LOWER_LEN;
  const legSpecs = isClasper
    ? [
        { hipX: 0.096, hipZ: 0.066, kx: 0.07, kz: 0.086, tipZ: 0.21 },
        { hipX: 0.04, hipZ: 0.072, kx: 0.074, kz: 0.082, tipZ: 0.214 },
        { hipX: -0.004, hipZ: 0.072, kx: 0.058, kz: 0.09, tipZ: 0.216 },
        { hipX: -0.056, hipZ: 0.064, kx: 0.044, kz: 0.1, tipZ: 0.21 },
      ]
    : isSkitter
      ? [
          { hipX: 0.1, hipZ: 0.034, kx: 0.085, kz: 0.065, tipZ: 0.146 },
          { hipX: 0.044, hipZ: 0.038, kx: 0.085, kz: 0.065, tipZ: 0.145 },
          { hipX: -0.006, hipZ: 0.036, kx: 0.065, kz: 0.07, tipZ: 0.146 },
          { hipX: -0.06, hipZ: 0.028, kx: 0.05, kz: 0.066, tipZ: 0.148 },
        ]
      : [
          // hipX, hipZ, knee dir (x,z), tip z — every tip lands forward of its hip, so
          // the four pairs fan forward and cage the face instead of sticking straight out.
          { hipX: 0.105, hipZ: 0.048, kx: 0.075, kz: 0.092, tipZ: 0.17 },
          { hipX: 0.045, hipZ: 0.055, kx: 0.08, kz: 0.088, tipZ: 0.16 },
          { hipX: -0.005, hipZ: 0.055, kx: 0.06, kz: 0.098, tipZ: 0.166 },
          { hipX: -0.06, hipZ: 0.048, kx: 0.045, kz: 0.11, tipZ: 0.162 },
        ];
  interface LegRig {
    pivot: THREE.Group;
    base: THREE.Quaternion;
    knee: THREE.Group;
    kneeBase: THREE.Quaternion;
    kneeLiftAxis: THREE.Vector3;
    liftAxis: THREE.Vector3;
    inwardSign: number;
    phase: number;
  }
  const legs: LegRig[] = [];
  for (let p = 0; p < legSpecs.length; p++) {
    const spec = legSpecs[p];
    for (const side of [-1, 1] as const) {
      const kSpread = Math.hypot(spec.kx, spec.kz);
      const hip = new THREE.Vector3(spec.hipX, HIP_Y, side * spec.hipZ);
      const knee = new THREE.Vector3(
        spec.hipX + (spec.kx / kSpread) * UPPER_HORIZ,
        KNEE_Y,
        side * (spec.hipZ + (spec.kz / kSpread) * UPPER_HORIZ)
      );
      // Lower-bone direction solved so the tarsal apex reaches y = 0 exactly.
      const vz = (side * spec.tipZ - knee.z) / tipSpan;
      const vx = Math.sqrt(Math.max(0.02, 1 - LOWER_VY * LOWER_VY - vz * vz));
      const lowerDir = new THREE.Vector3(vx, LOWER_VY, vz);
      const tip = knee.clone().addScaledVector(lowerDir, LOWER_LEN);

      const qHip = new THREE.Quaternion().setFromUnitVectors(boneAxis, knee.clone().sub(hip).normalize());
      const qKneeWorld = new THREE.Quaternion().setFromUnitVectors(boneAxis, lowerDir.clone());
      const qKneeLocal = qHip.clone().invert().multiply(qKneeWorld);

      const pivot = new THREE.Group();
      pivot.position.copy(hip);
      pivot.quaternion.copy(qHip);
      limbGroup.add(pivot);
      const upper = new THREE.Mesh(upperGeo, limbMat);
      upper.castShadow = true;
      pivot.add(upper);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -UPPER_LEN, 0);
      kneePivot.quaternion.copy(qKneeLocal);
      pivot.add(kneePivot);
      const lower = new THREE.Mesh(lowerGeo, limbMat);
      lower.castShadow = true;
      kneePivot.add(lower);

      // Dark claw tip: cone centred so its apex sits exactly TIP_LEN past the bone.
      const tarsus = new THREE.Mesh(tarsusGeo, tarsusMat);
      tarsus.name = 'fhw_tarsus';
      tarsus.rotation.x = Math.PI;
      tarsus.position.set(0, -LOWER_LEN - TIP_LEN * 0.5, 0);
      kneePivot.add(tarsus);
      // Dark ball joint so the two-segment articulation reads at a distance.
      const kneeBall = new THREE.Mesh(jointGeo, clawMat);
      kneePivot.add(kneeBall);

      const armDir = tip.clone().sub(hip);
      armDir.y = 0;
      armDir.normalize();
      // Rotating about cross(arm, up) by a positive angle lifts the tarsus.
      const liftAxis = new THREE.Vector3().crossVectors(armDir, upAxis).normalize();
      const kneeLiftWorld = new THREE.Vector3().crossVectors(lowerDir, upAxis).normalize();
      const kneeLiftAxis = kneeLiftWorld.applyQuaternion(qKneeWorld.clone().invert()).normalize();

      legs.push({
        pivot,
        base: qHip,
        knee: kneePivot,
        kneeBase: qKneeLocal,
        kneeLiftAxis,
        liftAxis,
        inwardSign: side,
        phase: p * 0.9 + (side === 1 ? Math.PI : 0),
      });
    }
  }

  // ---- segmented tail: hooks out behind and under -----------------------------
  // Clasper adds three segments and curls harder (with the tip lifting at the end);
  // skitter drops two segments and keeps it short and stiff.
  const TAIL_SEG_LEN = isClasper ? 0.031 : isSkitter ? 0.029 : 0.0339;
  const TAIL_SEGMENTS = isClasper ? 10 : isSkitter ? 5 : 7;
  const TAIL_REST_YAW = isClasper
    ? [0.16, 0.15, 0.14, 0.13, 0.12, 0.11, 0.1, 0.09, 0.08, 0.07]
    : isSkitter
      ? [0.16, 0.14, 0.12, 0.1, 0.08]
      : [0.18, 0.16, 0.14, 0.12, 0.1, 0.09, 0.07];
  const TAIL_REST_PITCH = isClasper
    ? [0.05, 0.04, 0.03, 0.02, 0.01, 0, -0.02, -0.05, -0.09, -0.13]
    : isSkitter
      ? [0.04, 0.03, 0.02, 0.01, 0]
      : [0.05, 0.04, 0.03, 0.02, 0.01, 0.0, -0.012];
  const TAIL_RADII = isClasper
    ? [0.0135, 0.013, 0.0124, 0.0117, 0.011, 0.0102, 0.0093, 0.0083, 0.0072, 0.0058]
    : isSkitter
      ? [0.0095, 0.009, 0.0082, 0.007, 0.0055]
      : [0.0115, 0.011, 0.0103, 0.0094, 0.0083, 0.007, 0.0056];
  const tailBase = new THREE.Group();
  tailBase.name = 'fhw_tail';
  tailBase.position.set(isClasper ? -0.088 : isSkitter ? -0.078 : -0.082, isClasper ? 0.05 : isSkitter ? 0.056 : 0.052, 0);
  coreGroup.add(tailBase);
  const tailGeo = createSculptedSegmentGeo(1, 1, 1, 10, 7, {
    frontTaper: 0.9,
    rearTaper: 0.82,
    dorsalRidge: 0.05,
    ventralPinch: 0.06,
    ribFreq: 2,
    ribDepth: 0.03,
  });
  const tailTipLen = isClasper ? 0.017 : isSkitter ? 0.012 : 0.014;
  const tailJointGeo = applyCavityAO(
    new THREE.ConeGeometry(isClasper ? 0.006 : isSkitter ? 0.004 : 0.005, tailTipLen, 5),
    (_x, y) => (y < 0 ? 0.42 : 0.88)
  );
  const tailJoints: THREE.Group[] = [];
  let tailParent: THREE.Group = tailBase;
  for (let i = 0; i < TAIL_SEGMENTS; i++) {
    const joint = new THREE.Group();
    joint.position.x = i === 0 ? 0 : -TAIL_SEG_LEN;
    // Pose the hook at build time too, so the rest pose is already coiled before
    // the first `animate` call; animate() replaces these with the swaying values.
    joint.rotation.y = TAIL_REST_YAW[i];
    joint.rotation.z = TAIL_REST_PITCH[i];
    tailParent.add(joint);
    const segMat = isSkitter && i % 2 === 1 ? bandMat ?? carapaceMat : carapaceMat;
    const seg = new THREE.Mesh(tailGeo, segMat);
    seg.position.x = -TAIL_SEG_LEN * 0.5;
    seg.scale.set(TAIL_SEG_LEN * 0.62, TAIL_RADII[i], TAIL_RADII[i]);
    seg.castShadow = true;
    joint.add(seg);
    tailJoints.push(joint);
    tailParent = joint;
  }
  const tailTip = new THREE.Mesh(tailJointGeo, isClasper ? gripMat ?? clawMat : clawMat);
  tailTip.name = 'fhw_tail_tip';
  tailTip.rotation.z = Math.PI * 0.5; // apex points -X, away from the body
  tailTip.position.x = -TAIL_SEG_LEN * 0.92;
  tailParent.add(tailTip);

  // ---- dark bands across skitter's pale hull --------------------------------
  if (isSkitter) {
    const bandGeo = applyCavityAO(new THREE.TorusGeometry(1, 0.085, 5, 22), () => 0.9);
    const bandSpecs = [
      { x: 0.07, y: 0.061, zr: 0.083, yr: 0.04 },
      { x: 0.012, y: 0.06, zr: 0.089, yr: 0.042 },
      { x: -0.045, y: 0.06, zr: 0.081, yr: 0.038 },
    ];
    for (const spec of bandSpecs) {
      const band = new THREE.Mesh(bandGeo, bandMat ?? plateMat);
      band.name = 'fhw_band';
      band.rotation.y = Math.PI * 0.5;
      band.position.set(spec.x, spec.y, 0);
      band.scale.set(spec.zr, spec.yr, 0.32);
      coreGroup.add(band);
    }
  }

  // ---- sticky under-setae: the grub's belly detail, reduced -------------------
  const SETA_LEN = isClasper ? 0.022 : isSkitter ? 0.027 : 0.024;
  const setaGeo = applyCavityAO(
    new THREE.ConeGeometry(isClasper ? 0.0052 : isSkitter ? 0.0034 : 0.0042, SETA_LEN, 4),
    (_x, y) => (y < 0 ? 1 : 0.62)
  );
  const setaPivots: Array<{ pivot: THREE.Group; side: number }> = [];
  const setaXs = isClasper
    ? [0.08, 0.002, -0.078]
    : isSkitter
      ? [0.088, 0.038, -0.012, -0.062]
      : [0.088, 0.028, -0.032, -0.09];
  const setaZ = isClasper ? 0.042 : isSkitter ? 0.026 : 0.033;
  const setaY = isClasper ? 0.026 : isSkitter ? 0.032 : 0.028;
  for (let i = 0; i < setaXs.length; i++) {
    for (const side of [-1, 1] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(setaXs[i], setaY, side * setaZ);
      coreGroup.add(pivot);
      const seta = new THREE.Mesh(setaGeo, setaMat);
      seta.rotation.x = Math.PI; // tip down
      seta.position.y = -SETA_LEN * 0.5;
      pivot.add(seta);
      setaPivots.push({ pivot, side });
    }
  }

  // Ground snap: measure the true lowest vertex (a Box3 over-estimates on the
  // freely rotated limb bones) and drop the rig so the eight claws sit on y = 0.
  snapLowestVertexToGround(rigGroup);

  let latchBlend = 0;
  let lastAnimTime = Number.NaN;
  const _qSwing = new THREE.Quaternion();
  const _qLift = new THREE.Quaternion();
  const _qKnee = new THREE.Quaternion();

  return {
    root,
    animate: ({ time, gaitPhase, speedRatio, isLatching, hitFlash = 0 }) => {
      const move = THREE.MathUtils.clamp(speedRatio, 0, 1);
      const flash = THREE.MathUtils.clamp(hitFlash, 0, 1);

      // Frame-rate independent smoothing of the latch pose: tau = 85 ms settles the
      // 0..1 blend in roughly 250 ms, so `isLatching` never snaps the model.
      const dt = Number.isFinite(lastAnimTime) ? THREE.MathUtils.clamp(time - lastAnimTime, 0, 0.1) : 1 / 60;
      lastAnimTime = time;
      const rate = 1 - Math.exp(-dt / 0.085);
      latchBlend += ((isLatching ? 1 : 0) - latchBlend) * rate;
      const latch = THREE.MathUtils.clamp(latchBlend, 0, 1);
      const stride = 1 - latch * 0.88;

      // Hull: rides low, bobs only upward on the gait beat (never presses through
      // the floor), then pulls down and inward onto the host while latching.
      bodyGroup.position.y = Math.max(0, Math.sin(gaitPhase * 2)) * 0.0045 * move * stride - 0.003 * latch;
      bodyGroup.position.x = -0.004 * latch;
      bodyGroup.rotation.z = Math.sin(gaitPhase) * 0.018 * move * stride - 0.008 * latch;
      bodyGroup.rotation.x = Math.sin(time * 1.7) * 0.009 * (1 - latch);
      bodyGroup.scale.set(1 - 0.03 * latch, 1 - 0.06 * latch, 1 - 0.02 * latch);

      // Limbs: insect ripple — alternating diagonal pairs sweep and lift — then
      // sweep forward/inward and rise to wrap a host's head when latching.
      for (let i = 0; i < legs.length; i++) {
        const leg = legs[i];
        const wave = Math.sin(gaitPhase + leg.phase);
        const swing = wave * 0.12 * move * stride;
        const lift = Math.max(0, -wave) * 0.08 * move * stride;
        _qSwing.setFromAxisAngle(upAxis, swing + latch * 0.5 * leg.inwardSign);
        _qLift.setFromAxisAngle(leg.liftAxis, lift + latch * 0.18);
        leg.pivot.quaternion.copy(leg.base).premultiply(_qLift).premultiply(_qSwing);
        // Knee hinge only ever folds the foot upward, so the claw cannot dip.
        _qKnee.setFromAxisAngle(leg.kneeLiftAxis, Math.max(0, wave) * 0.06 * move * stride + latch * 0.3);
        leg.knee.quaternion.copy(leg.kneeBase).multiply(_qKnee);
      }

      // Eight mouth clamps close over the host's face.
      for (let i = 0; i < fingers.length; i++) {
        const finger = fingers[i];
        const press = latch * 0.95 + Math.sin(time * 2.6 + i * 0.8) * 0.045 * (1 - latch);
        _qSwing.setFromAxisAngle(finger.closeAxis, press);
        finger.pivot.quaternion.copy(finger.base).premultiply(_qSwing);
      }

      // Belly setae splay and press flat against the host, and bristle slightly.
      for (let i = 0; i < setaPivots.length; i++) {
        const seta = setaPivots[i];
        seta.pivot.rotation.x = seta.side * 1.35 * latch + Math.sin(time * 6 + i * 1.1) * 0.04 * (1 - latch);
      }

      // Tail: lazy sway while scuttling, coiled tight and lifted when clamped on.
      for (let i = 0; i < tailJoints.length; i++) {
        const joint = tailJoints[i];
        const sway = Math.sin(time * (1.5 + move * 2.5) - i * 0.6);
        joint.rotation.y =
          TAIL_REST_YAW[i] * (1 + 1.35 * latch) + sway * (0.06 + 0.05 * move) * (1 - latch * 0.75);
        joint.rotation.z =
          TAIL_REST_PITCH[i] * (1 - 0.85 * latch) -
          0.03 * latch +
          Math.sin(time * 1.2 - i * 0.45) * 0.012 * (1 - latch);
      }

      applyFlash(flashTargets, flash);
    },
    dispose: () => {
      disposeObject3D(root);
    },
  };
}

/**
 * The cocoon: a ribbed silk ovoid (~0.75 m tall) hanging from spun threads, with a
 * faint inner glow breathing through the shell. Immobile — `isLatching` is ignored.
 *
 * Variants swap the ovoid for a different resting mass:
 *  - `brood_sac`: a low, wide amber cluster of six fused egg ovoids studded with
 *    smaller eggs, resting on the ground and pulsing lump-by-lump out of phase.
 *  - `iron_sac`: a heavy blue-black metal ovoid banded and hex-plated, with thin
 *    red glow seams between the plates and only two dark tether threads.
 */
export function buildCocoon3D(
  textures?: SharedTextures,
  variant: CocoonVariant = 'base'
): LifeFormRig {
  if (variant === 'brood_sac') return buildBroodSac3D(textures);
  if (variant === 'iron_sac') return buildIronSac3D(textures);

  const root = new THREE.Group();

  const COCOON_HEIGHT = 0.75;
  const MAX_RADIUS = 0.225;
  const ANCHOR_Y = 1.02;
  const radiusAt = (t: number) => {
    const u = Math.max(0, Math.min(1, t));
    const shape = Math.sin(Math.pow(u, 0.86) * Math.PI);
    const band = 1 + 0.034 * Math.sin(u * Math.PI * 9.5);
    return Math.max(0.004, MAX_RADIUS * shape * band);
  };

  const silkMat = new THREE.MeshStandardMaterial({
    color: '#c8d39b',
    emissive: '#6f7f42',
    emissiveIntensity: 0.18,
    map: textures?.bone ?? null,
    normalMap: textures?.boneNormal ?? null,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: textures?.boneRough ?? null,
    roughness: 0.56,
    metalness: 0.02,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: '#a9b47a',
    emissive: '#5c6a35',
    emissiveIntensity: 0.14,
    roughness: 0.62,
    metalness: 0.02,
    transparent: true,
    opacity: 0.96,
    vertexColors: true,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#eaf2be',
    emissive: '#cfe08a',
    emissiveIntensity: 0.7,
    roughness: 0.3,
    metalness: 0.0,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    vertexColors: true,
  });

  // Sway pivot sits at the implied anchor; everything hangs below it.
  const hangPivot = new THREE.Group();
  hangPivot.position.set(0, ANCHOR_Y, 0);
  root.add(hangPivot);

  // Body group origin is the cocoon's bottom tip, which rests at y = 0.
  const cocoonGroup = new THREE.Group();
  cocoonGroup.position.y = -ANCHOR_Y;
  hangPivot.add(cocoonGroup);

  const profile: THREE.Vector2[] = [];
  const PROFILE_RINGS = 26;
  for (let i = 0; i <= PROFILE_RINGS; i++) {
    const t = i / PROFILE_RINGS;
    profile.push(new THREE.Vector2(radiusAt(t), t * COCOON_HEIGHT));
  }
  const shellGeo = applyCavityAO(new THREE.LatheGeometry(profile, 24), (_x, y) =>
    0.6 + 0.4 * Math.min(1, Math.max(0, y / (COCOON_HEIGHT * 0.42)))
  );
  const shell = new THREE.Mesh(shellGeo, silkMat);
  shell.castShadow = true;
  shell.receiveShadow = true;
  cocoonGroup.add(shell);

  // Inner pupa glow, seen through the translucent shell.
  const innerGlow = new THREE.Mesh(
    applyCavityAO(new THREE.SphereGeometry(1, 12, 10), (_x, y) => 0.7 + 0.3 * Math.max(-0.5, y)),
    glowMat
  );
  innerGlow.scale.set(0.125, 0.185, 0.125);
  innerGlow.position.y = COCOON_HEIGHT * 0.42;
  innerGlow.renderOrder = 3;
  cocoonGroup.add(innerGlow);

  // Spun banding around the ribs.
  for (const t of [0.16, 0.34, 0.52, 0.7]) {
    const bandGeo = applyCavityAO(new THREE.TorusGeometry(radiusAt(t) * 1.015, 0.01, 5, 20), () => 0.9);
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.y = t * COCOON_HEIGHT;
    cocoonGroup.add(band);
  }

  // Silk threads up to the implied anchor, bundled in a knot.
  const threadGeo = applyCavityAO(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 4), () => 0.97);
  const threadTop = new THREE.Vector3(0, ANCHOR_Y, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const base = new THREE.Vector3(Math.cos(a) * radiusAt(0.9) * 1.02, COCOON_HEIGHT * 0.9, Math.sin(a) * radiusAt(0.9) * 1.02);
    const thread = new THREE.Mesh(threadGeo, bandMat);
    orientStrut(thread, base, threadTop);
    cocoonGroup.add(thread);
  }
  const knot = new THREE.Mesh(applyCavityAO(new THREE.DodecahedronGeometry(0.022, 0), () => 0.95), bandMat);
  knot.position.copy(threadTop);
  cocoonGroup.add(knot);

  // The silk shell keeps its original additive red flash; the spun bands and the
  // inner glow also take the flash tint and are restored to their rest emissive.
  const flashingParts = [flashTarget(bandMat, 0.3), flashTarget(glowMat, 0.4)];

  return {
    root,
    animate: ({ time, hitFlash = 0 }) => {
      const flash = Math.max(0, Math.min(1, hitFlash));
      const breath = Math.sin(time * 1.35);
      const swell = 0.012 + 0.008 * breath;

      // Slow breathing pulse swells the whole shell from the ground-anchored tip up.
      cocoonGroup.scale.set(1 + swell, 1 + swell * 0.7, 1 + swell);

      // Hanging sway around the anchor.
      hangPivot.rotation.z = Math.sin(time * 0.55) * 0.02 + Math.sin(time * 1.35) * 0.003;
      hangPivot.rotation.x = Math.cos(time * 0.43) * 0.016;

      // Inner glow throbs a beat behind the shell.
      const glow = 0.52 + 0.34 * Math.sin(time * 1.9 + 0.6);
      glowMat.emissiveIntensity = glow;
      glowMat.opacity = 0.42 + 0.2 * Math.sin(time * 1.9 + 0.6);
      innerGlow.scale.set(0.125 + swell * 0.5, 0.185 + swell * 0.7, 0.125 + swell * 0.5);

      silkMat.emissiveIntensity = 0.18 + 0.06 * breath + flash * 0.5;
      silkMat.emissive.setRGB(0.43 + flash * 0.5, 0.5, 0.26);
      applyFlash(flashingParts, flash);
      // applyFlash owns the colour; the glow keeps its own throb on top.
      glowMat.emissiveIntensity = glow + flash * 0.4;
    },
    dispose: () => {
      disposeObject3D(root);
    },
  };
}

/**
 * Brood Sac — six amber egg ovoids fused into a low cluster (0.8 m long / wide,
 * ~0.68 m tall) that rests directly on the ground. A wide base ovoid glues the
 * five smaller lumps together, and each lump carries two or three smaller egg
 * studs. The whole cluster is a single warm amber body; every lump swells on its
 * own slow cycle, so the mass kneads rather than breathing as one.
 */
function buildBroodSac3D(textures?: SharedTextures): LifeFormRig {
  const root = new THREE.Group();
  root.name = 'cocoon_brood_sac';
  // The engine repositions `root` every frame, so ground alignment lives on this
  // inner group instead of on root itself.
  const alignGroup = new THREE.Group();
  alignGroup.name = 'brood_align';
  root.add(alignGroup);
  const cluster = new THREE.Group();
  cluster.name = 'brood_cluster';
  alignGroup.add(cluster);

  const sacMat = new THREE.MeshStandardMaterial({
    color: '#d9984f',
    emissive: '#96501a',
    emissiveIntensity: 0.34,
    map: textures?.bone ?? null,
    normalMap: textures?.boneNormal ?? null,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: textures?.boneRough ?? null,
    roughness: 0.5,
    metalness: 0.02,
    transparent: true,
    opacity: 0.96,
    vertexColors: true,
  });
  const baseSacMat = new THREE.MeshStandardMaterial({
    color: '#bd7a3c',
    emissive: '#7f3e13',
    emissiveIntensity: 0.3,
    map: textures?.bone ?? null,
    normalMap: textures?.boneNormal ?? null,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: textures?.boneRough ?? null,
    roughness: 0.56,
    metalness: 0.02,
    transparent: true,
    opacity: 0.98,
    vertexColors: true,
  });
  const studMat = new THREE.MeshStandardMaterial({
    color: '#f8d79a',
    emissive: '#dd923c',
    emissiveIntensity: 0.58,
    map: textures?.bone ?? null,
    normalMap: textures?.boneNormal ?? null,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: textures?.boneRough ?? null,
    roughness: 0.34,
    metalness: 0.02,
    vertexColors: true,
  });
  const flashTargets = [flashTarget(sacMat, 0.5), flashTarget(baseSacMat, 0.5), flashTarget(studMat, 0.6)];

  interface Lump {
    group: THREE.Group;
    amp: number;
    speed: number;
    phase: number;
  }
  const lumps: Lump[] = [];

  interface LumpSpec {
    x: number;
    z: number;
    baseY: number;
    radius: number;
    height: number;
    rotX: number;
    rotZ: number;
    base: boolean;
    /** [height fraction, angle around the ovoid, scale] for each egg stud. */
    studs: Array<[number, number, number]>;
    amp: number;
    speed: number;
    phase: number;
  }
  // 1 wide base + 1 tall centre + 4 flanking eggs. All six overlap enough to read
  // as one fused mass; flanks lean outward and front/rear lean fore/aft.
  const lumpSpecs: LumpSpec[] = [
    {
      x: 0,
      z: 0,
      baseY: 0,
      radius: 0.262,
      height: 0.35,
      rotX: 0,
      rotZ: 0,
      base: true,
      studs: [
        [0.52, 0.8, 1.0],
        [0.6, 2.6, 0.92],
        [0.48, 4.6, 1.06],
      ],
      amp: 0.022,
      speed: 0.85,
      phase: 0.4,
    },
    {
      x: -0.02,
      z: 0.02,
      baseY: 0.05,
      radius: 0.188,
      height: 0.62,
      rotX: -0.05,
      rotZ: 0.06,
      base: false,
      studs: [
        [0.42, 0.45, 0.95],
        [0.62, 2.3, 0.85],
        [0.3, 4.2, 0.8],
      ],
      amp: 0.028,
      speed: 1.05,
      phase: 1.9,
    },
    {
      x: 0,
      z: 0.21,
      baseY: 0,
      radius: 0.16,
      height: 0.48,
      rotX: 0.16,
      rotZ: 0,
      base: false,
      studs: [
        [0.45, 0.35, 0.9],
        [0.56, 3.2, 0.82],
      ],
      amp: 0.032,
      speed: 1.35,
      phase: 3.1,
    },
    {
      x: 0,
      z: -0.21,
      baseY: 0,
      radius: 0.16,
      height: 0.48,
      rotX: -0.16,
      rotZ: 0,
      base: false,
      studs: [
        [0.5, 2.0, 0.86],
        [0.42, 5.0, 0.94],
      ],
      amp: 0.03,
      speed: 1.22,
      phase: 4.4,
    },
    {
      x: 0.205,
      z: 0.03,
      baseY: 0,
      radius: 0.155,
      height: 0.44,
      rotX: 0.03,
      rotZ: -0.16,
      base: false,
      studs: [
        [0.46, 0.9, 0.92],
        [0.58, 3.9, 0.8],
      ],
      amp: 0.034,
      speed: 1.5,
      phase: 0.9,
    },
    {
      x: -0.225,
      z: -0.02,
      baseY: 0,
      radius: 0.155,
      height: 0.46,
      rotX: -0.03,
      rotZ: 0.14,
      base: false,
      studs: [
        [0.5, 2.8, 0.88],
        [0.4, 5.5, 0.9],
      ],
      amp: 0.03,
      speed: 1.14,
      phase: 2.7,
    },
  ];
  const OVOID_POWER = 0.86;
  const OVOID_ROUNDNESS = 0.62;
  const ovoidRadius = (radius: number, height: number, u: number) =>
    radius * Math.pow(Math.sin(Math.pow(u, OVOID_POWER) * Math.PI), OVOID_ROUNDNESS);
  const studGeo = applyCavityAO(new THREE.SphereGeometry(1, 8, 6), (_x, y) => (y < 0 ? 0.72 : 1));

  for (const spec of lumpSpecs) {
    const group = new THREE.Group();
    group.position.set(spec.x, spec.baseY, spec.z);
    group.rotation.x = spec.rotX;
    group.rotation.z = spec.rotZ;
    cluster.add(group);

    const ovoid = new THREE.Mesh(
      createEggLatheGeo(spec.radius, spec.height, 16, 20, OVOID_POWER, 0, 0, OVOID_ROUNDNESS),
      spec.base ? baseSacMat : sacMat
    );
    ovoid.castShadow = true;
    ovoid.receiveShadow = true;
    group.add(ovoid);

    for (const [u, theta, s] of spec.studs) {
      // The egg studs are children of the lump, so they knead and tilt with it.
      const stud = new THREE.Mesh(studGeo, studMat);
      const r = ovoidRadius(spec.radius, spec.height, u) * 1.025;
      stud.position.set(Math.cos(theta) * r, u * spec.height, Math.sin(theta) * r);
      stud.scale.set(0.04 * s, 0.056 * s, 0.04 * s);
      stud.name = 'brood_egg_stud';
      stud.castShadow = true;
      group.add(stud);
    }

    lumps.push({ group, amp: spec.amp, speed: spec.speed, phase: spec.phase });
  }

  // Align the inner group (not root) so the cluster's lowest egg touches y = 0.
  snapLowestVertexToGround(alignGroup);

  return {
    root,
    animate: ({ time, hitFlash = 0 }) => {
      const flash = THREE.MathUtils.clamp(hitFlash, 0, 1);
      const breath = Math.sin(time * 1.15);

      // A very slow whole-cluster turn around the vertical axis: no y change, so the
      // resting eggs stay planted on the ground plane.
      cluster.rotation.y = Math.sin(time * 0.24) * 0.03;

      // Each lump kneads on its own slow cycle; pivot at its base keeps the bottom
      // planted while the crown swells.
      for (const lump of lumps) {
        const pulse = lump.amp * Math.sin(time * lump.speed + lump.phase);
        lump.group.scale.set(1 + pulse, 1 + pulse * 1.35, 1 + pulse);
      }

      applyFlash(flashTargets, flash);
      // Warm inner light keeps breathing after the flash tint has been laid down.
      sacMat.emissiveIntensity = 0.34 + 0.08 * breath + flash * 0.5;
      baseSacMat.emissiveIntensity = 0.3 + 0.06 * Math.sin(time * 1.15 + 0.7) + flash * 0.5;
      studMat.emissiveIntensity = 0.58 + 0.22 * Math.sin(time * 1.8 + 1.1) + flash * 0.6;
    },
    dispose: () => disposeObject3D(root),
  };
}

/**
 * Iron Chrysalis — a heavy, ridged blue-black metal ovoid (0.8 m tall, ~0.57 m
 * across) hanging from just two dark tether threads. Four thick bands girdle the
 * shell; four staggered rows of hex plates tile its surface; thin red seams glow in
 * the crevices between plates and bands. The metal is mostly opaque, so the body
 * reads as a hard cocoon instead of spun silk.
 */
function buildIronSac3D(textures?: SharedTextures): LifeFormRig {
  const root = new THREE.Group();
  root.name = 'cocoon_iron_sac';
  const HEIGHT = 0.8;
  const MAX_RADIUS = 0.265;
  const ANCHOR_Y = 1.02;
  const radiusAt = (t: number) => {
    const u = Math.max(0, Math.min(1, t));
    const shape = Math.sin(Math.pow(u, 0.86) * Math.PI);
    const band = 1 + 0.05 * Math.sin(u * Math.PI * 7.5);
    return Math.max(0.004, MAX_RADIUS * shape * band);
  };

  const shellMat = new THREE.MeshStandardMaterial({
    color: '#2b3a48',
    emissive: '#050a10',
    emissiveIntensity: 0.4,
    normalMap: textures?.chitinNormal ?? null,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: textures?.chitinRough ?? null,
    roughness: 0.38,
    metalness: 0.72,
    vertexColors: true,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: '#1a2733',
    emissive: '#03070b',
    emissiveIntensity: 0.35,
    normalMap: textures?.chitinNormal ?? null,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.3,
    metalness: 0.82,
    vertexColors: true,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: '#0e1720',
    emissive: '#02060a',
    emissiveIntensity: 0.3,
    roughness: 0.34,
    metalness: 0.88,
    vertexColors: true,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: '#ff6a4a',
    emissive: '#ff2a14',
    emissiveIntensity: 1.7,
    roughness: 0.35,
    metalness: 0.1,
    vertexColors: true,
  });
  const wireMat = new THREE.MeshStandardMaterial({
    color: '#3a4652',
    emissive: '#060a0e',
    emissiveIntensity: 0.25,
    roughness: 0.5,
    metalness: 0.35,
    vertexColors: true,
  });
  const flashTargets = [
    flashTarget(shellMat, 0.35),
    flashTarget(plateMat, 0.35),
    flashTarget(bandMat, 0.35),
    flashTarget(seamMat, 0.8),
    flashTarget(wireMat, 0.25),
  ];

  // Sway pivot at the implied anchor; the body bottom sits at y = 0.
  const hangPivot = new THREE.Group();
  hangPivot.position.set(0, ANCHOR_Y, 0);
  root.add(hangPivot);
  const cocoonGroup = new THREE.Group();
  cocoonGroup.position.y = -ANCHOR_Y;
  hangPivot.add(cocoonGroup);

  // Banded metal shell: the lathe profile itself carries shallow girdle ridges.
  const shell = new THREE.Mesh(
    createEggLatheGeo(MAX_RADIUS, HEIGHT, 32, 28, 0.86, 0.05, 7.5),
    shellMat
  );
  shell.castShadow = true;
  shell.receiveShadow = true;
  cocoonGroup.add(shell);

  // Crown nub closes the top pole and gives the two tethers something to grip.
  const crown = new THREE.Mesh(
    applyCavityAO(new THREE.SphereGeometry(0.036, 10, 8), (_x, y) => (y > 0 ? 0.95 : 0.7)),
    bandMat
  );
  crown.position.set(0, HEIGHT * 0.985, 0);
  crown.scale.set(1, 0.62, 1);
  cocoonGroup.add(crown);

  // Four heavy girdle bands; their tube radius is what makes the shell read ridged.
  for (const t of [0.14, 0.34, 0.54, 0.72]) {
    const band = new THREE.Mesh(
      applyCavityAO(new THREE.TorusGeometry(radiusAt(t) * 1.02, 0.023, 6, 26), () => 0.86),
      bandMat
    );
    band.rotation.x = Math.PI * 0.5;
    band.position.y = t * HEIGHT;
    band.castShadow = true;
    cocoonGroup.add(band);
  }

  // Thin red seams sit inside the crevices, just under the plates, and glow out
  // through the gaps between hex tiles.
  for (const t of [0.24, 0.44, 0.635, 0.82]) {
    const seam = new THREE.Mesh(
      applyCavityAO(new THREE.TorusGeometry(radiusAt(t) * 1.005, 0.0065, 5, 26), () => 1),
      seamMat
    );
    seam.rotation.x = Math.PI * 0.5;
    seam.position.y = t * HEIGHT;
    seam.renderOrder = 2;
    cocoonGroup.add(seam);
  }

  // Hex plates: four staggered rings tiling the shell. Each hex is a short
  // six-sided cylinder laid tangent to the ovoid (axis pointing radially out).
  const hexGeo = applyCavityAO(new THREE.CylinderGeometry(1, 1, 1, 6), (_x, y) => (y > 0 ? 0.96 : 0.68));
  const plateRows = [
    { t: 0.255, radius: 0.058, count: 9 },
    { t: 0.45, radius: 0.07, count: 10 },
    { t: 0.645, radius: 0.062, count: 9 },
    { t: 0.79, radius: 0.045, count: 7 },
  ];
  const up = new THREE.Vector3(0, 1, 0);
  const radial = new THREE.Vector3();
  for (let row = 0; row < plateRows.length; row++) {
    const spec = plateRows[row];
    const ringRadius = radiusAt(spec.t);
    const thetaOffset = (row % 2) * (Math.PI / spec.count);
    for (let k = 0; k < spec.count; k++) {
      const theta = (k / spec.count) * Math.PI * 2 + thetaOffset;
      radial.set(Math.sin(theta), 0, Math.cos(theta));
      const plate = new THREE.Mesh(hexGeo, plateMat);
      plate.name = 'iron_hex_plate';
      plate.position.set(radial.x * (ringRadius + 0.004), spec.t * HEIGHT, radial.z * (ringRadius + 0.004));
      plate.quaternion.setFromUnitVectors(up, radial);
      plate.scale.set(spec.radius, 0.026, spec.radius);
      plate.castShadow = true;
      cocoonGroup.add(plate);
    }
  }

  // Almost no silk: two dark tether threads and a small knot.
  const threadGeo = applyCavityAO(new THREE.CylinderGeometry(0.006, 0.006, 1, 4), () => 0.9);
  const threadTop = new THREE.Vector3(0, ANCHOR_Y, 0);
  for (const a of [0.75, 3.9]) {
    const base = new THREE.Vector3(
      Math.cos(a) * radiusAt(0.9) * 1.02,
      HEIGHT * 0.9,
      Math.sin(a) * radiusAt(0.9) * 1.02
    );
    const thread = new THREE.Mesh(threadGeo, wireMat);
    orientStrut(thread, base, threadTop);
    cocoonGroup.add(thread);
  }
  const knot = new THREE.Mesh(
    applyCavityAO(new THREE.DodecahedronGeometry(0.026, 0), () => 0.9),
    bandMat
  );
  knot.position.copy(threadTop);
  cocoonGroup.add(knot);

  // The shell's base pole is authored at y = 0, so no inner alignment is needed;
  // this also keeps the body bottom planted while `root` is repositioned.
  return {
    root,
    animate: ({ time, hitFlash = 0 }) => {
      const flash = THREE.MathUtils.clamp(hitFlash, 0, 1);
      const breath = Math.sin(time * 1.05);
      const swell = 0.006 + 0.004 * breath;

      // A restrained swell: heavy metal barely breathes compared to silk.
      cocoonGroup.scale.set(1 + swell, 1 + swell * 0.55, 1 + swell);

      // Slow, damped hanging sway around the anchor.
      hangPivot.rotation.z = Math.sin(time * 0.5) * 0.014 + Math.sin(time * 1.05) * 0.002;
      hangPivot.rotation.x = Math.cos(time * 0.42) * 0.011;

      applyFlash(flashTargets, flash);
      // Red seams beat slowly; the metal keeps a faint cold sheen under the flash.
      seamMat.emissiveIntensity = 1.7 + 0.55 * Math.sin(time * 2.1) + flash * 0.8;
      shellMat.emissiveIntensity = 0.4 + 0.06 * breath + flash * 0.35;
      plateMat.emissiveIntensity = 0.35 + 0.05 * breath + flash * 0.35;
      bandMat.emissiveIntensity = 0.3 + 0.04 * breath + flash * 0.35;
    },
    dispose: () => disposeObject3D(root),
  };
}

/**
 * The nymph: ~1.1 m long, six-legged and low to the ground. Harder than the grub,
 * with a wedge of chitin, a small mandibled head, two glowing eyes, a short
 * tapering abdomen and the first dorsal spines.
 *
 * Variants are part swaps on the same thorax/legs/head:
 *  - `pyre_nymph`: three glowing orange heat sacs replace the middle dorsal spines,
 *    six flank vent slits glow on the thorax, embers drift near the vents, and the
 *    chitin shifts to a darker red-brown with ember-orange eyes.
 *  - `stalker_nymph`: every tibia ends in a forward-curving talon hook, four folded
 *    wing-bud membranes sit where the middle spines were, the thorax/abdomen slim
 *    down and the palette turns dark teal/black.
 *  - `brood_nymph`: the abdomen swells into a rear egg-bulge with three glowing egg
 *    bumps, two thick rear plates over it, a thicker shoulder shield and legs, pale
 *    green chitin and a faint bioluminescent underglow.
 */
export function buildNymph3D(
  textures?: SharedTextures,
  variant: NymphVariant = 'base'
): LifeFormRig {
  const isPyre = variant === 'pyre_nymph';
  const isStalker = variant === 'stalker_nymph';
  const isBrood = variant === 'brood_nymph';

  const root = new THREE.Group();
  // The engine repositions `root` every frame, so ground alignment lives on this
  // inner group instead of on root itself.
  const groundGroup = new THREE.Group();
  root.add(groundGroup);
  const bodyGroup = new THREE.Group();
  groundGroup.add(bodyGroup);
  // The torso rides on its own group so latching can press it down while the
  // feet stay planted.
  const torsoGroup = new THREE.Group();
  bodyGroup.add(torsoGroup);

  const chitinColor = isPyre ? '#3c2016' : isStalker ? '#0f292d' : isBrood ? '#7d9e72' : '#2a3439';
  const legColor = isPyre ? '#4b291b' : isStalker ? '#17383d' : isBrood ? '#688a60' : '#39454b';
  const spineColor = isPyre ? '#c9ad80' : isStalker ? '#9fb6ad' : isBrood ? '#dbe8c4' : '#cabfa4';
  const setaColor = isPyre ? '#e6cfae' : isStalker ? '#cfe6dd' : isBrood ? '#e6f0d0' : '#e8dcc0';
  const setaEmissive = isPyre ? '#c9a67a' : isStalker ? '#a9cfc6' : isBrood ? '#cfe6b0' : '#cbb88f';
  const eyeColor = isPyre ? '#ffd58a' : isStalker ? '#c8ffff' : isBrood ? '#e0ffb8' : '#d9f78a';
  const eyeEmissive = isPyre ? '#ff8a2a' : isStalker ? '#4fe6e0' : isBrood ? '#8dff5a' : '#b6e84f';
  const eyeIntensity = isPyre ? 1.9 : isStalker ? 1.7 : 1.6;

  const chitinMat = new THREE.MeshStandardMaterial({
    color: chitinColor,
    emissive: '#000000',
    map: textures?.chitin ?? null,
    normalMap: textures?.chitinNormal ?? null,
    normalScale: new THREE.Vector2(isBrood ? 1.25 : 1.1, isBrood ? 1.25 : 1.1),
    roughnessMap: textures?.chitinRough ?? null,
    roughness: isBrood ? 0.56 : 0.62,
    metalness: isBrood ? 0.18 : 0.14,
    vertexColors: true,
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: legColor,
    map: textures?.chitin ?? null,
    normalMap: textures?.chitinNormal ?? null,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: textures?.chitinRough ?? null,
    roughness: isBrood ? 0.54 : 0.58,
    metalness: isBrood ? 0.16 : 0.12,
    vertexColors: true,
  });
  const spineMat = new THREE.MeshStandardMaterial({
    color: spineColor,
    map: textures?.bone ?? null,
    normalMap: textures?.boneNormal ?? null,
    roughnessMap: textures?.boneRough ?? null,
    roughness: 0.78,
    metalness: 0.04,
    vertexColors: true,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: eyeColor,
    emissive: eyeEmissive,
    emissiveIntensity: eyeIntensity,
    roughness: 0.2,
    metalness: 0.0,
    vertexColors: true,
  });
  const setaMat = new THREE.MeshStandardMaterial({
    color: setaColor,
    emissive: setaEmissive,
    emissiveIntensity: 0.1,
    roughness: 0.36,
    metalness: 0.02,
    transparent: true,
    opacity: 0.86,
    vertexColors: true,
  });

  // ---- variant materials ------------------------------------------------------
  // Pyre: glowing heat sacs, flank vents and drifting embers.
  const sacMat = isPyre
    ? new THREE.MeshStandardMaterial({
        color: '#ff9a3c',
        emissive: '#ff6a1a',
        emissiveIntensity: 1.45,
        map: textures?.flesh ?? null,
        normalMap: textures?.fleshNormal ?? null,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughnessMap: textures?.fleshRough ?? null,
        roughness: 0.36,
        metalness: 0.02,
        vertexColors: true,
      })
    : null;
  const ventMat = isPyre
    ? new THREE.MeshStandardMaterial({
        color: '#ffb066',
        emissive: '#ff5a1e',
        emissiveIntensity: 1.8,
        roughness: 0.34,
        metalness: 0.02,
        vertexColors: true,
      })
    : null;
  const emberMat = isPyre
    ? new THREE.MeshStandardMaterial({
        color: '#ffe0a0',
        emissive: '#ff9a2e',
        emissiveIntensity: 2.2,
        roughness: 0.3,
        metalness: 0.0,
        vertexColors: true,
      })
    : null;
  // Stalker: near-black talon hooks and translucent folded wing buds.
  const hookMat = isStalker
    ? new THREE.MeshStandardMaterial({
        color: '#0b1a1d',
        emissive: '#041214',
        emissiveIntensity: 0.3,
        map: textures?.bone ?? null,
        normalMap: textures?.boneNormal ?? null,
        roughness: 0.32,
        metalness: 0.28,
        vertexColors: true,
      })
    : null;
  const wingMat = isStalker
    ? new THREE.MeshStandardMaterial({
        color: '#1c5a61',
        emissive: '#0d3438',
        emissiveIntensity: 0.45,
        map: textures?.chitin ?? null,
        normalMap: textures?.chitinNormal ?? null,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughnessMap: textures?.chitinRough ?? null,
        roughness: 0.4,
        metalness: 0.12,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        vertexColors: true,
      })
    : null;
  // Brood: swollen egg-bulge, glowing egg bumps, additive underglow and a darker
  // plate material for the extra rear armour.
  const bulgeMat = isBrood
    ? new THREE.MeshStandardMaterial({
        color: '#9fbd8b',
        emissive: '#4fae4a',
        emissiveIntensity: 0.38,
        map: textures?.flesh ?? null,
        normalMap: textures?.fleshNormal ?? null,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: textures?.fleshRough ?? null,
        roughness: 0.44,
        metalness: 0.04,
        vertexColors: true,
      })
    : null;
  const eggMat = isBrood
    ? new THREE.MeshStandardMaterial({
        color: '#e4f7c4',
        emissive: '#7dff6a',
        emissiveIntensity: 0.95,
        map: textures?.flesh ?? null,
        normalMap: textures?.fleshNormal ?? null,
        roughnessMap: textures?.fleshRough ?? null,
        roughness: 0.32,
        metalness: 0.02,
        vertexColors: true,
      })
    : null;
  const underglowMat = isBrood
    ? new THREE.MeshStandardMaterial({
        color: '#8affa8',
        emissive: '#4dff7a',
        emissiveIntensity: 1.15,
        roughness: 1.0,
        metalness: 0.0,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexColors: true,
      })
    : null;
  const broodPlateMat = isBrood
    ? new THREE.MeshStandardMaterial({
        color: '#5f7d58',
        emissive: '#000000',
        map: textures?.chitin ?? null,
        normalMap: textures?.chitinNormal ?? null,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughnessMap: textures?.chitinRough ?? null,
        roughness: 0.54,
        metalness: 0.2,
        vertexColors: true,
      })
    : null;

  // Every body material (eyes included) takes the flash tint and is restored to its
  // rest emissive; variant ornaments join the list below.
  const flashTargets: FlashTarget[] = [chitinMat, legMat, spineMat, setaMat, eyeMat].map((mat) =>
    flashTarget(mat, 0)
  );
  if (sacMat) flashTargets.push(flashTarget(sacMat, 0.5));
  if (ventMat) flashTargets.push(flashTarget(ventMat, 0.5));
  if (emberMat) flashTargets.push(flashTarget(emberMat, 0.6));
  if (hookMat) flashTargets.push(flashTarget(hookMat, 0.3));
  if (wingMat) flashTargets.push(flashTarget(wingMat, 0.3));
  if (bulgeMat) flashTargets.push(flashTarget(bulgeMat, 0.35));
  if (eggMat) flashTargets.push(flashTarget(eggMat, 0.5));
  if (underglowMat) flashTargets.push(flashTarget(underglowMat, 0.5));
  if (broodPlateMat) flashTargets.push(flashTarget(broodPlateMat, 0.35));

  // Low wedge thorax, tallest at the shoulders, narrowing toward the head.
  const thorax = new THREE.Mesh(
    createSculptedSegmentGeo(
      isStalker ? 0.37 : 0.36,
      isStalker ? 0.185 : isBrood ? 0.196 : 0.19,
      isStalker ? 0.18 : isBrood ? 0.215 : 0.21,
      16,
      11,
      {
        frontTaper: 0.72,
        rearTaper: 0.9,
        dorsalRidge: 0.3,
        ventralPinch: 0.22,
        ribFreq: 4,
        ribDepth: 0.05,
      }
    ),
    chitinMat
  );
  thorax.position.set(0.1, 0.267, 0);
  thorax.castShadow = true;
  thorax.receiveShadow = true;
  torsoGroup.add(thorax);

  // Dorsal shield plate over the shoulders. Brood's is thicker and uses the darker
  // plate material; stalker's is slimmer to match the sleeker shell.
  const shield = new THREE.Mesh(
    isBrood
      ? createCarapaceScaleGeo(0.54, 0.32, 0.08, 0.075)
      : isStalker
        ? createCarapaceScaleGeo(0.46, 0.24, 0.05, 0.065)
        : isPyre
          ? createCarapaceScaleGeo(0.5, 0.28, 0.062, 0.07)
          : createCarapaceScaleGeo(0.52, 0.3, 0.055, 0.07),
    isBrood ? broodPlateMat ?? chitinMat : chitinMat
  );
  shield.position.set(0.08, isBrood ? 0.405 : isStalker ? 0.392 : 0.4, 0);
  shield.castShadow = true;
  torsoGroup.add(shield);

  // Short, tapering abdomen — one shared unit segment geometry scaled down.
  const abdGeo = createSculptedSegmentGeo(1, 1, 1, 14, 10, {
    frontTaper: 0.9,
    rearTaper: 0.72,
    dorsalRidge: 0.2,
    ribFreq: 3,
    ribDepth: 0.05,
  });
  const abdSpec = isBrood
    ? [
        { x: -0.3, y: 0.245, rx: 0.115, ry: 0.13, rz: 0.155 },
        { x: -0.42, y: 0.234, rx: 0.12, ry: 0.125, rz: 0.155 },
        { x: -0.54, y: 0.224, rx: 0.105, ry: 0.11, rz: 0.135 },
      ]
    : isStalker
      ? [
          { x: -0.3, y: 0.245, rx: 0.098, ry: 0.107, rz: 0.114 },
          { x: -0.4, y: 0.23, rx: 0.083, ry: 0.082, rz: 0.09 },
          { x: -0.485, y: 0.215, rx: 0.066, ry: 0.058, rz: 0.066 },
        ]
      : [
          { x: -0.3, y: 0.245, rx: 0.1, ry: 0.115, rz: 0.135 },
          { x: -0.4, y: 0.23, rx: 0.085, ry: 0.088, rz: 0.105 },
          { x: -0.485, y: 0.215, rx: 0.068, ry: 0.062, rz: 0.075 },
        ];
  for (let i = 0; i < abdSpec.length; i++) {
    const spec = abdSpec[i];
    const seg = new THREE.Mesh(abdGeo, chitinMat);
    seg.position.set(spec.x, spec.y, 0);
    seg.scale.set(spec.rx, spec.ry, spec.rz);
    seg.castShadow = true;
    torsoGroup.add(seg);
  }

  // Small forward head with mandibles and two glowing eyes.
  const head = new THREE.Mesh(
    createSculptedSegmentGeo(0.125, 0.1, 0.115, 12, 9, {
      frontTaper: 0.6,
      rearTaper: 0.92,
      dorsalRidge: 0.24,
      ribFreq: 3,
      ribDepth: 0.04,
    }),
    chitinMat
  );
  head.position.set(0.425, 0.265, 0);
  head.castShadow = true;
  torsoGroup.add(head);

  const eyeGeo = applyCavityAO(new THREE.SphereGeometry(1, 8, 6), () => 1);
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.scale.setScalar(0.018);
    eye.position.set(0.505, 0.29, side * 0.076);
    torsoGroup.add(eye);
  }

  const mandibles: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const mandible = new THREE.Mesh(createCurvedClawGeo(0.078, 0.016, 0.55), spineMat);
    mandible.rotation.z = -Math.PI * 0.5 - 0.16;
    mandible.rotation.y = side * 0.3;
    mandible.position.set(0.515, 0.243, side * 0.042);
    torsoGroup.add(mandible);
    mandibles.push(mandible);
  }

  // Faint dorsal spines just starting to form. Pyre and stalker swap the middle
  // three for their back ornaments, leaving the front and rear pair.
  const spineGeo = applyCavityAO(new THREE.ConeGeometry(0.018, 0.1, 5), (_x, y) => (y < 0 ? 0.7 : 1));
  const spineSpecAll = [
    { x: 0.3, baseY: 0.4, s: 0.86, tilt: 0.3 },
    { x: 0.17, baseY: 0.435, s: 1.02, tilt: 0.26 },
    { x: 0.05, baseY: 0.455, s: 1.0, tilt: 0.22 },
    { x: -0.09, baseY: 0.44, s: 0.9, tilt: 0.26 },
    { x: -0.22, baseY: 0.385, s: 0.8, tilt: 0.34 },
    { x: -0.35, baseY: 0.33, s: 0.7, tilt: 0.42 },
  ];
  const spineSpec =
    isPyre || isStalker
      ? [spineSpecAll[0], spineSpecAll[4], spineSpecAll[5]]
      : spineSpecAll;
  for (let i = 0; i < spineSpec.length; i++) {
    const spec = spineSpec[i];
    const spine = new THREE.Mesh(spineGeo, spineMat);
    spine.scale.setScalar(spec.s);
    spine.position.set(spec.x, spec.baseY + 0.05 * spec.s, 0);
    spine.rotation.z = -spec.tilt;
    spine.rotation.x = (i % 2 === 0 ? 1 : -1) * 0.12;
    spine.castShadow = true;
    torsoGroup.add(spine);
  }

  // ---- pyre ornaments: heat sacs, flank vents, embers ------------------------
  const sacs: Array<{ mesh: THREE.Mesh; base: THREE.Vector3; phase: number }> = [];
  const vents: Array<{ mesh: THREE.Mesh; base: THREE.Vector3; phase: number }> = [];
  const embers: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseScale: number; phase: number }> = [];
  if (isPyre && sacMat && ventMat && emberMat) {
    // Three glowing sacs sit in the gaps left by the removed spines; their lower
    // halves sink into the back so they read as organs, not stuck-on balls.
    const sacGeo = applyCavityAO(new THREE.SphereGeometry(1, 12, 10), (_x, y) => (y < 0 ? 0.62 : 0.95));
    const sacSpecs = [
      { x: 0.18, y: 0.482, z: 0, base: new THREE.Vector3(0.062, 0.058, 0.07), phase: 0 },
      { x: 0.052, y: 0.505, z: 0, base: new THREE.Vector3(0.068, 0.064, 0.076), phase: 0.9 },
      { x: -0.078, y: 0.482, z: 0, base: new THREE.Vector3(0.06, 0.056, 0.068), phase: 1.8 },
    ];
    for (const spec of sacSpecs) {
      const sac = new THREE.Mesh(sacGeo, sacMat);
      sac.name = 'nymph_heat_sac';
      sac.position.set(spec.x, spec.y, spec.z);
      sac.scale.copy(spec.base);
      sac.castShadow = true;
      torsoGroup.add(sac);
      sacs.push({ mesh: sac, base: spec.base, phase: spec.phase });
    }

    // Three glowing vent slits per flank, laid along the side of the thorax.
    const ventGeo = applyCavityAO(new THREE.SphereGeometry(1, 10, 7), () => 0.95);
    const ventXs = [0.2, 0.07, -0.06];
    const ventYs = [0.303, 0.295, 0.272];
    const ventZs = [0.19, 0.205, 0.17];
    const ventBase = new THREE.Vector3(0.052, 0.011, 0.017);
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < ventXs.length; i++) {
        const vent = new THREE.Mesh(ventGeo, ventMat);
        vent.name = 'nymph_vent';
        vent.position.set(ventXs[i], ventYs[i], side * ventZs[i]);
        vent.scale.copy(ventBase);
        vent.rotation.x = side * 0.16;
        vent.rotation.z = -0.12;
        torsoGroup.add(vent);
        vents.push({ mesh: vent, base: ventBase, phase: i * 1.1 + (side > 0 ? 0 : 0.5) });
      }
    }

    // Embers: tiny glowing specks drifting near the vents, four per side.
    const emberGeo = applyCavityAO(new THREE.SphereGeometry(1, 6, 5), () => 1);
    const emberSpecs = [
      { x: 0.205, y: 0.335, z: 0.205, s: 0.009, ph: 0.2 },
      { x: 0.085, y: 0.33, z: 0.225, s: 0.007, ph: 1.1 },
      { x: -0.055, y: 0.305, z: 0.195, s: 0.01, ph: 2.0 },
      { x: 0.145, y: 0.36, z: 0.225, s: 0.006, ph: 2.9 },
      { x: 0.21, y: 0.34, z: -0.205, s: 0.008, ph: 0.7 },
      { x: 0.075, y: 0.325, z: -0.228, s: 0.01, ph: 1.6 },
      { x: -0.06, y: 0.3, z: -0.2, s: 0.007, ph: 2.5 },
      { x: 0.15, y: 0.365, z: -0.22, s: 0.006, ph: 3.3 },
    ];
    for (const spec of emberSpecs) {
      const ember = new THREE.Mesh(emberGeo, emberMat);
      ember.name = 'nymph_ember';
      ember.position.set(spec.x, spec.y, spec.z);
      ember.scale.setScalar(spec.s);
      torsoGroup.add(ember);
      embers.push({ mesh: ember, baseX: spec.x, baseY: spec.y, baseScale: spec.s, phase: spec.ph });
    }
  }

  // ---- brood ornaments: swollen egg-bulge, egg bumps, underglow, rear plates --
  let broodBulge: THREE.Mesh | null = null;
  const bulgeRadii = new THREE.Vector3(0.16, 0.155, 0.18);
  const bulgeCenter = new THREE.Vector3(-0.6, 0.232, 0);
  const broodEggs: Array<{ mesh: THREE.Mesh; baseScale: THREE.Vector3; phase: number }> = [];
  if (isBrood && bulgeMat && eggMat && underglowMat) {
    // Rear egg-bulge: a big ovoid overlapping the last two abdomen segments so the
    // whole rear visibly distends (rear reaches ~ -0.80 m).
    broodBulge = new THREE.Mesh(
      applyCavityAO(new THREE.SphereGeometry(1, 16, 12), (_x, y) => 0.6 + 0.4 * Math.max(0, (y + 1) * 0.5)),
      bulgeMat
    );
    broodBulge.name = 'nymph_brood_bulge';
    broodBulge.position.copy(bulgeCenter);
    broodBulge.scale.copy(bulgeRadii);
    broodBulge.castShadow = true;
    torsoGroup.add(broodBulge);

    const eggGeo = applyCavityAO(new THREE.SphereGeometry(1, 10, 8), (_x, y) => (y < 0 ? 0.7 : 1));
    // Three egg bumps showing through the stretched rear wall (right-upper,
    // left-upper, rear tip).
    const eggDirs = [
      new THREE.Vector3(-0.58, 0.38, 0.72),
      new THREE.Vector3(-0.66, 0.18, -0.73),
      new THREE.Vector3(-0.9, -0.18, 0.12),
    ];
    for (let i = 0; i < eggDirs.length; i++) {
      const dir = eggDirs[i].clone().normalize();
      const baseScale = new THREE.Vector3(0.052, 0.062, 0.05);
      const egg = new THREE.Mesh(eggGeo, eggMat);
      egg.name = 'nymph_egg_bump';
      egg.position.set(
        bulgeCenter.x + dir.x * bulgeRadii.x * 0.94,
        bulgeCenter.y + dir.y * bulgeRadii.y * 0.94,
        bulgeCenter.z + dir.z * bulgeRadii.z * 0.94
      );
      egg.scale.copy(baseScale);
      egg.castShadow = true;
      torsoGroup.add(egg);
      broodEggs.push({ mesh: egg, baseScale, phase: i * 1.3 });
    }

    // A faint green pool of light under the swollen rear, plus three glowing
    // flecks on the underside of the abdomen.
    const underGeo = applyCavityAO(new THREE.SphereGeometry(1, 14, 8), () => 0.9);
    const under = new THREE.Mesh(underGeo, underglowMat);
    under.name = 'nymph_underglow';
    under.position.set(-0.54, 0.085, 0);
    under.scale.set(0.25, 0.034, 0.17);
    under.renderOrder = 4;
    torsoGroup.add(under);

    const fleckSpecs = [
      { x: -0.42, y: 0.135, z: 0.085, s: 0.022, ph: 0.3 },
      { x: -0.53, y: 0.11, z: -0.1, s: 0.026, ph: 1.4 },
      { x: -0.65, y: 0.1, z: 0.07, s: 0.02, ph: 2.5 },
    ];
    for (const spec of fleckSpecs) {
      const baseScale = new THREE.Vector3(spec.s * 1.5, spec.s * 0.8, spec.s * 1.2);
      const fleck = new THREE.Mesh(eggGeo, eggMat);
      fleck.name = 'nymph_glow_fleck';
      fleck.position.set(spec.x, spec.y, spec.z);
      fleck.scale.copy(baseScale);
      torsoGroup.add(fleck);
      broodEggs.push({ mesh: fleck, baseScale, phase: spec.ph });
    }

    // Thicker plating: two extra carapace plates over the distended rear.
    const rearPlateMat = broodPlateMat ?? chitinMat;
    const rearPlate1 = new THREE.Mesh(createCarapaceScaleGeo(0.36, 0.38, 0.08, 0.085), rearPlateMat);
    rearPlate1.position.set(-0.39, 0.386, 0);
    rearPlate1.rotation.z = 0.02;
    rearPlate1.castShadow = true;
    torsoGroup.add(rearPlate1);
    const rearPlate2 = new THREE.Mesh(createCarapaceScaleGeo(0.3, 0.3, 0.07, 0.075), rearPlateMat);
    rearPlate2.position.set(-0.63, 0.376, 0);
    rearPlate2.rotation.z = 0.11;
    rearPlate2.castShadow = true;
    torsoGroup.add(rearPlate2);
  }

  // The same sticky underside as the grub, in miniature.
  const bellySetaGeo = applyCavityAO(new THREE.ConeGeometry(0.005, 0.036, 4), (_x, y) => (y < 0 ? 1 : 0.62));
  for (let i = 0; i < 6; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const seta = new THREE.Mesh(bellySetaGeo, setaMat);
    seta.rotation.x = Math.PI;
    seta.position.set(0.2 - Math.floor(i / 2) * 0.15, 0.072, side * 0.05);
    torsoGroup.add(seta);
  }

  // Six legs in the adult's fan: femur out and down, tibia back to vertical, so
  // the tarsus lands exactly on the ground plane.
  const LEG_SPREAD = 1.0;
  const LEG_BEND = 0.8;
  const FEMUR_LEN = 0.18;
  const TIBIA_LEN = 0.145;
  // The tarsal ring at the end of the tibia is tilted, so its outer edge hangs a
  // hair below the joint axis — lift the hips by that hair and the tarsus rests
  // exactly on y = 0.
  const TARSUS_CLEARANCE = 0.0011;
  const HIP_Y =
    FEMUR_LEN * Math.cos(LEG_SPREAD) +
    TIBIA_LEN * Math.cos(LEG_SPREAD - LEG_BEND) +
    TARSUS_CLEARANCE;
  const femurGeo = createTaperedLimbGeo(
    FEMUR_LEN,
    isBrood ? 0.062 : isStalker ? 0.05 : 0.055,
    isBrood ? 0.037 : isStalker ? 0.03 : 0.032,
    0.02,
    0,
    8,
    7
  );
  const tibiaGeo = createTaperedLimbGeo(
    TIBIA_LEN,
    isBrood ? 0.034 : isStalker ? 0.027 : 0.03,
    isBrood ? 0.009 : isStalker ? 0.0075 : 0.008,
    0.02,
    0,
    9,
    6
  );
  const legSpec = [
    { x: 0.235, yaw: 0.3 },
    { x: 0.055, yaw: 0.02 },
    { x: -0.135, yaw: -0.34 },
  ];
  const legs: Array<{ hip: THREE.Group; tilt: THREE.Group; knee: THREE.Group; side: -1 | 1; baseYaw: number; phase: number }> = [];
  // Stalker's hooked feet: one shared curved talon per leg, rooted at the tibia
  // tip and pointing forward/up (in each knee's local frame) so it reads as a
  // pronounced raptor hook. Hooks follow the knee through the gait.
  const yAxis = new THREE.Vector3(0, 1, 0);
  const hookGeo = isStalker ? createCurvedClawGeo(0.088, 0.019, 0.95, 7, 5) : null;
  for (let i = 0; i < legSpec.length; i++) {
    const spec = legSpec[i];
    for (const side of [-1, 1] as const) {
      const hip = new THREE.Group();
      hip.position.set(spec.x, HIP_Y, side * 0.13);
      hip.rotation.y = side * spec.yaw;
      bodyGroup.add(hip);

      const tilt = new THREE.Group();
      tilt.rotation.x = -side * LEG_SPREAD;
      hip.add(tilt);

      const femur = new THREE.Mesh(femurGeo, legMat);
      femur.castShadow = true;
      tilt.add(femur);

      const knee = new THREE.Group();
      knee.position.set(0, -FEMUR_LEN, 0);
      knee.rotation.x = side * LEG_BEND;
      tilt.add(knee);

      const tibia = new THREE.Mesh(tibiaGeo, legMat);
      tibia.castShadow = true;
      knee.add(tibia);

      if (isStalker && hookMat && hookGeo) {
        const hookDir = new THREE.Vector3(0.9, 0.45, side * 0.18).normalize();
        const hook = new THREE.Mesh(hookGeo, hookMat);
        hook.name = 'nymph_hook';
        hook.position.set(0, -TIBIA_LEN, 0);
        hook.quaternion.setFromUnitVectors(yAxis, hookDir);
        hook.castShadow = true;
        knee.add(hook);
      }

      legs.push({ hip, tilt, knee, side, baseYaw: spec.yaw, phase: ((i + (side === 1 ? 1 : 0)) % 2) * Math.PI });
    }
  }

  // ---- stalker wing buds: two folded membranes per side on the back -----------
  const wings: Array<{ mesh: THREE.Mesh; baseRotX: number; baseRotZ: number; phase: number }> = [];
  if (isStalker && wingMat) {
    const wingGeoA = createCarapaceScaleGeo(0.28, 0.12, 0.018, 0.06);
    const wingGeoB = createCarapaceScaleGeo(0.22, 0.09, 0.015, 0.05);
    for (const side of [-1, 1] as const) {
      // Inner bud: longer, tucked close to the spine line; rolled outward so the
      // outer edge lifts clear of the back, tip swept up and slightly back/out.
      const budA = new THREE.Mesh(wingGeoA, wingMat);
      budA.name = 'nymph_wing_bud';
      budA.position.set(0.06, 0.472, side * 0.05);
      const rxA = -side * 0.62;
      const ryA = side * 0.16;
      const rzA = -0.22;
      budA.rotation.set(rxA, ryA, rzA);
      budA.castShadow = true;
      torsoGroup.add(budA);
      wings.push({ mesh: budA, baseRotX: rxA, baseRotZ: rzA, phase: side > 0 ? 0 : 1.6 });

      // Outer bud: shorter and steeper, flaring past the shoulder.
      const budB = new THREE.Mesh(wingGeoB, wingMat);
      budB.name = 'nymph_wing_bud';
      budB.position.set(0.02, 0.452, side * 0.092);
      const rxB = -side * 0.9;
      const ryB = side * 0.26;
      const rzB = -0.16;
      budB.rotation.set(rxB, ryB, rzB);
      budB.castShadow = true;
      torsoGroup.add(budB);
      wings.push({ mesh: budB, baseRotX: rxB, baseRotZ: rzB, phase: side > 0 ? 0.8 : 2.4 });
    }
  }

  // Ground snap (on the inner group, not root): hooks or a wider tarsal ring change
  // the true lowest vertex, so measure it rather than trusting the leg formula.
  snapLowestVertexToGround(groundGroup);

  let gripBlend = 0;

  return {
    root,
    animate: ({ time, gaitPhase, speedRatio, isLatching, hitFlash = 0 }) => {
      const target = isLatching ? 1 : 0;
      gripBlend += (target - gripBlend) * 0.18;
      const move = Math.max(0, Math.min(1, speedRatio));
      const flash = Math.max(0, Math.min(1, hitFlash));

      // Alternating tripod gait: one tripod sweeps back while planted, the other
      // swings forward lifted, then they swap. `swing` drives the yaw sweep, so a
      // leg lifts on the forward half of its own cycle.
      for (let i = 0; i < legs.length; i++) {
        const leg = legs[i];
        const swing = Math.sin(gaitPhase + leg.phase);
        const lift = Math.max(0, -swing) * move;
        const walkSplay = LEG_SPREAD + lift * 0.3;
        const walkBend = LEG_BEND - lift * 0.42;
        const plantedSplay = LEG_SPREAD + 0.22;
        const plantedBend = LEG_BEND + 0.3;
        leg.tilt.rotation.x = -leg.side * (walkSplay + (plantedSplay - walkSplay) * gripBlend);
        leg.knee.rotation.x = leg.side * (walkBend + (plantedBend - walkBend) * gripBlend);
        leg.hip.rotation.y =
          leg.side * (leg.baseYaw + (leg.baseYaw * 0.25) * gripBlend) + swing * 0.24 * move * (1 - gripBlend);
      }

      // Press the torso down and stop the gait trampoline while gripping. The bob
      // only ever lifts, so planted tarsi never sink through the ground plane.
      const breathe = Math.sin(time * 2.2) * 0.004 * (1 - move);
      torsoGroup.position.y = -0.022 * gripBlend + breathe;
      torsoGroup.rotation.z = -0.03 * gripBlend;
      bodyGroup.position.y = Math.max(0, Math.sin(gaitPhase * 2)) * 0.006 * move * (1 - gripBlend);

      for (let i = 0; i < mandibles.length; i++) {
        mandibles[i].rotation.y = (i === 0 ? -1 : 1) * (0.3 + gripBlend * 0.22);
      }

      // ---- pyre: sacs swell, vents flicker, embers drift ----------------------
      if (isPyre) {
        for (let i = 0; i < sacs.length; i++) {
          const sac = sacs[i];
          const pulse = Math.sin(time * 2.3 + sac.phase);
          sac.mesh.scale.set(
            sac.base.x * (1 + 0.045 * pulse),
            sac.base.y * (1 + 0.07 * pulse),
            sac.base.z * (1 + 0.045 * pulse)
          );
        }
        for (let i = 0; i < vents.length; i++) {
          const vent = vents[i];
          const flicker = Math.sin(time * 2.9 + vent.phase);
          vent.mesh.scale.set(vent.base.x, vent.base.y * (1 + 0.35 * flicker), vent.base.z);
        }
        for (let i = 0; i < embers.length; i++) {
          const ember = embers[i];
          ember.mesh.position.y = ember.baseY + Math.sin(time * 2.4 + ember.phase) * 0.009;
          ember.mesh.position.x = ember.baseX + Math.sin(time * 1.7 + ember.phase * 1.3) * 0.006;
          ember.mesh.scale.setScalar(ember.baseScale * (1 + 0.16 * Math.sin(time * 3.6 + ember.phase)));
        }
      }

      // ---- stalker: folded wing buds twitch with the gait ---------------------
      if (isStalker) {
        for (let i = 0; i < wings.length; i++) {
          const wing = wings[i];
          const flutter = Math.sin(time * 1.7 + wing.phase) * (0.02 + 0.035 * move);
          wing.mesh.rotation.z = wing.baseRotZ - flutter;
          wing.mesh.rotation.x = wing.baseRotX * (1 + 0.035 * Math.sin(time * 1.3 + wing.phase));
        }
      }

      // ---- brood: egg-bulge breathes, eggs and underglow pulse ----------------
      if (isBrood) {
        if (broodBulge) {
          const p = 1 + 0.016 * Math.sin(time * 1.6 + 0.5);
          broodBulge.scale.set(bulgeRadii.x * p, bulgeRadii.y * p, bulgeRadii.z * p);
        }
        for (let i = 0; i < broodEggs.length; i++) {
          const egg = broodEggs[i];
          const p = 1 + 0.05 * Math.sin(time * 2.0 + egg.phase);
          egg.mesh.scale.copy(egg.baseScale).multiplyScalar(p);
        }
      }

      // Tint every body material with the hit flash and restore the rest emissive;
      // the glowing parts then re-apply their own pulse on top of that.
      applyFlash(flashTargets, flash);

      if (isPyre && sacMat && ventMat && emberMat) {
        sacMat.emissiveIntensity = 1.45 + 0.45 * Math.sin(time * 2.3) + flash * 0.5;
        ventMat.emissiveIntensity = 1.8 + 0.5 * Math.sin(time * 2.8 + 0.7) + flash * 0.5;
        emberMat.emissiveIntensity = 2.2 + 0.6 * Math.sin(time * 3.4 + 1.3) + flash * 0.6;
      }
      if (isBrood && bulgeMat && eggMat && underglowMat) {
        bulgeMat.emissiveIntensity = 0.38 + 0.12 * Math.sin(time * 1.6 + 0.5) + flash * 0.35;
        eggMat.emissiveIntensity = 0.95 + 0.3 * Math.sin(time * 2.0 + 0.9) + flash * 0.5;
        underglowMat.emissiveIntensity = 1.15 + 0.35 * Math.sin(time * 1.9 + 0.4) + flash * 0.5;
      }
    },
    dispose: () => {
      disposeObject3D(root);
    },
  };
}
