import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHUNK_SIZE, clamp } from './rules';
import { BiomeId, WorldProp } from './types';
import { fbm2D, getBiomeAt } from './worldGen';

export const WORLD_SCALE = 0.05; // 20 game units = 1 Three.js meter
export const CHUNK_METERS = CHUNK_SIZE * WORLD_SCALE; // 36 meters

const BIOME_COLORS: Record<BiomeId, THREE.Color> = {
  canopy: new THREE.Color('#234931'),
  fernglade: new THREE.Color('#2f5e39'),
  ruins: new THREE.Color('#39443e'),
  caldera: new THREE.Color('#342826'),
  glacier: new THREE.Color('#476e7f'),
};

const RIDGE_ROCK_COLOR = new THREE.Color('#47555e');
const GLACIER_SNOW_COLOR = new THREE.Color('#8ec5d9');
const MOSS_ACCENT_COLOR = new THREE.Color('#386942');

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
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  puddleMap: THREE.CanvasTexture;
  puddleBumpMap: THREE.CanvasTexture;
  puddleRoughnessMap: THREE.CanvasTexture;
  dispose: () => void;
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

export function createGroundDetailTextures(maxAnisotropy = 4): GroundDetailTextures {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const size = 256;

  // Albedo map (SRGB): rich damp soil, humus flecks, moss wisps, root streaks
  const map = makeCanvasTex(size, true, aniso, 6, (ctx, w, h) => {
    ctx.fillStyle = '#c8d4c9';
    ctx.fillRect(0, 0, w, h);

    // Damp muddy patches
    for (let i = 0; i < 48; i++) {
      const x = (i * 89 + 17) % w;
      const y = (i * 149 + 31) % h;
      const r = 14 + (i % 22);
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(42,58,44,0.28)' : 'rgba(65,52,36,0.24)');
      g.addColorStop(1, 'rgba(65,52,36,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Organic leaf litter & pebble speckles
    for (let i = 0; i < 720; i++) {
      const x = (i * 73) % w;
      const y = (i * 139) % h;
      const r = 1.5 + (i % 4);
      ctx.fillStyle =
        i % 4 === 0
          ? 'rgba(235,245,232,0.14)'
          : i % 3 === 0
            ? 'rgba(54,82,48,0.22)'
            : 'rgba(24,36,24,0.22)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine root / grass-blade micro-streaks
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 160; i++) {
      const x = (i * 47) % w;
      const y = (i * 91) % h;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(24,42,28,0.18)' : 'rgba(92,115,82,0.16)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((i % 11) - 5), y + 6 + (i % 5));
      ctx.stroke();
    }
  });

  // Linear Bump Map (NoColorSpace): matching soil micro-relief, craters, root ridges
  const bumpMap = makeCanvasTex(size, false, aniso, 6, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 48; i++) {
      const x = (i * 89 + 17) % w;
      const y = (i * 149 + 31) % h;
      const r = 14 + (i % 22);
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      // Damp depressions sit slightly recessed
      g.addColorStop(0, 'rgba(70,70,70,0.45)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 720; i++) {
      const x = (i * 73) % w;
      const y = (i * 139) % h;
      const r = 1.5 + (i % 4);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(210,210,210,0.28)' : 'rgba(58,58,58,0.26)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.lineWidth = 1.6;
    for (let i = 0; i < 160; i++) {
      const x = (i * 47) % w;
      const y = (i * 91) % h;
      ctx.strokeStyle = 'rgba(215,215,215,0.22)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((i % 11) - 5), y + 6 + (i % 5));
      ctx.stroke();
    }
  });

  // Linear Roughness Map (NoColorSpace): dark = wet glossy mud (~0.28), light = matte dry soil/litter (~0.92)
  const roughnessMap = makeCanvasTex(size, false, aniso, 6, (ctx, w, h) => {
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 48; i++) {
      const x = (i * 89 + 17) % w;
      const y = (i * 149 + 31) % h;
      const r = 14 + (i % 22);
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(65,65,65,0.72)');
      g.addColorStop(1, 'rgba(220,220,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 420; i++) {
      const x = (i * 73) % w;
      const y = (i * 139) % h;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(248,248,248,0.35)' : 'rgba(130,130,130,0.25)';
      ctx.beginPath();
      ctx.arc(x, y, 2 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Water / Acid Puddle Albedo (SRGB)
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

  // Water Puddle Ripples Bump Map (Linear)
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

  // Water Puddle Roughness Map (Linear): glossy center, slightly muddied shoreline rim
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
    bumpMap,
    roughnessMap,
    puddleMap,
    puddleBumpMap,
    puddleRoughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
      puddleMap.dispose();
      puddleBumpMap.dispose();
      puddleRoughnessMap.dispose();
    },
  };
}

export function createGroundDetailTexture(): THREE.CanvasTexture {
  return createGroundDetailTextures(4).map;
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
        // Acid-scarred emerald/caustic crater tint
        colorAttr.setXYZ(
          i,
          r * (1 - meltMix) + 0.16 * meltMix,
          g * (1 - meltMix) + 0.34 * meltMix,
          b * (1 - meltMix) + 0.05 * meltMix
        );
      }
      modified = true;
    }
  }

  if (modified) {
    posAttr.needsUpdate = true;
    if (colorAttr) colorAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return modified;
}

export function buildTerrainChunkMesh(
  cx: number,
  cy: number,
  seed: number,
  material: THREE.MeshStandardMaterial,
  craters: readonly AcidCrater[] = []
): THREE.Mesh {
  const segs = 22;
  const geo = new THREE.PlaneGeometry(CHUNK_METERS, CHUNK_METERS, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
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

    const biome = getBiomeAt(wx, wy, seed);
    _tmpColor.copy(BIOME_COLORS[biome]);

    const patchNoise = fbm2D(wx * 0.004, wy * 0.004, seed + 409, 2);
    if (biome === 'canopy' || biome === 'fernglade') {
      _tmpColor.lerp(MOSS_ACCENT_COLOR, clamp((patchNoise - 0.45) * 1.4, 0, 0.55));
    } else if (biome === 'glacier') {
      _tmpColor.lerp(GLACIER_SNOW_COLOR, clamp(patchNoise * 0.8, 0.15, 0.72));
    }

    // Steep slopes show exposed slate/ridge rock
    if (slope > 0.34) {
      const rockMix = clamp((slope - 0.34) * 2.2, 0, 0.88);
      _tmpColor.lerp(RIDGE_ROCK_COLOR, rockMix);
    }

    if (craterDrop2D > 0.5) {
      const meltMix = clamp(craterDrop2D / 24, 0, 0.82);
      _tmpColor.lerp(new THREE.Color('#2d5a12'), meltMix);
    }

    colors[i * 3] = _tmpColor.r;
    colors[i * 3 + 1] = _tmpColor.g;
    colors[i * 3 + 2] = _tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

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

function createFernGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 5;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + 0.2;
    const g = new THREE.ConeGeometry(0.14, 0.82, 4);
    g.scale(0.32, 1, 1.35);
    g.translate(0, 0.4, 0);
    g.rotateX(0.95);
    g.rotateY(angle);
    g.translate(Math.sin(angle) * 0.14, 0.04, Math.cos(angle) * 0.14);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged || new THREE.ConeGeometry(0.25, 0.5, 5);
}

function createBranchGeometry(): THREE.BufferGeometry {
  const main = new THREE.CylinderGeometry(0.055, 0.095, 1.15, 6);
  main.rotateZ(Math.PI * 0.5);
  main.translate(0, 0.07, 0);

  const fork = new THREE.CylinderGeometry(0.032, 0.052, 0.52, 5);
  fork.rotateZ(Math.PI * 0.34);
  fork.rotateY(0.45);
  fork.translate(0.18, 0.14, 0.12);

  const merged = mergeGeometries([main, fork], false);
  main.dispose();
  fork.dispose();
  return merged || new THREE.CylinderGeometry(0.06, 0.09, 1.0, 6);
}

function createPuddleGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(1.0, 16);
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
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  group.name = `clutter_${cx}_${cy}`;
  const rng = hashChunkClutter(cx, cy, seed);

  const minX = cx * CHUNK_SIZE + 28;
  const minY = cy * CHUNK_SIZE + 28;
  const span = CHUNK_SIZE - 56;

  const isBlockedByProp = (wx: number, wy: number, pad: number): boolean => {
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (Math.hypot(wx - p.x, wy - p.y) < p.radius + pad) {
        return true;
      }
    }
    return false;
  };

  // 1. Instanced Ferns (40 per chunk)
  const fernMax = 40;
  const fernGeo = createFernGeometry();
  const fernMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: foliageTex,
    roughnessMap: foliageRoughTex,
    roughness: 0.74,
    metalness: 0.02,
  });
  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernMax);
  fernInst.receiveShadow = true;
  fernInst.castShadow = !isSoftwareGl;
  let fernCount = 0;

  for (let attempt = 0; attempt < 90 && fernCount < fernMax; attempt++) {
    const wx = minX + rng() * span;
    const wy = minY + rng() * span;
    const biome = getBiomeAt(wx, wy, seed);
    if (biome === 'glacier' && rng() < 0.78) continue;
    const slope = getTerrainSlope2D(wx, wy, seed);
    if (slope > 0.45) continue;
    if (isBlockedByProp(wx, wy, 22)) continue;

    const hM = getTerrainHeightMeters(wx, wy, seed);
    const s = 0.8 + rng() * 0.42; // ±20% scale variation
    _clutterPos.set(wx * WORLD_SCALE, hM - 0.02, wy * WORLD_SCALE);
    _clutterQuat.setFromAxisAngle(_upAxis, rng() * Math.PI * 2);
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

  // 2. Instanced Small Mossy Rocks (26 per chunk)
  const rockMax = 26;
  const rockGeo = new THREE.DodecahedronGeometry(0.28, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    bumpMap: rockBumpTex,
    bumpScale: 0.05,
    roughnessMap: rockRoughTex,
    roughness: 0.9,
    metalness: 0.05,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockMax);
  rockInst.receiveShadow = true;
  rockInst.castShadow = !isSoftwareGl;
  let rockCount = 0;

  for (let attempt = 0; attempt < 60 && rockCount < rockMax; attempt++) {
    const wx = minX + rng() * span;
    const wy = minY + rng() * span;
    if (isBlockedByProp(wx, wy, 18)) continue;
    const hM = getTerrainHeightMeters(wx, wy, seed);
    const s = 0.78 + rng() * 0.45;
    _clutterPos.set(wx * WORLD_SCALE, hM + 0.04 * s, wy * WORLD_SCALE);
    _clutterQuat.setFromEuler(new THREE.Euler(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5));
    _clutterScale.set(s * (0.9 + rng() * 0.35), s * (0.55 + rng() * 0.28), s * (0.9 + rng() * 0.3));
    _clutterMatrix.compose(_clutterPos, _clutterQuat, _clutterScale);
    rockInst.setMatrixAt(rockCount, _clutterMatrix);

    const biome = getBiomeAt(wx, wy, seed);
    if (biome === 'glacier') {
      _clutterTint.setHex(0x6d8e9d).offsetHSL(0, 0, (rng() - 0.5) * 0.1);
    } else if (biome === 'caldera') {
      _clutterTint.setHex(0x473936).offsetHSL(0, 0, (rng() - 0.5) * 0.08);
    } else {
      _clutterTint.setHex(0x52645a).offsetHSL(0, 0, (rng() - 0.5) * 0.1);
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

  // 3. Instanced Fallen Branches (16 per chunk)
  const branchMax = 16;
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

  for (let attempt = 0; attempt < 40 && branchCount < branchMax; attempt++) {
    const wx = minX + rng() * span;
    const wy = minY + rng() * span;
    const biome = getBiomeAt(wx, wy, seed);
    if (biome === 'glacier' && rng() < 0.7) continue;
    const slope = getTerrainSlope2D(wx, wy, seed);
    if (slope > 0.36) continue;
    if (isBlockedByProp(wx, wy, 20)) continue;

    const eps = 10;
    const hx1 = getTerrainHeight2D(wx + eps, wy, seed);
    const hx0 = getTerrainHeight2D(wx - eps, wy, seed);
    const hy1 = getTerrainHeight2D(wx, wy + eps, seed);
    const hy0 = getTerrainHeight2D(wx, wy - eps, seed);
    _slopeNormal.set((hx0 - hx1) * WORLD_SCALE, (2 * eps) * WORLD_SCALE, (hy0 - hy1) * WORLD_SCALE).normalize();

    const hM = getTerrainHeightMeters(wx, wy, seed);
    const s = 0.8 + rng() * 0.38;
    _clutterPos.set(wx * WORLD_SCALE, hM + 0.02, wy * WORLD_SCALE);
    const yawQuat = new THREE.Quaternion().setFromAxisAngle(_upAxis, rng() * Math.PI * 2);
    _clutterQuat.setFromUnitVectors(_upAxis, _slopeNormal).multiply(yawQuat);
    _clutterScale.set(s, s, s);
    _clutterMatrix.compose(_clutterPos, _clutterQuat, _clutterScale);
    branchInst.setMatrixAt(branchCount, _clutterMatrix);

    _clutterTint.setHex(0x8c6d53).offsetHSL(0, 0, (rng() - 0.5) * 0.12);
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

  // 4. Instanced Wet Jungle Water Puddles (6 per chunk on flat ground)
  const puddleMax = 6;
  const puddleGeo = createPuddleGeometry();
  const puddleMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: groundTextures.puddleMap,
    bumpMap: groundTextures.puddleBumpMap,
    bumpScale: 0.015,
    roughnessMap: groundTextures.puddleRoughnessMap,
    roughness: 0.14,
    metalness: 0.14,
    transparent: true,
    opacity: 0.74,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const puddleInst = new THREE.InstancedMesh(puddleGeo, puddleMat, puddleMax);
  puddleInst.receiveShadow = true;
  let puddleCount = 0;

  for (let attempt = 0; attempt < 28 && puddleCount < puddleMax; attempt++) {
    const wx = minX + rng() * span;
    const wy = minY + rng() * span;
    if (Math.hypot(wx, wy) < 130) continue; // Keep exact spawn point dry
    const biome = getBiomeAt(wx, wy, seed);
    if (biome === 'glacier') continue;
    const slope = getTerrainSlope2D(wx, wy, seed);
    if (slope > 0.13) continue;
    if (isBlockedByProp(wx, wy, 48)) continue;

    const hM = getTerrainHeightMeters(wx, wy, seed);
    const s = 1.25 + rng() * 1.15;
    _clutterPos.set(wx * WORLD_SCALE, hM + 0.035, wy * WORLD_SCALE);
    _clutterQuat.setFromAxisAngle(_upAxis, rng() * Math.PI * 2);
    _clutterScale.set(s, 1, s * (0.75 + rng() * 0.4));
    _clutterMatrix.compose(_clutterPos, _clutterQuat, _clutterScale);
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
