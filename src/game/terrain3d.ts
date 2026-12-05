import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHUNK_SIZE, clamp } from './rules';
import { BiomeId, WorldProp } from './types';
import { fbm2D, getBiomeAt } from './worldGen';

export const WORLD_SCALE = 0.05; // 20 game units = 1 Three.js meter
export const CHUNK_METERS = CHUNK_SIZE * WORLD_SCALE; // 36 meters
export const TERRAIN_HOTSPOT_COUNT = 24;

const BIOME_COLORS: Record<BiomeId, THREE.Color> = {
  canopy: new THREE.Color('#234931'),
  fernglade: new THREE.Color('#2f5e39'),
  ruins: new THREE.Color('#39443e'),
  caldera: new THREE.Color('#342826'),
  glacier: new THREE.Color('#476e7f'),
  high_canopy: new THREE.Color('#3a7a4f'),
  sky_ledges: new THREE.Color('#5a7582'),
  cavern: new THREE.Color('#1a2333'),
  thermal_abyss: new THREE.Color('#3d1c16'),
};

const RIDGE_ROCK_COLOR = new THREE.Color('#4f5c63');
const GLACIER_SNOW_COLOR = new THREE.Color('#8ec5d9');
const MOSS_ACCENT_COLOR = new THREE.Color('#3d7044');

/**
 * Deterministic terrain height in 2D simulation units (multiply by WORLD_SCALE for Three.js meters).
 * Keeps spawn clearing flat, adds rolling jungle topography and steep rocky/glacial ridges further out.
 */
export function getTerrainHeight2D(wx: number, wy: number, seed: number): number {
  const dist = Math.hypot(wx, wy);
  const spawnBlend = clamp((dist - 180) / 260, 0, 1);
  if (spawnBlend <= 0) return 0;

  const baseHills = (fbm2D(wx * 0.0014, wy * 0.0014, seed + 17, 3) - 0.48) * 78;
  const ridgeSample = fbm2D(wx * 0.0021 + 11.4, wy * 0.0021 - 6.2, seed + 211, 3);
  const ridgeSharp = Math.max(0, 1 - Math.abs(ridgeSample - 0.5) * 4.4);
  const cliffHeight = Math.pow(ridgeSharp, 1.55) * 165;

  const detail = (fbm2D(wx * 0.0065, wy * 0.0065, seed + 79, 2) - 0.5) * 14;
  const biome = getBiomeAt(wx, wy, seed);
  let biomeOffset = 0;
  if (biome === 'glacier') biomeOffset = 34;
  else if (biome === 'caldera') biomeOffset = -14;
  else if (biome === 'ruins') biomeOffset = 8;

  return (baseHills + cliffHeight + detail + biomeOffset) * spawnBlend;
}

export function getTerrainHeightMeters(wx: number, wy: number, seed: number): number {
  return getTerrainHeight2D(wx, wy, seed) * WORLD_SCALE;
}

export function getTerrainSlope2D(wx: number, wy: number, seed: number): number {
  const eps = 12;
  const hx1 = getTerrainHeight2D(wx + eps, wy, seed);
  const hx0 = getTerrainHeight2D(wx - eps, wy, seed);
  const hy1 = getTerrainHeight2D(wx, wy + eps, seed);
  const hy0 = getTerrainHeight2D(wx, wy - eps, seed);
  const dx = (hx1 - hx0) / (2 * eps);
  const dy = (hy1 - hy0) / (2 * eps);
  return Math.hypot(dx, dy);
}

const _tmpColor = new THREE.Color();

export interface GroundDetailTextures {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  rockNormalMap: THREE.CanvasTexture;
  rockRoughnessMap: THREE.CanvasTexture;
  ashMap: THREE.CanvasTexture;
  ashNormalMap: THREE.CanvasTexture;
  ashRoughnessMap: THREE.CanvasTexture;
  macroNoiseMap: THREE.CanvasTexture;
  puddleMap: THREE.CanvasTexture;
  puddleBumpMap: THREE.CanvasTexture;
  puddleRoughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface TerrainShaderUniforms {
  uTime: { value: number };
  uWetness: { value: number };
  uHotspots: { value: THREE.Vector4[] };
}

function makeCanvasTex(
  size: number,
  isColor: boolean,
  anisotropy: number,
  repeat: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  if (repeat !== 1) tex.repeat.set(repeat, repeat);
  return tex;
}

function wrapDraw(w: number, h: number, fn: (ox: number, oy: number) => void): void {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      fn(dx * w, dy * h);
    }
  }
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  if (s === 0) s = 0x6d2b79f5;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 1 | s);
    s ^= s + Math.imul(s ^ (s >>> 7), 61 | s);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

/** Converts a grayscale height canvas into a seamless tangent-space normal DataTexture. */
function heightCanvasToNormalTex(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy: number
): THREE.DataTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d');
  const src = ctx ? ctx.getImageData(0, 0, w, h).data : new Uint8ClampedArray(w * h * 4);
  const out = new Uint8Array(w * h * 4);

  const sampleH = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);
      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createGroundDetailTextures(maxAnisotropy = 4): GroundDetailTextures {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const size = 512;

  // =========================================================================
  // 1. FOREST FLOOR LAYER (Rich Humus, Damp Moss Mats, Scattered Fallen Leaves)
  // =========================================================================
  const soilHeightCanvas = document.createElement('canvas');
  soilHeightCanvas.width = size;
  soilHeightCanvas.height = size;
  const sHCtx = soilHeightCanvas.getContext('2d')!;
  sHCtx.fillStyle = '#808080';
  sHCtx.fillRect(0, 0, size, size);

  const map = makeCanvasTex(size, true, aniso, 1, (ctx, w, h) => {
    const rng = seededRand(104729);
    // Neutral-warm humus base (multiplied in shader with biome vertex color)
    ctx.fillStyle = '#aebaa6';
    ctx.fillRect(0, 0, w, h);

    // Rich humus & damp organic hollows
    for (let i = 0; i < 64; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 22 + rng() * 44;
      const isMoss = i % 3 === 0;
      wrapDraw(w, h, (ox, oy) => {
        const g = ctx.createRadialGradient(x + ox, y + oy, 3, x + ox, y + oy, r);
        g.addColorStop(0, isMoss ? 'rgba(92,146,82,0.34)' : 'rgba(56,42,28,0.34)');
        g.addColorStop(1, 'rgba(56,42,28,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();

        const hg = sHCtx.createRadialGradient(x + ox, y + oy, 3, x + ox, y + oy, r);
        hg.addColorStop(0, isMoss ? 'rgba(176,176,176,0.45)' : 'rgba(66,66,66,0.45)');
        hg.addColorStop(1, 'rgba(128,128,128,0)');
        sHCtx.fillStyle = hg;
        sHCtx.beginPath();
        sHCtx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        sHCtx.fill();
      });
    }

    // Scattered fallen jungle leaves (teardrop ellipses with central midrib)
    for (let i = 0; i < 240; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const ang = rng() * Math.PI * 2;
      const lw = 5 + rng() * 9;
      const lh = 2.4 + rng() * 4;
      const tone =
        i % 5 === 0
          ? 'rgba(148,108,58,0.48)'
          : i % 3 === 0
            ? 'rgba(112,136,72,0.44)'
            : 'rgba(84,116,66,0.42)';
      wrapDraw(w, h, (ox, oy) => {
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(ang);
        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(42,32,20,0.32)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(-lw * 0.85, 0);
        ctx.lineTo(lw * 0.85, 0);
        ctx.stroke();
        ctx.restore();

        sHCtx.save();
        sHCtx.translate(x + ox, y + oy);
        sHCtx.rotate(ang);
        sHCtx.fillStyle = 'rgba(182,182,182,0.36)';
        sHCtx.beginPath();
        sHCtx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
        sHCtx.fill();
        sHCtx.restore();
      });
    }

    // Fine humus granules, pebbles, and rootlet fibers
    for (let i = 0; i < 1400; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 1 + rng() * 2.6;
      const bright = i % 4 === 0;
      wrapDraw(w, h, (ox, oy) => {
        ctx.fillStyle = bright ? 'rgba(195,212,186,0.18)' : 'rgba(28,24,18,0.24)';
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();

        sHCtx.fillStyle = bright ? 'rgba(218,218,218,0.28)' : 'rgba(58,58,58,0.28)';
        sHCtx.beginPath();
        sHCtx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        sHCtx.fill();
      });
    }

    for (let i = 0; i < 210; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const dx = (rng() - 0.5) * 18;
      const dy = 8 + rng() * 14;
      wrapDraw(w, h, (ox, oy) => {
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(42,32,20,0.28)' : 'rgba(98,128,80,0.24)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.quadraticCurveTo(x + ox + dx * 0.5, y + oy + dy * 0.4, x + ox + dx, y + oy + dy);
        ctx.stroke();

        sHCtx.strokeStyle = 'rgba(215,215,215,0.24)';
        sHCtx.lineWidth = 1.6;
        sHCtx.beginPath();
        sHCtx.moveTo(x + ox, y + oy);
        sHCtx.lineTo(x + ox + dx, y + oy + dy);
        sHCtx.stroke();
      });
    }
  });

  const bumpMap = new THREE.CanvasTexture(soilHeightCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = aniso;

  const normalMap = heightCanvasToNormalTex(soilHeightCanvas, 2.8, aniso) as unknown as THREE.CanvasTexture;

  const roughnessMap = makeCanvasTex(size, false, aniso, 1, (ctx, w, h) => {
    const rng = seededRand(209713);
    ctx.fillStyle = '#cfcfcf'; // ~0.81 base moss/humus
    ctx.fillRect(0, 0, w, h);

    // Damp glossy humus hollows (~0.28 - 0.42 roughness)
    for (let i = 0; i < 60; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 20 + rng() * 42;
      wrapDraw(w, h, (ox, oy) => {
        const g = ctx.createRadialGradient(x + ox, y + oy, 3, x + ox, y + oy, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(72,72,72,0.72)' : 'rgba(110,110,110,0.58)');
        g.addColorStop(1, 'rgba(207,207,207,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Drier matte leaf litter flecks
    for (let i = 0; i < 700; i++) {
      const x = rng() * w;
      const y = rng() * h;
      wrapDraw(w, h, (ox, oy) => {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(244,244,244,0.34)' : 'rgba(155,155,155,0.22)';
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 1.8 + rng() * 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  });

  // =========================================================================
  // 2. CRAGGY STONE & RIDGE ROCK LAYER (Slate Strata, Cracks, Lichen)
  // =========================================================================
  const rockHeightCanvas = document.createElement('canvas');
  rockHeightCanvas.width = size;
  rockHeightCanvas.height = size;
  const rHCtx = rockHeightCanvas.getContext('2d')!;
  rHCtx.fillStyle = '#808080';
  rHCtx.fillRect(0, 0, size, size);

  const rockMap = makeCanvasTex(size, true, aniso, 1, (ctx, w, h) => {
    const rng = seededRand(334421);
    ctx.fillStyle = '#737d82';
    ctx.fillRect(0, 0, w, h);

    // Angular stone facets & stratified layers
    for (let i = 0; i < 140; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const rx = 18 + rng() * 44;
      const ry = 8 + rng() * 20;
      const ang = (rng() - 0.5) * 0.45;
      const shade = 82 + Math.floor(rng() * 58);
      const lift = 95 + Math.floor(rng() * 110);
      wrapDraw(w, h, (ox, oy) => {
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(ang);
        ctx.fillStyle = `rgba(${shade},${shade + 4},${shade + 8},0.34)`;
        ctx.fillRect(-rx * 0.5, -ry * 0.5, rx, ry);
        ctx.restore();

        rHCtx.save();
        rHCtx.translate(x + ox, y + oy);
        rHCtx.rotate(ang);
        rHCtx.fillStyle = `rgba(${lift},${lift},${lift},0.32)`;
        rHCtx.fillRect(-rx * 0.5, -ry * 0.5, rx, ry);
        rHCtx.restore();
      });
    }

    // Fractured rock fissures
    for (let i = 0; i < 95; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const len = 26 + rng() * 68;
      const ang = (rng() - 0.5) * 0.55;
      wrapDraw(w, h, (ox, oy) => {
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(ang);
        ctx.strokeStyle = 'rgba(28,33,38,0.52)';
        ctx.lineWidth = 1.6 + rng() * 1.4;
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.lineTo(0, (rng() - 0.5) * 8);
        ctx.lineTo(len * 0.5, (rng() - 0.5) * 6);
        ctx.stroke();
        ctx.restore();

        rHCtx.save();
        rHCtx.translate(x + ox, y + oy);
        rHCtx.rotate(ang);
        rHCtx.strokeStyle = 'rgba(22,22,22,0.7)';
        rHCtx.lineWidth = 2.2;
        rHCtx.beginPath();
        rHCtx.moveTo(-len * 0.5, 0);
        rHCtx.lineTo(len * 0.5, 0);
        rHCtx.stroke();
        rHCtx.restore();
      });
    }

    // Pale lichen specks & mineral quartz grit
    for (let i = 0; i < 650; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 1 + rng() * 2.5;
      wrapDraw(w, h, (ox, oy) => {
        ctx.fillStyle = i % 6 === 0 ? 'rgba(136,162,130,0.28)' : 'rgba(205,214,220,0.18)';
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  });

  const rockNormalMap = heightCanvasToNormalTex(rockHeightCanvas, 3.6, aniso) as unknown as THREE.CanvasTexture;

  const rockRoughnessMap = makeCanvasTex(size, false, aniso, 1, (ctx, w, h) => {
    const rng = seededRand(448811);
    ctx.fillStyle = '#e2e2e2'; // dry matte craggy stone (~0.89)
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 3 + rng() * 12;
      wrapDraw(w, h, (ox, oy) => {
        ctx.fillStyle = i % 4 === 0 ? 'rgba(162,162,162,0.34)' : 'rgba(246,246,246,0.28)';
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  });

  // =========================================================================
  // 3. SCORCHED ASH / CHARRED EARTH LAYER (Thermal Breath, Heat Vents, Fire)
  // =========================================================================
  const ashHeightCanvas = document.createElement('canvas');
  ashHeightCanvas.width = size;
  ashHeightCanvas.height = size;
  const aHCtx = ashHeightCanvas.getContext('2d')!;
  aHCtx.fillStyle = '#808080';
  aHCtx.fillRect(0, 0, size, size);

  const ashMap = makeCanvasTex(size, true, aniso, 1, (ctx, w, h) => {
    const rng = seededRand(559923);
    ctx.fillStyle = '#25211f';
    ctx.fillRect(0, 0, w, h);

    // Ash dust drifts & charred soot clumps
    for (let i = 0; i < 70; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 16 + rng() * 34;
      wrapDraw(w, h, (ox, oy) => {
        const g = ctx.createRadialGradient(x + ox, y + oy, 2, x + ox, y + oy, r);
        g.addColorStop(0, i % 3 === 0 ? 'rgba(84,78,74,0.35)' : 'rgba(14,11,10,0.45)');
        g.addColorStop(1, 'rgba(14,11,10,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Cracked ember fissure web (blue channel > 0.5 signals fissure heat in shader)
    for (let i = 0; i < 120; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const ang = rng() * Math.PI * 2;
      const len = 18 + rng() * 44;
      wrapDraw(w, h, (ox, oy) => {
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(ang);
        ctx.strokeStyle = 'rgba(24,20,38,0.85)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.lineTo(0, (rng() - 0.5) * 9);
        ctx.lineTo(len * 0.5, (rng() - 0.5) * 6);
        ctx.stroke();
        ctx.restore();

        aHCtx.save();
        aHCtx.translate(x + ox, y + oy);
        aHCtx.rotate(ang);
        aHCtx.strokeStyle = 'rgba(26,26,26,0.8)';
        aHCtx.lineWidth = 2.6;
        aHCtx.beginPath();
        aHCtx.moveTo(-len * 0.5, 0);
        aHCtx.lineTo(len * 0.5, 0);
        aHCtx.stroke();
        aHCtx.restore();
      });
    }
  });

  const ashNormalMap = heightCanvasToNormalTex(ashHeightCanvas, 3.0, aniso) as unknown as THREE.CanvasTexture;

  const ashRoughnessMap = makeCanvasTex(size, false, aniso, 1, (ctx, w, h) => {
    const rng = seededRand(663319);
    ctx.fillStyle = '#ececec'; // very matte dry charcoal/ash
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      const x = rng() * w;
      const y = rng() * h;
      wrapDraw(w, h, (ox, oy) => {
        ctx.fillStyle = 'rgba(180,180,180,0.35)';
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 3 + rng() * 9, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  });

  // =========================================================================
  // 4. SEAMLESS MACRO VARIATION NOISE MAP (Linear RGB: R=anti-tile, G=moisture, B=rock breakup)
  // =========================================================================
  const macroNoiseMap = makeCanvasTex(256, false, aniso, 1, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const data = img.data;
    for (let y = 0; y < h; y++) {
      const ay = (y / h) * Math.PI * 2;
      for (let x = 0; x < w; x++) {
        const ax = (x / w) * Math.PI * 2;
        // Seamless toroidal harmonic synthesis
        const r =
          0.5 +
          0.26 * Math.sin(ax * 2 + Math.cos(ay * 2)) +
          0.16 * Math.cos(ay * 3 - ax * 2 + 1.1) +
          0.08 * Math.sin(ax * 5 + ay * 4);
        const g =
          0.5 +
          0.25 * Math.cos(ax * 3 + ay * 2 + 0.7) +
          0.17 * Math.sin(ay * 4 - ax * 3 + 2.1) +
          0.08 * Math.cos(ax * 6 - ay * 5);
        const b =
          0.5 +
          0.27 * Math.sin(ax * 2 - ay * 3 + 1.9) +
          0.16 * Math.cos(ax * 4 + ay * 4 + 0.4) +
          0.07 * Math.sin(ay * 7 + ax * 3);
        const idx = (y * w + x) * 4;
        data[idx] = Math.round(clamp(r, 0, 1) * 255);
        data[idx + 1] = Math.round(clamp(g, 0, 1) * 255);
        data[idx + 2] = Math.round(clamp(b, 0, 1) * 255);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });

  // =========================================================================
  // 5. WATER / ACID PUDDLE TEXTURES (for Instanced Puddles)
  // =========================================================================
  const puddleMap = makeCanvasTex(128, true, aniso, 1, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, w * 0.5);
    g.addColorStop(0, '#2a4d42');
    g.addColorStop(0.7, '#224036');
    g.addColorStop(1, '#1a2f26');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 226, 200, 0.22)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 16; i++) {
      const x = (i * 31) % w;
      const y = (i * 47) % h;
      ctx.beginPath();
      ctx.arc(x, y, 8 + (i % 10), 0.2, 2.2);
      ctx.stroke();
    }
  });

  const puddleBumpMap = makeCanvasTex(128, false, aniso, 1, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) {
      const x = (i * 37 + 13) % w;
      const y = (i * 53 + 21) % h;
      const r = 10 + (i % 12);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(180,180,180,0.35)' : 'rgba(90,90,90,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  });

  const puddleRoughnessMap = makeCanvasTex(128, false, aniso, 1, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, w * 0.5);
    g.addColorStop(0, '#181818');
    g.addColorStop(0.78, '#282828');
    g.addColorStop(1, '#8c8c8c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  return {
    map,
    normalMap,
    bumpMap,
    roughnessMap,
    rockMap,
    rockNormalMap,
    rockRoughnessMap,
    ashMap,
    ashNormalMap,
    ashRoughnessMap,
    macroNoiseMap,
    puddleMap,
    puddleBumpMap,
    puddleRoughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
      rockMap.dispose();
      rockNormalMap.dispose();
      rockRoughnessMap.dispose();
      ashMap.dispose();
      ashNormalMap.dispose();
      ashRoughnessMap.dispose();
      macroNoiseMap.dispose();
      puddleMap.dispose();
      puddleBumpMap.dispose();
      puddleRoughnessMap.dispose();
    },
  };
}

export function createGroundDetailTexture(): THREE.CanvasTexture {
  return createGroundDetailTextures(4).map;
}

/**
 * Multi-layer procedural PBR terrain material built atop MeshStandardMaterial via onBeforeCompile.
 * Blends damp humus/moss/leaves, craggy ridge rock, scorched ash/ember fissures, and caustic acid
 * in continuous world coordinates with anti-tiled rotated dual-scale macro-noise lookups.
 */
export function createTerrainPBRMaterial(textures: GroundDetailTextures): {
  material: THREE.MeshStandardMaterial;
  uniforms: TerrainShaderUniforms;
} {
  const hotspots: THREE.Vector4[] = [];
  for (let i = 0; i < TERRAIN_HOTSPOT_COUNT; i++) {
    hotspots.push(new THREE.Vector4(0, 0, 0, 0));
  }
  const uniforms: TerrainShaderUniforms = {
    uTime: { value: 0 },
    uWetness: { value: 0.32 },
    uHotspots: { value: hotspots },
  };

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.map,
    normalMap: textures.normalMap,
    normalScale: new THREE.Vector2(1.18, 1.18),
    roughnessMap: textures.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.uniforms.uHotspots = uniforms.uHotspots;
    shader.uniforms.uRockMap = { value: textures.rockMap };
    shader.uniforms.uRockNormalMap = { value: textures.rockNormalMap };
    shader.uniforms.uRockRoughnessMap = { value: textures.rockRoughnessMap };
    shader.uniforms.uAshMap = { value: textures.ashMap };
    shader.uniforms.uAshNormalMap = { value: textures.ashNormalMap };
    shader.uniforms.uAshRoughnessMap = { value: textures.ashRoughnessMap };
    shader.uniforms.uMacroNoiseMap = { value: textures.macroNoiseMap };

    shader.vertexShader =
      `attribute vec2 aScorchAcid;\nvarying vec3 vTerrainWorldPos;\nvarying vec3 vTerrainWorldNormal;\nvarying vec2 vTerrainScorchAcid;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainWorldNormal = normalize(mat3(modelMatrix[0].xyz, modelMatrix[1].xyz, modelMatrix[2].xyz) * objectNormal);
        vTerrainScorchAcid = aScorchAcid;`
      );

    const fragUniforms = `
uniform float uTime;
uniform float uWetness;
uniform vec4 uHotspots[${TERRAIN_HOTSPOT_COUNT}];
uniform sampler2D uRockMap;
uniform sampler2D uRockNormalMap;
uniform sampler2D uRockRoughnessMap;
uniform sampler2D uAshMap;
uniform sampler2D uAshNormalMap;
uniform sampler2D uAshRoughnessMap;
uniform sampler2D uMacroNoiseMap;
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;
varying vec2 vTerrainScorchAcid;
`;

    shader.fragmentShader =
      fragUniforms +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
          vec2 tWorldXZ = vTerrainWorldPos.xz;
          vec2 tUvA = tWorldXZ * 0.165;
          mat2 tRot = mat2(0.7986, -0.6018, 0.6018, 0.7986);
          vec2 tUvB = (tRot * tWorldXZ) * 0.057 + vec2(0.37, 0.71);
          vec3 tMacro1 = texture2D(uMacroNoiseMap, tWorldXZ * 0.024).rgb;
          vec3 tMacro2 = texture2D(uMacroNoiseMap, (tRot * tWorldXZ) * 0.0085 + vec2(0.21, 0.63)).rgb;

          vec3 tSoilA = texture2D(map, tUvA).rgb;
          vec3 tSoilB = texture2D(map, tUvB).rgb;
          vec3 tSoilAlbedo = mix(tSoilA, tSoilB, tMacro1.r);
          // Rich humus / moss micro-patch modulation to eliminate tiling
          float tHumusHollow = smoothstep(0.32, 0.74, tMacro2.g);
          tSoilAlbedo *= mix(vec3(0.74, 0.70, 0.66), vec3(1.06, 1.10, 1.02), tHumusHollow);
          // Rain/moisture deepens soil humus color
          tSoilAlbedo *= mix(1.0, 0.78, clamp(uWetness * (1.0 - tHumusHollow * 0.5), 0.0, 0.85));

          vec3 tRockA = texture2D(uRockMap, tWorldXZ * 0.14).rgb;
          vec3 tRockB = texture2D(uRockMap, (tRot * tWorldXZ) * 0.052 + vec2(0.19, 0.44)).rgb;
          vec3 tRockAlbedo = mix(tRockA, tRockB, tMacro1.b) * vec3(0.95, 0.98, 1.02);

          float tSlope = 1.0 - clamp(vTerrainWorldNormal.y, 0.0, 1.0);
          float tRockMask = smoothstep(0.055, 0.23, tSlope + (tMacro1.b - 0.5) * 0.09 + max(0.0, vTerrainWorldPos.y - 2.6) * 0.022);

          vec3 tAshAlbedo = mix(texture2D(uAshMap, tUvA * 1.15).rgb, texture2D(uAshMap, tUvB * 1.35).rgb, 0.45);

          float tThermalScorch = clamp(vTerrainScorchAcid.x, 0.0, 1.0);
          float tThermalEmber = 0.0;
          float tAcidMelt = clamp(vTerrainScorchAcid.y, 0.0, 1.0);
          float tAcidGlow = 0.0;

          for (int hi = 0; hi < ${TERRAIN_HOTSPOT_COUNT}; hi++) {
            vec4 hs = uHotspots[hi];
            if (hs.z > 0.01) {
              float d = length(tWorldXZ - hs.xy) / hs.z;
              if (d < 1.0) {
                float edgeWarp = (tMacro1.r - 0.5) * 0.28;
                float fall = clamp(1.0 - d + edgeWarp * (1.0 - d * 0.5), 0.0, 1.0);
                if (hs.w > 0.0) {
                  float sStrength = smoothstep(0.0, 0.65, fall) * clamp(hs.w, 0.0, 1.2);
                  tThermalScorch = max(tThermalScorch, sStrength);
                  tThermalEmber = max(tThermalEmber, smoothstep(0.35, 0.95, fall) * clamp(hs.w, 0.0, 1.2));
                } else if (hs.w < 0.0) {
                  float aStrength = smoothstep(0.0, 0.62, fall) * clamp(-hs.w, 0.0, 1.2);
                  tAcidMelt = max(tAcidMelt, aStrength);
                  tAcidGlow = max(tAcidGlow, smoothstep(0.32, 0.92, fall) * clamp(-hs.w, 0.0, 1.2));
                }
              }
            }
          }

          vec3 tSurfaceAlbedo = mix(tSoilAlbedo, tRockAlbedo, tRockMask);
          diffuseColor.rgb *= tSurfaceAlbedo;
          diffuseColor.rgb = mix(diffuseColor.rgb, tAshAlbedo * 1.35, clamp(tThermalScorch * 0.88, 0.0, 0.92));
          vec3 tAcidTint = mix(vec3(0.14, 0.30, 0.05), vec3(0.42, 0.78, 0.12), tMacro1.g);
          diffuseColor.rgb = mix(diffuseColor.rgb, tAcidTint, clamp(tAcidMelt * 0.72, 0.0, 0.84));
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
          float roughnessFactor = roughness;
          float tSoilRough = mix(texture2D(roughnessMap, tUvA).g, texture2D(roughnessMap, tUvB).g, tMacro1.r);
          // Flat damp hollows stay glossier, rising moss stays matte
          tSoilRough = mix(tSoilRough * 0.68, min(0.96, tSoilRough * 1.08), tHumusHollow);
          // Acid rain / wet jungle boosts specular catch on soil hollows
          float tWetPuddle = clamp(uWetness * (1.0 - tSlope * 3.5) * (1.0 - tHumusHollow * 0.6), 0.0, 0.82);
          tSoilRough = mix(tSoilRough, 0.24, tWetPuddle);

          float tRockRough = mix(texture2D(uRockRoughnessMap, tWorldXZ * 0.14).g, texture2D(uRockRoughnessMap, tUvB).g, 0.45);
          float tAshRough = texture2D(uAshRoughnessMap, tUvA).g;

          float tLayeredRough = mix(tSoilRough, tRockRough, tRockMask);
          tLayeredRough = mix(tLayeredRough, tAshRough, clamp(tThermalScorch * 0.85, 0.0, 0.9));
          tLayeredRough = mix(tLayeredRough, 0.18, clamp(tAcidMelt * 0.78, 0.0, 0.85));
          roughnessFactor *= clamp(tLayeredRough, 0.14, 0.98);
          `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
          #ifdef USE_NORMALMAP_TANGENTSPACE
            vec3 nSoilA = texture2D(normalMap, tUvA).xyz * 2.0 - 1.0;
            vec3 nSoilB = texture2D(normalMap, tUvB).xyz * 2.0 - 1.0;
            // Rotate secondary normal back by -37 deg so lighting aligns across anti-tiled layers
            nSoilB.xy = vec2(0.7986 * nSoilB.x + 0.6018 * nSoilB.y, -0.6018 * nSoilB.x + 0.7986 * nSoilB.y);
            vec3 nSoil = normalize(mix(nSoilA, nSoilB, tMacro1.r));

            vec3 nRockA = texture2D(uRockNormalMap, tWorldXZ * 0.14).xyz * 2.0 - 1.0;
            vec3 nRockB = texture2D(uRockNormalMap, tUvB).xyz * 2.0 - 1.0;
            nRockB.xy = vec2(0.7986 * nRockB.x + 0.6018 * nRockB.y, -0.6018 * nRockB.x + 0.7986 * nRockB.y);
            vec3 nRock = normalize(mix(nRockA, nRockB, tMacro1.b));

            vec3 nAsh = texture2D(uAshNormalMap, tUvA * 1.15).xyz * 2.0 - 1.0;

            vec3 mapN = mix(nSoil, nRock, tRockMask);
            mapN = mix(mapN, nAsh, clamp(tThermalScorch * 0.8, 0.0, 0.85));
            // Flatten normal slightly inside pooled wet acid
            mapN = mix(mapN, vec3(0.0, 0.0, 1.0), clamp(tAcidMelt * 0.55, 0.0, 0.65));
            mapN.xy *= normalScale;
            normal = normalize(tbn * mapN);
          #endif
          `
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
          #include <emissivemap_fragment>
          if (tThermalEmber > 0.02) {
            float tCrack = smoothstep(0.55, 0.92, tMacro1.g * 0.65 + (1.0 - texture2D(uAshRoughnessMap, tUvA * 1.2).g) * 0.6);
            float tPulse = 0.78 + 0.22 * sin(uTime * 4.2 + tWorldXZ.x * 1.4 + tWorldXZ.y * 1.1);
            totalEmissiveRadiance += vec3(1.15, 0.36, 0.05) * (0.28 + tCrack * 1.15) * tThermalEmber * tPulse;
          }
          if (tAcidGlow > 0.02) {
            float tBubble = smoothstep(0.48, 0.88, tMacro2.r * 0.7 + sin(uTime * 5.0 + tWorldXZ.x * 3.1) * 0.18);
            totalEmissiveRadiance += vec3(0.32, 0.76, 0.06) * (0.2 + tBubble * 0.85) * tAcidGlow;
          }
          `
        );
  };

  material.customProgramCacheKey = () => 'xenogorgon_multilayer_terrain_pbr_v1';
  return { material, uniforms };
}

export interface AcidCrater {
  x: number;
  y: number;
  radius: number;
  depthMeters: number;
}

export function getCraterOffset2D(wx: number, wy: number, craters: readonly AcidCrater[]): number {
  let offset = 0;
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i];
    const dist = Math.hypot(wx - c.x, wy - c.y);
    if (dist < c.radius) {
      const falloff = 1 - dist / c.radius;
      offset += Math.pow(falloff, 1.35) * (c.depthMeters / WORLD_SCALE);
    }
  }
  return offset;
}

function computeAnalyticalTerrainNormal(
  wx: number,
  wy: number,
  seed: number,
  craters: readonly AcidCrater[],
  out: THREE.Vector3
): THREE.Vector3 {
  const eps = 8;
  const hR = getTerrainHeight2D(wx + eps, wy, seed) - (craters.length > 0 ? getCraterOffset2D(wx + eps, wy, craters) : 0);
  const hL = getTerrainHeight2D(wx - eps, wy, seed) - (craters.length > 0 ? getCraterOffset2D(wx - eps, wy, craters) : 0);
  const hD = getTerrainHeight2D(wx, wy + eps, seed) - (craters.length > 0 ? getCraterOffset2D(wx, wy + eps, craters) : 0);
  const hU = getTerrainHeight2D(wx, wy - eps, seed) - (craters.length > 0 ? getCraterOffset2D(wx, wy - eps, craters) : 0);
  return out.set((hL - hR) * WORLD_SCALE, 2 * eps * WORLD_SCALE, (hU - hD) * WORLD_SCALE).normalize();
}

export function deformTerrainAcidCrater(
  mesh: THREE.Mesh,
  wx: number,
  wy: number,
  radius2D: number,
  depthMeters: number
): boolean {
  const geo = mesh.geometry;
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  const colorAttr = geo.attributes.color as THREE.BufferAttribute | undefined;
  const scorchAttr = geo.attributes.aScorchAcid as THREE.BufferAttribute | undefined;
  if (!posAttr) return false;

  const centerX2D = mesh.position.x / WORLD_SCALE;
  const centerY2D = mesh.position.z / WORLD_SCALE;
  const halfSpan = CHUNK_SIZE * 0.5 + radius2D;
  if (Math.abs(wx - centerX2D) > halfSpan || Math.abs(wy - centerY2D) > halfSpan) {
    return false;
  }

  let modified = false;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = centerX2D + posAttr.getX(i) / WORLD_SCALE;
    const vz = centerY2D + posAttr.getZ(i) / WORLD_SCALE;
    const dist = Math.hypot(vx - wx, vz - wy);
    if (dist < radius2D) {
      const falloff = 1 - dist / radius2D;
      const drop = Math.pow(falloff, 1.35) * depthMeters;
      posAttr.setY(i, posAttr.getY(i) - drop);
      if (colorAttr) {
        const meltMix = clamp(falloff * 0.85, 0, 0.88);
        const r = colorAttr.getX(i);
        const g = colorAttr.getY(i);
        const b = colorAttr.getZ(i);
        colorAttr.setXYZ(
          i,
          r * (1 - meltMix) + 0.16 * meltMix,
          g * (1 - meltMix) + 0.34 * meltMix,
          b * (1 - meltMix) + 0.05 * meltMix
        );
      }
      if (scorchAttr) {
        const prevAcid = scorchAttr.getY(i);
        scorchAttr.setY(i, Math.max(prevAcid, clamp(falloff * 1.15, 0, 1)));
      }
      modified = true;
    }
  }

  if (modified) {
    posAttr.needsUpdate = true;
    if (colorAttr) colorAttr.needsUpdate = true;
    if (scorchAttr) scorchAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return modified;
}

export function bakeTerrainThermalScorch(
  mesh: THREE.Mesh,
  wx: number,
  wy: number,
  radius2D: number,
  intensity = 0.75
): boolean {
  const geo = mesh.geometry;
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  const scorchAttr = geo.attributes.aScorchAcid as THREE.BufferAttribute | undefined;
  if (!posAttr || !scorchAttr) return false;

  const centerX2D = mesh.position.x / WORLD_SCALE;
  const centerY2D = mesh.position.z / WORLD_SCALE;
  const halfSpan = CHUNK_SIZE * 0.5 + radius2D;
  if (Math.abs(wx - centerX2D) > halfSpan || Math.abs(wy - centerY2D) > halfSpan) {
    return false;
  }

  let modified = false;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = centerX2D + posAttr.getX(i) / WORLD_SCALE;
    const vz = centerY2D + posAttr.getZ(i) / WORLD_SCALE;
    const dist = Math.hypot(vx - wx, vz - wy);
    if (dist < radius2D) {
      const falloff = 1 - dist / radius2D;
      const val = clamp(falloff * intensity, 0, 1);
      if (val > scorchAttr.getX(i)) {
        scorchAttr.setX(i, val);
        modified = true;
      }
    }
  }
  if (modified) scorchAttr.needsUpdate = true;
  return modified;
}

const _analytNorm = new THREE.Vector3();

export function buildTerrainChunkMesh(
  cx: number,
  cy: number,
  seed: number,
  material: THREE.MeshStandardMaterial,
  craters: readonly AcidCrater[] = []
): THREE.Mesh {
  const segs = 28;
  const geo = new THREE.PlaneGeometry(CHUNK_METERS, CHUNK_METERS, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const normAttr = geo.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const scorchAcid = new Float32Array(posAttr.count * 2);
  const centerX2D = (cx + 0.5) * CHUNK_SIZE;
  const centerY2D = (cy + 0.5) * CHUNK_SIZE;

  for (let i = 0; i < posAttr.count; i++) {
    const localX = posAttr.getX(i);
    const localZ = posAttr.getZ(i);
    const wx = centerX2D + localX / WORLD_SCALE;
    const wy = centerY2D + localZ / WORLD_SCALE;

    const craterDrop2D = craters.length > 0 ? getCraterOffset2D(wx, wy, craters) : 0;
    const h2d = getTerrainHeight2D(wx, wy, seed) - craterDrop2D;
    const slope = getTerrainSlope2D(wx, wy, seed);
    posAttr.setY(i, h2d * WORLD_SCALE);

    // Analytical continuous normal guarantees zero lighting seams across chunk boundaries
    computeAnalyticalTerrainNormal(wx, wy, seed, craters, _analytNorm);
    normAttr.setXYZ(i, _analytNorm.x, _analytNorm.y, _analytNorm.z);

    const biome = getBiomeAt(wx, wy, seed);
    _tmpColor.copy(BIOME_COLORS[biome]);

    const patchNoise = fbm2D(wx * 0.004, wy * 0.004, seed + 409, 2);
    if (biome === 'canopy' || biome === 'fernglade') {
      _tmpColor.lerp(MOSS_ACCENT_COLOR, clamp((patchNoise - 0.42) * 1.45, 0, 0.58));
    } else if (biome === 'glacier') {
      _tmpColor.lerp(GLACIER_SNOW_COLOR, clamp(patchNoise * 0.8, 0.15, 0.72));
    } else if (biome === 'caldera') {
      scorchAcid[i * 2] = clamp((patchNoise - 0.45) * 1.2, 0, 0.65);
    }

    // Steep slopes show exposed slate/ridge rock
    if (slope > 0.32) {
      const rockMix = clamp((slope - 0.32) * 2.3, 0, 0.9);
      _tmpColor.lerp(RIDGE_ROCK_COLOR, rockMix);
    }

    if (craterDrop2D > 0.5) {
      const meltMix = clamp(craterDrop2D / 22, 0, 0.86);
      _tmpColor.lerp(new THREE.Color('#2d5a12'), meltMix);
      scorchAcid[i * 2 + 1] = clamp(craterDrop2D / 14, 0, 1);
    }

    colors[i * 3] = _tmpColor.r;
    colors[i * 3 + 1] = _tmpColor.g;
    colors[i * 3 + 2] = _tmpColor.b;
  }

  normAttr.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aScorchAcid', new THREE.BufferAttribute(scorchAcid, 2));

  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(centerX2D * WORLD_SCALE, 0, centerY2D * WORLD_SCALE);
  mesh.receiveShadow = true;
  mesh.name = `terrain_${cx}_${cy}`;
  return mesh;
}

function hashChunkClutter(cx: number, cy: number, seed: number): () => number {
  let state = (Math.imul(cx + 1024, 374761393) ^ Math.imul(cy + 1024, 668265263) ^ Math.imul(seed, 1274126177)) >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function applyRootAO(geo: THREE.BufferGeometry, maxY: number, minShade = 0.42): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = clamp(pos.getY(i) / Math.max(0.05, maxY), 0, 1);
    const ao = minShade + (1 - minShade) * Math.pow(t, 0.65);
    cols[i * 3] = ao;
    cols[i * 3 + 1] = ao;
    cols[i * 3 + 2] = ao;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return geo;
}

function createFernGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 7;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.28;
    const isInner = i % 2 === 1;
    const len = isInner ? 0.66 : 0.88;
    const g = new THREE.ConeGeometry(0.145, len, 4);
    g.scale(0.32, 1, 1.38);
    g.translate(0, len * 0.48, 0);
    g.rotateX(isInner ? 0.68 : 1.02);
    g.rotateY(angle);
    g.translate(Math.sin(angle) * 0.12, -0.02, Math.cos(angle) * 0.12);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return applyRootAO(merged || new THREE.ConeGeometry(0.25, 0.5, 5), 0.45, 0.45);
}

function createGrassTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const bladeCount = 7;
  for (let i = 0; i < bladeCount; i++) {
    const ang = (i / bladeCount) * Math.PI * 2 + (i % 3) * 0.24;
    const h = 0.28 + (i % 3) * 0.08;
    const blade = new THREE.ConeGeometry(0.042, h, 3);
    blade.scale(0.45, 1, 1.15);
    blade.translate(0, h * 0.46, 0);
    blade.rotateX(0.26 + (i % 3) * 0.14);
    blade.rotateY(ang);
    blade.translate(Math.sin(ang) * 0.06, -0.02, Math.cos(ang) * 0.06);
    parts.push(blade);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return applyRootAO(merged || new THREE.ConeGeometry(0.12, 0.3, 4), 0.35, 0.36);
}

function createPebbleClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs = [
    { r: 0.24, sx: 1.18, sy: 0.62, sz: 0.94, x: 0, y: 0.04, z: 0, rot: 0.3 },
    { r: 0.14, sx: 1.05, sy: 0.58, sz: 1.12, x: 0.22, y: 0.01, z: 0.12, rot: 1.4 },
    { r: 0.11, sx: 1.12, sy: 0.65, sz: 0.88, x: -0.17, y: 0.0, z: 0.14, rot: 2.3 },
  ];
  for (const sp of specs) {
    const g = new THREE.DodecahedronGeometry(sp.r, 0);
    g.scale(sp.sx, sp.sy, sp.sz);
    g.rotateY(sp.rot);
    g.translate(sp.x, sp.y, sp.z);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return applyRootAO(merged || new THREE.DodecahedronGeometry(0.24, 0), 0.2, 0.55);
}

function createBranchGeometry(): THREE.BufferGeometry {
  const main = new THREE.CylinderGeometry(0.052, 0.092, 1.2, 6);
  main.rotateZ(Math.PI * 0.5);
  main.translate(0, 0.045, 0);

  const fork = new THREE.CylinderGeometry(0.028, 0.05, 0.56, 5);
  fork.rotateZ(Math.PI * 0.36);
  fork.rotateY(0.48);
  fork.translate(0.18, 0.11, 0.12);

  const spur = new THREE.CylinderGeometry(0.02, 0.036, 0.34, 5);
  spur.rotateZ(-Math.PI * 0.38);
  spur.rotateY(-0.52);
  spur.translate(-0.22, 0.08, -0.09);

  const merged = mergeGeometries([main, fork, spur], false);
  main.dispose();
  fork.dispose();
  spur.dispose();
  return merged || new THREE.CylinderGeometry(0.06, 0.09, 1.0, 6);
}

function createPuddleGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(1.0, 18);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 1; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const wobble = 1 + 0.16 * Math.sin(a * 3 + 0.7) + 0.09 * Math.cos(a * 5 - 1.2);
    pos.setX(i, x * wobble);
    pos.setZ(i, z * wobble);
  }
  geo.computeVertexNormals();
  return geo;
}

const _clutterMatrix = new THREE.Matrix4();
const _clutterPos = new THREE.Vector3();
const _clutterQuat = new THREE.Quaternion();
const _clutterScale = new THREE.Vector3();
const _clutterTint = new THREE.Color();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _slopeNormal = new THREE.Vector3();
const _softNormal = new THREE.Vector3();
const _yawQuat = new THREE.Quaternion();

export function buildChunkClutter3D(
  cx: number,
  cy: number,
  seed: number,
  props: readonly WorldProp[],
  groundTextures: GroundDetailTextures,
  foliageTex: THREE.CanvasTexture,
  foliageRoughTex: THREE.CanvasTexture,
  barkTex: THREE.CanvasTexture,
  barkBumpTex: THREE.CanvasTexture,
  rockBumpTex: THREE.CanvasTexture,
  rockRoughTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
  craters: readonly AcidCrater[] = []
): THREE.Group {
  const group = new THREE.Group();
  group.name = `clutter_${cx}_${cy}`;
  const rng = hashChunkClutter(cx, cy, seed);

  const minX = cx * CHUNK_SIZE + 24;
  const minY = cy * CHUNK_SIZE + 24;
  const span = CHUNK_SIZE - 48;

  const isBlockedByProp = (wx: number, wy: number, pad: number): boolean => {
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (Math.hypot(wx - p.x, wy - p.y) < p.radius + pad) {
        return true;
      }
    }
    return false;
  };

  const groundHeightClutterM = (wx: number, wy: number): number => {
    const base = getTerrainHeight2D(wx, wy, seed);
    const drop = craters.length > 0 ? getCraterOffset2D(wx, wy, craters) : 0;
    return (base - drop) * WORLD_SCALE;
  };

  // 1. Instanced Grass & Velvet Moss Tufts (56 per chunk on fertile Canopy / Fern Glade soil)
  const tuftMax = 56;
  const tuftGeo = createGrassTuftGeometry();
  const tuftMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: foliageTex,
    roughnessMap: foliageRoughTex,
    roughness: 0.78,
    metalness: 0.02,
    vertexColors: true,
  });
  const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftMax);
  tuftInst.receiveShadow = true;
  tuftInst.castShadow = !isSoftwareGl;
  let tuftCount = 0;

  for (let attempt = 0; attempt < 115 && tuftCount < tuftMax; attempt++) {
    const wx = minX + rng() * span;
    const wy = minY + rng() * span;
    if (Math.hypot(wx, wy) < 62) continue;
    const biome = getBiomeAt(wx, wy, seed);
    if (biome === 'glacier') continue;
    if ((biome === 'caldera' || biome === 'ruins') && rng() < 0.65) continue;
    const slope = getTerrainSlope2D(wx, wy, seed);
    if (slope > 0.36) continue;
    if (isBlockedByProp(wx, wy, 14)) continue;

    computeAnalyticalTerrainNormal(wx, wy, seed, craters, _slopeNormal);
    _softNormal.copy(_upAxis).lerp(_slopeNormal, 0.38).normalize();
    const hM = groundHeightClutterM(wx, wy);
    const s = 0.8 + rng() * 0.52;
    _clutterPos.set(wx * WORLD_SCALE, hM - 0.02, wy * WORLD_SCALE);
    _yawQuat.setFromAxisAngle(_upAxis, rng() * Math.PI * 2);
    _clutterQuat.setFromUnitVectors(_upAxis, _softNormal).multiply(_yawQuat);
    _clutterScale.set(s, s * (0.78 + rng() * 0.42), s);
    _clutterMatrix.compose(_clutterPos, _clutterQuat, _clutterScale);
    tuftInst.setMatrixAt(tuftCount, _clutterMatrix);

    if (biome === 'caldera') {
      _clutterTint.setHex(0x697034).offsetHSL((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.08);
    } else if (biome === 'ruins') {
      _clutterTint.setHex(0x3a6e4c).offsetHSL((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.08);
    } else {
      _clutterTint.setHex(0x38884c).offsetHSL((rng() - 0.5) * 0.05, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.1);
    }
    tuftInst.setColorAt(tuftCount, _clutterTint);
    tuftCount++;
  }
  tuftInst.count = tuftCount;
  tuftInst.instanceMatrix.needsUpdate = true;
  if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
  tuftInst.computeBoundingSphere();
  if (tuftCount > 0) group.add(tuftInst);
  else {
    tuftGeo.dispose();
    tuftMat.dispose();
  }

  // 2. Instanced Ferns (44 per chunk)
  const fernMax = 44;
  const fernGeo = createFernGeometry();
  const fernMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: foliageTex,
    roughnessMap: foliageRoughTex,
    roughness: 0.74,
    metalness: 0.02,
    vertexColors: true,
  });
  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernMax);
  fernInst.receiveShadow = true;
  fernInst.castShadow = !isSoftwareGl;
  let fernCount = 0;

  for (let attempt = 0; attempt < 96 && fernCount < fernMax; attempt++) {
    const wx = minX + rng() * span;
    const wy = minY + rng() * span;
    if (Math.hypot(wx, wy) < 68) continue;
    const biome = getBiomeAt(wx, wy, seed);
    if (biome === 'glacier' && rng() < 0.82) continue;
    const slope = getTerrainSlope2D(wx, wy, seed);
    if (slope > 0.44) continue;
    if (isBlockedByProp(wx, wy, 20)) continue;

    computeAnalyticalTerrainNormal(wx, wy, seed, craters, _slopeNormal);
    _softNormal.copy(_upAxis).lerp(_slopeNormal, 0.34).normalize();
    const hM = groundHeightClutterM(wx, wy);
    const s = 0.8 + rng() * 0.44;
    _clutterPos.set(wx * WORLD_SCALE, hM - 0.03, wy * WORLD_SCALE);
    _yawQuat.setFromAxisAngle(_upAxis, rng() * Math.PI * 2);
    _clutterQuat.setFromUnitVectors(_upAxis, _softNormal).multiply(_yawQuat);
    _clutterScale.set(s, s * (0.85 + rng() * 0.3), s);
    _clutterMatrix.compose(_clutterPos, _clutterQuat, _clutterScale);
    fernInst.setMatrixAt(fernCount, _clutterMatrix);

    if (biome === 'caldera') {
      _clutterTint.setHex(0x4c6b32).offsetHSL((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.08);
    } else if (biome === 'ruins') {
      _clutterTint.setHex(0x2f6a47).offsetHSL((rng() - 0.5) * 0.03, 0, (rng() - 0.5) * 0.08);
    } else {
      _clutterTint.setHex(0x2d7c45).offsetHSL((rng() - 0.5) * 0.04, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.1);
    }
    fernInst.setColorAt(fernCount, _clutterTint);
    fernCount++;
  }
  fernInst.count = fernCount;
  fernInst.instanceMatrix.needsUpdate = true;
  if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
  fernInst.computeBoundingSphere();
  if (fernCount > 0) group.add(fernInst);
  else {
    fernGeo.dispose();
    fernMat.dispose();
  }

  // 3. Instanced Multi-Stone Pebble & Craggy Scree Clusters (34 per chunk, slope-aware)
  const rockMax = 34;
  const rockGeo = createPebbleClusterGeometry();
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    bumpMap: rockBumpTex,
    bumpScale: 0.05,
    roughnessMap: rockRoughTex,
    roughness: 0.9,
    metalness: 0.05,
    vertexColors: true,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockMax);
  rockInst.receiveShadow = true;
  rockInst.castShadow = !isSoftwareGl;
  let rockCount = 0;

  for (let attempt = 0; attempt < 82 && rockCount < rockMax; attempt++) {
    const wx = minX + rng() * span;
    const wy = minY + rng() * span;
    const slope = getTerrainSlope2D(wx, wy, seed);
    // Favor steeper rocky slopes/ridges for denser scree, keep light pebbles on flat dirt
    if (slope < 0.16 && rng() < 0.55) continue;
    if (isBlockedByProp(wx, wy, 16)) continue;

    computeAnalyticalTerrainNormal(wx, wy, seed, craters, _slopeNormal);
    const hM = groundHeightClutterM(wx, wy);
    const slopeBoost = slope > 0.28 ? 1.25 : 0.95;
    const s = (0.72 + rng() * 0.52) * slopeBoost;
    _clutterPos.set(wx * WORLD_SCALE, hM - 0.025 * s, wy * WORLD_SCALE);
    _yawQuat.setFromAxisAngle(_upAxis, rng() * Math.PI * 2);
    _clutterQuat.setFromUnitVectors(_upAxis, _slopeNormal).multiply(_yawQuat);
    _clutterScale.set(s * (0.9 + rng() * 0.35), s * (0.65 + rng() * 0.3), s * (0.9 + rng() * 0.3));
    _clutterMatrix.compose(_clutterPos, _clutterQuat, _clutterScale);
    rockInst.setMatrixAt(rockCount, _clutterMatrix);

    const biome = getBiomeAt(wx, wy, seed);
    if (biome === 'glacier') {
      _clutterTint.setHex(0x6d8e9d).offsetHSL(0, 0, (rng() - 0.5) * 0.1);
    } else if (biome === 'caldera') {
      _clutterTint.setHex(0x473936).offsetHSL(0, 0, (rng() - 0.5) * 0.08);
    } else if (slope > 0.3) {
      _clutterTint.setHex(0x5b666d).offsetHSL(0, 0, (rng() - 0.5) * 0.1);
    } else {
      _clutterTint.setHex(0x4c5f53).offsetHSL(0, 0, (rng() - 0.5) * 0.1);
    }
    rockInst.setColorAt(rockCount, _clutterTint);
    rockCount++;
  }
  rockInst.count = rockCount;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  if (rockCount > 0) group.add(rockInst);
  else {
    rockGeo.dispose();
    rockMat.dispose();
  }

  // 4. Instanced Fallen Branches & Twigs (20 per chunk)
  const branchMax = 20;
  const branchGeo = createBranchGeometry();
  const branchMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: barkTex,
    bumpMap: barkBumpTex,
    bumpScale: 0.04,
    roughness: 0.9,
    metalness: 0.03,
  });
  const branchInst = new THREE.InstancedMesh(branchGeo, branchMat, branchMax);
  branchInst.receiveShadow = true;
  branchInst.castShadow = !isSoftwareGl;
  let branchCount = 0;

  for (let attempt = 0; attempt < 50 && branchCount < branchMax; attempt++) {
    const wx = minX + rng() * span;
    const wy = minY + rng() * span;
    if (Math.hypot(wx, wy) < 64) continue;
    const biome = getBiomeAt(wx, wy, seed);
    if (biome === 'glacier' && rng() < 0.72) continue;
    const slope = getTerrainSlope2D(wx, wy, seed);
    if (slope > 0.34) continue;
    if (isBlockedByProp(wx, wy, 18)) continue;

    computeAnalyticalTerrainNormal(wx, wy, seed, craters, _slopeNormal);
    const hM = groundHeightClutterM(wx, wy);
    const s = 0.75 + rng() * 0.42;
    _clutterPos.set(wx * WORLD_SCALE, hM + 0.01, wy * WORLD_SCALE);
    _yawQuat.setFromAxisAngle(_upAxis, rng() * Math.PI * 2);
    _clutterQuat.setFromUnitVectors(_upAxis, _slopeNormal).multiply(_yawQuat);
    _clutterScale.set(s, s, s);
    _clutterMatrix.compose(_clutterPos, _clutterQuat, _clutterScale);
    branchInst.setMatrixAt(branchCount, _clutterMatrix);

    _clutterTint.setHex(0x8a6b51).offsetHSL(0, 0, (rng() - 0.5) * 0.12);
    branchInst.setColorAt(branchCount, _clutterTint);
    branchCount++;
  }
  branchInst.count = branchCount;
  branchInst.instanceMatrix.needsUpdate = true;
  if (branchInst.instanceColor) branchInst.instanceColor.needsUpdate = true;
  branchInst.computeBoundingSphere();
  if (branchCount > 0) group.add(branchInst);
  else {
    branchGeo.dispose();
    branchMat.dispose();
  }

  // 5. Instanced Wet Jungle Water Puddles (6 per chunk on flat hollows)
  const puddleMax = 6;
  const puddleGeo = createPuddleGeometry();
  const puddleMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: groundTextures.puddleMap,
    bumpMap: groundTextures.puddleBumpMap,
    bumpScale: 0.018,
    roughnessMap: groundTextures.puddleRoughnessMap,
    roughness: 0.14,
    metalness: 0.16,
    transparent: true,
    opacity: 0.76,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const puddleInst = new THREE.InstancedMesh(puddleGeo, puddleMat, puddleMax);
  puddleInst.receiveShadow = true;
  let puddleCount = 0;

  for (let attempt = 0; attempt < 30 && puddleCount < puddleMax; attempt++) {
    const wx = minX + rng() * span;
    const wy = minY + rng() * span;
    if (Math.hypot(wx, wy) < 130) continue;
    const biome = getBiomeAt(wx, wy, seed);
    if (biome === 'glacier') continue;
    const slope = getTerrainSlope2D(wx, wy, seed);
    if (slope > 0.11) continue;
    if (isBlockedByProp(wx, wy, 48)) continue;

    const hM = groundHeightClutterM(wx, wy);
    const s = 1.25 + rng() * 1.15;
    _clutterPos.set(wx * WORLD_SCALE, hM + 0.025, wy * WORLD_SCALE);
    _yawQuat.setFromAxisAngle(_upAxis, rng() * Math.PI * 2);
    _clutterScale.set(s, 1, s * (0.75 + rng() * 0.4));
    _clutterMatrix.compose(_clutterPos, _yawQuat, _clutterScale);
    puddleInst.setMatrixAt(puddleCount, _clutterMatrix);

    _clutterTint.setHex(biome === 'caldera' ? 0x6f9436 : 0x528f7d);
    puddleInst.setColorAt(puddleCount, _clutterTint);
    puddleCount++;
  }
  puddleInst.count = puddleCount;
  puddleInst.instanceMatrix.needsUpdate = true;
  if (puddleInst.instanceColor) puddleInst.instanceColor.needsUpdate = true;
  puddleInst.computeBoundingSphere();
  if (puddleCount > 0) group.add(puddleInst);
  else {
    puddleGeo.dispose();
    puddleMat.dispose();
  }

  return group;
}
