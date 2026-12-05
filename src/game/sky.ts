import * as THREE from 'three';
import { CHUNK_SIZE, SPAWN_SAFE_RADIUS, clamp, lerp } from './rules';
import { GroundDetailTextures, WORLD_SCALE, getTerrainHeight2D } from './terrain3d';
import { PickupItem, WorldProp } from './types';
import { createSeededRng } from './worldGen';

export const HIGH_CANOPY_THRESHOLD = 115; // sim units (~5.75m) above surface
export const SKY_LEDGES_THRESHOLD = 285; // sim units (~14.25m) above surface

export interface SkyPlatform {
  id: number;
  kind: 'canopy_plateau' | 'sky_ledge';
  x: number;
  y: number;
  radius: number;
  deckZ2D: number;
  thickness2D: number;
  seed: number;
  hasRootTrunk: boolean;
}

export interface SkyBridge {
  id: number;
  ax: number;
  ay: number;
  az2D: number;
  bx: number;
  by: number;
  bz2D: number;
  halfWidth: number;
  kind: 'root_ramp' | 'rock_span';
}

export interface SkyUpdraft {
  id: number;
  x: number;
  y: number;
  radius: number;
  baseZ2D: number;
  topZ2D: number;
  strength: number;
}

export interface SkyChunkData {
  key: string;
  cx: number;
  cy: number;
  platforms: SkyPlatform[];
  bridges: SkyBridge[];
  updrafts: SkyUpdraft[];
  props: WorldProp[];
  pickups: PickupItem[];
}

export interface SkySupportSample {
  supported: boolean;
  deckZ2D: number;
  kind: 'canopy_plateau' | 'sky_ledge' | 'bridge' | null;
  platform: SkyPlatform | null;
}

export function getHighAltitudeZone(heightAboveSurface2D: number): 'surface' | 'high_canopy' | 'sky_ledges' {
  if (heightAboveSurface2D >= SKY_LEDGES_THRESHOLD) return 'sky_ledges';
  if (heightAboveSurface2D >= HIGH_CANOPY_THRESHOLD) return 'high_canopy';
  return 'surface';
}

export function getPlatformDeckZAt(platform: SkyPlatform, wx: number, wy: number): number {
  const dist = Math.hypot(wx - platform.x, wy - platform.y);
  const rNorm = clamp(dist / Math.max(1, platform.radius), 0, 1);
  // Gentle domed crown (+7 sim units in middle) so plateaus look sculpted yet walkable
  return platform.deckZ2D + (1 - rNorm * rNorm) * 7;
}

export function sampleSkySupportAt(
  wx: number,
  wy: number,
  refFootZ2D: number,
  skyChunks: readonly SkyChunkData[],
  stepTolerance = 26
): SkySupportSample {
  let supported = false;
  let bestZ = -Infinity;
  let bestKind: SkySupportSample['kind'] = null;
  let bestPlatform: SkyPlatform | null = null;

  for (let c = 0; c < skyChunks.length; c++) {
    const ch = skyChunks[c];
    for (let i = 0; i < ch.platforms.length; i++) {
      const plat = ch.platforms[i];
      const d = Math.hypot(wx - plat.x, wy - plat.y);
      if (d <= plat.radius) {
        const deckZ = getPlatformDeckZAt(plat, wx, wy);
        if (deckZ <= refFootZ2D + stepTolerance && deckZ > bestZ) {
          supported = true;
          bestZ = deckZ;
          bestKind = plat.kind;
          bestPlatform = plat;
        }
      }
    }

    for (let i = 0; i < ch.bridges.length; i++) {
      const br = ch.bridges[i];
      const vx = br.bx - br.ax;
      const vy = br.by - br.ay;
      const lenSq = vx * vx + vy * vy;
      if (lenSq < 1e-4) continue;
      const t = clamp(((wx - br.ax) * vx + (wy - br.ay) * vy) / lenSq, 0, 1);
      const px = br.ax + vx * t;
      const py = br.ay + vy * t;
      const perp = Math.hypot(wx - px, wy - py);
      if (perp <= br.halfWidth + 4) {
        const deckZ = lerp(br.az2D, br.bz2D, t);
        if (deckZ <= refFootZ2D + stepTolerance && deckZ > bestZ) {
          supported = true;
          bestZ = deckZ;
          bestKind = 'bridge';
          bestPlatform = null;
        }
      }
    }
  }

  return {
    supported,
    deckZ2D: supported ? bestZ : 0,
    kind: bestKind,
    platform: bestPlatform,
  };
}

export function sampleSkyUpdraftAt(
  wx: number,
  wy: number,
  footZ2D: number,
  skyChunks: readonly SkyChunkData[]
): SkyUpdraft | null {
  for (let c = 0; c < skyChunks.length; c++) {
    const updrafts = skyChunks[c].updrafts;
    for (let i = 0; i < updrafts.length; i++) {
      const u = updrafts[i];
      const d = Math.hypot(wx - u.x, wy - u.y);
      if (d <= u.radius && footZ2D >= u.baseZ2D - 32 && footZ2D <= u.topZ2D + 24) {
        return u;
      }
    }
  }
  return null;
}

export function isUnderSkyOverhang(
  wx: number,
  wy: number,
  footZ2D: number,
  skyChunks: readonly SkyChunkData[]
): boolean {
  for (let c = 0; c < skyChunks.length; c++) {
    const props = skyChunks[c].props;
    for (let i = 0; i < props.length; i++) {
      const pr = props[i];
      if (pr.kind !== 'sky_overhang') continue;
      const d = Math.hypot(wx - pr.x, wy - pr.y);
      if (d <= pr.radius + 32 && Math.abs((pr.altZ2D ?? footZ2D) - footZ2D) <= 95) {
        return true;
      }
    }
  }
  return false;
}

export function getSkyPlatformNestBounds(
  wx: number,
  wy: number,
  footZ2D: number,
  skyChunks: readonly SkyChunkData[]
): SkyPlatform | null {
  for (let c = 0; c < skyChunks.length; c++) {
    const plats = skyChunks[c].platforms;
    for (let i = 0; i < plats.length; i++) {
      const p = plats[i];
      const d = Math.hypot(wx - p.x, wy - p.y);
      if (d <= p.radius - 45 && Math.abs(footZ2D - p.deckZ2D) <= 44) {
        return p;
      }
    }
  }
  return null;
}

export function generateSkyChunk(
  cx: number,
  cy: number,
  seed: number,
  nextId: () => number
): SkyChunkData {
  const chunkSeed = ((cx * 6291469) ^ (cy * 3145739) ^ (seed * 8191)) | 0;
  const rng = createSeededRng(chunkSeed);
  const key = `${cx},${cy}`;
  const platforms: SkyPlatform[] = [];
  const bridges: SkyBridge[] = [];
  const updrafts: SkyUpdraft[] = [];
  const props: WorldProp[] = [];
  const pickups: PickupItem[] = [];

  if (cx === 0 && cy === 0) {
    // Guaranteed accessible starter Canopy Plateau + walkable spiral root ramp + Sky Ledge + Thermal Updrafts
    const platSurfZ = getTerrainHeight2D(280, 220, seed);
    const canopyPlat: SkyPlatform = {
      id: nextId(),
      kind: 'canopy_plateau',
      x: 280,
      y: 220,
      radius: 132,
      deckZ2D: platSurfZ + 188,
      thickness2D: 42,
      seed: seed + 101,
      hasRootTrunk: true,
    };
    platforms.push(canopyPlat);

    // Two-segment accessible root ramp curving gently down to clear ground outside spawn clearing
    const rampBaseX = 128;
    const rampBaseY = 92;
    const rampBaseZ = getTerrainHeight2D(rampBaseX, rampBaseY, seed) - 2;
    const midX = 185;
    const midY = 185;
    const midZ = rampBaseZ + 96;
    const edgeA = Math.atan2(midY - canopyPlat.y, midX - canopyPlat.x);
    const platEdgeX = canopyPlat.x + Math.cos(edgeA) * (canopyPlat.radius - 8);
    const platEdgeY = canopyPlat.y + Math.sin(edgeA) * (canopyPlat.radius - 8);

    bridges.push(
      {
        id: nextId(),
        ax: rampBaseX,
        ay: rampBaseY,
        az2D: rampBaseZ,
        bx: midX,
        by: midY,
        bz2D: midZ,
        halfWidth: 34,
        kind: 'root_ramp',
      },
      {
        id: nextId(),
        ax: midX,
        ay: midY,
        az2D: midZ,
        bx: platEdgeX,
        by: platEdgeY,
        bz2D: getPlatformDeckZAt(canopyPlat, platEdgeX, platEdgeY),
        halfWidth: 34,
        kind: 'root_ramp',
      }
    );

    // Higher Sky Ledge connected via stone bridge and rising updraft
    const ledgeSurfZ = getTerrainHeight2D(490, 390, seed);
    const skyLedge: SkyPlatform = {
      id: nextId(),
      kind: 'sky_ledge',
      x: 490,
      y: 390,
      radius: 124,
      deckZ2D: ledgeSurfZ + 348,
      thickness2D: 54,
      seed: seed + 202,
      hasRootTrunk: false,
    };
    platforms.push(skyLedge);

    const spanAngle = Math.atan2(skyLedge.y - canopyPlat.y, skyLedge.x - canopyPlat.x);
    const spanAx = canopyPlat.x + Math.cos(spanAngle) * (canopyPlat.radius - 10);
    const spanAy = canopyPlat.y + Math.sin(spanAngle) * (canopyPlat.radius - 10);
    const spanBx = skyLedge.x - Math.cos(spanAngle) * (skyLedge.radius - 10);
    const spanBy = skyLedge.y - Math.sin(spanAngle) * (skyLedge.radius - 10);
    bridges.push({
      id: nextId(),
      ax: spanAx,
      ay: spanAy,
      az2D: getPlatformDeckZAt(canopyPlat, spanAx, spanAy),
      bx: spanBx,
      by: spanBy,
      bz2D: getPlatformDeckZAt(skyLedge, spanBx, spanBy),
      halfWidth: 30,
      kind: 'rock_span',
    });

    // Thermal Updraft vents near starter plateau & sky ledge
    const u1Surf = getTerrainHeight2D(195, 330, seed);
    updrafts.push({
      id: nextId(),
      x: 195,
      y: 330,
      radius: 44,
      baseZ2D: u1Surf - 6,
      topZ2D: canopyPlat.deckZ2D + 55,
      strength: 340,
    });
    const u2Surf = getTerrainHeight2D(390, 455, seed);
    updrafts.push({
      id: nextId(),
      x: 390,
      y: 455,
      radius: 46,
      baseZ2D: u2Surf - 6,
      topZ2D: skyLedge.deckZ2D + 60,
      strength: 380,
    });

    props.push(
      {
        id: nextId(),
        kind: 'updraft_vent',
        x: 195,
        y: 330,
        radius: 26,
        height: 18,
        hp: 999,
        maxHp: 999,
        destructible: false,
        solid: false,
        rotation: 0.4,
        variant: 0,
        hitFlash: 0,
        swayPhase: 0,
        layer: 'surface',
        altZ2D: u1Surf,
      },
      {
        id: nextId(),
        kind: 'sky_overhang',
        x: canopyPlat.x + 38,
        y: canopyPlat.y - 36,
        radius: 48,
        height: 62,
        hp: 999,
        maxHp: 999,
        destructible: false,
        solid: false,
        rotation: 0.7,
        variant: 0,
        hitFlash: 0,
        swayPhase: 0,
        layer: 'surface',
        altZ2D: getPlatformDeckZAt(canopyPlat, canopyPlat.x + 38, canopyPlat.y - 36),
      },
      {
        id: nextId(),
        kind: 'wind_spire',
        x: skyLedge.x - 58,
        y: skyLedge.y + 42,
        radius: 18,
        height: 64,
        hp: 999,
        maxHp: 999,
        destructible: false,
        solid: true,
        rotation: 1.2,
        variant: 1,
        hitFlash: 0,
        swayPhase: 0,
        layer: 'surface',
        altZ2D: getPlatformDeckZAt(skyLedge, skyLedge.x - 58, skyLedge.y + 42),
      },
      {
        id: nextId(),
        kind: 'sky_overhang',
        x: skyLedge.x + 42,
        y: skyLedge.y - 30,
        radius: 46,
        height: 60,
        hp: 999,
        maxHp: 999,
        destructible: false,
        solid: false,
        rotation: 2.1,
        variant: 1,
        hitFlash: 0,
        swayPhase: 0,
        layer: 'surface',
        altZ2D: getPlatformDeckZAt(skyLedge, skyLedge.x + 42, skyLedge.y - 30),
      }
    );

    pickups.push(
      {
        id: nextId(),
        kind: 'sky_berry',
        x: canopyPlat.x - 32,
        y: canopyPlat.y + 18,
        radius: 14,
        hungerRestore: 30,
        hpRestore: 14,
        scoreValue: 55,
        biomassValue: 11,
        bobPhase: 0.4,
        ttl: -1,
        layer: 'surface',
        altZ2D: getPlatformDeckZAt(canopyPlat, canopyPlat.x - 32, canopyPlat.y + 18),
      },
      {
        id: nextId(),
        kind: 'nesting_pod',
        x: skyLedge.x + 12,
        y: skyLedge.y + 34,
        radius: 15,
        hungerRestore: 38,
        hpRestore: 20,
        scoreValue: 80,
        biomassValue: 18,
        woodValue: 2,
        bobPhase: 1.9,
        ttl: -1,
        layer: 'surface',
        altZ2D: getPlatformDeckZAt(skyLedge, skyLedge.x + 12, skyLedge.y + 34),
      }
    );

    return { key, cx, cy, platforms, bridges, updrafts, props, pickups };
  }

  // Outer procedural sky formations
  if (rng() > 0.72) {
    return { key, cx, cy, platforms, bridges, updrafts, props, pickups };
  }

  const baseX = cx * CHUNK_SIZE;
  const baseY = cy * CHUNK_SIZE;

  const px = baseX + 180 + rng() * (CHUNK_SIZE - 360);
  const py = baseY + 180 + rng() * (CHUNK_SIZE - 360);
  if (Math.hypot(px, py) >= SPAWN_SAFE_RADIUS + 80) {
    const surfZ = getTerrainHeight2D(px, py, seed);
    const isCanopy = rng() < 0.58;
    const primary: SkyPlatform = {
      id: nextId(),
      kind: isCanopy ? 'canopy_plateau' : 'sky_ledge',
      x: px,
      y: py,
      radius: isCanopy ? 112 + rng() * 32 : 102 + rng() * 28,
      deckZ2D: surfZ + (isCanopy ? 175 + rng() * 55 : 335 + rng() * 75),
      thickness2D: isCanopy ? 40 : 52,
      seed: Math.floor(rng() * 100000),
      hasRootTrunk: isCanopy,
    };
    platforms.push(primary);

    // Thermal Updraft near primary platform
    const uAng = rng() * Math.PI * 2;
    const ux = primary.x + Math.cos(uAng) * (primary.radius + 54);
    const uy = primary.y + Math.sin(uAng) * (primary.radius + 54);
    const uSurfZ = getTerrainHeight2D(ux, uy, seed);
    updrafts.push({
      id: nextId(),
      x: ux,
      y: uy,
      radius: 44,
      baseZ2D: uSurfZ - 6,
      topZ2D: primary.deckZ2D + 58,
      strength: isCanopy ? 340 : 395,
    });
    props.push({
      id: nextId(),
      kind: 'updraft_vent',
      x: ux,
      y: uy,
      radius: 25,
      height: 18,
      hp: 999,
      maxHp: 999,
      destructible: false,
      solid: false,
      rotation: rng() * Math.PI * 2,
      variant: Math.floor(rng() * 3),
      hitFlash: 0,
      swayPhase: 0,
      layer: 'surface',
      altZ2D: uSurfZ,
    });

    if (isCanopy) {
      // Walkable ramp up to canopy plateau
      const rAng = uAng + Math.PI * 0.72;
      const rDist = primary.radius + 175;
      const rx = primary.x + Math.cos(rAng) * rDist;
      const ry = primary.y + Math.sin(rAng) * rDist;
      if (Math.hypot(rx, ry) >= SPAWN_SAFE_RADIUS) {
        const rxSurf = getTerrainHeight2D(rx, ry, seed);
        const edgeX = primary.x + Math.cos(rAng) * (primary.radius - 10);
        const edgeY = primary.y + Math.sin(rAng) * (primary.radius - 10);
        bridges.push({
          id: nextId(),
          ax: rx,
          ay: ry,
          az2D: rxSurf - 2,
          bx: edgeX,
          by: edgeY,
          bz2D: getPlatformDeckZAt(primary, edgeX, edgeY),
          halfWidth: 30,
          kind: 'root_ramp',
        });
      }
    }

    // Secondary linked sky ledge on ~55% of chunks
    if (rng() < 0.55) {
      const sAng = uAng + (rng() - 0.5) * 1.4 + Math.PI;
      const sDist = primary.radius + 165 + rng() * 55;
      const sx = clamp(primary.x + Math.cos(sAng) * sDist, baseX + 110, baseX + CHUNK_SIZE - 110);
      const sy = clamp(primary.y + Math.sin(sAng) * sDist, baseY + 110, baseY + CHUNK_SIZE - 110);
      if (Math.hypot(sx - primary.x, sy - primary.y) >= primary.radius + 125) {
        const sSurfZ = getTerrainHeight2D(sx, sy, seed);
        const secondary: SkyPlatform = {
          id: nextId(),
          kind: 'sky_ledge',
          x: sx,
          y: sy,
          radius: 95 + rng() * 24,
          deckZ2D: Math.max(primary.deckZ2D + 95, sSurfZ + 335),
          thickness2D: 48,
          seed: Math.floor(rng() * 100000),
          hasRootTrunk: false,
        };
        platforms.push(secondary);

        const bAng = Math.atan2(secondary.y - primary.y, secondary.x - primary.x);
        const ax = primary.x + Math.cos(bAng) * (primary.radius - 8);
        const ay = primary.y + Math.sin(bAng) * (primary.radius - 8);
        const bx = secondary.x - Math.cos(bAng) * (secondary.radius - 8);
        const by = secondary.y - Math.sin(bAng) * (secondary.radius - 8);
        bridges.push({
          id: nextId(),
          ax,
          ay,
          az2D: getPlatformDeckZAt(primary, ax, ay),
          bx,
          by,
          bz2D: getPlatformDeckZAt(secondary, bx, by),
          halfWidth: 28,
          kind: 'rock_span',
        });
      }
    }

    // Overhang, wind spires & rare high-altitude forage on each platform
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (rng() < 0.72) {
        const oa = rng() * Math.PI * 2;
        const ox = plat.x + Math.cos(oa) * (plat.radius * 0.35);
        const oy = plat.y + Math.sin(oa) * (plat.radius * 0.35);
        props.push({
          id: nextId(),
          kind: 'sky_overhang',
          x: ox,
          y: oy,
          radius: 44,
          height: 58,
          hp: 999,
          maxHp: 999,
          destructible: false,
          solid: false,
          rotation: oa,
          variant: i % 2,
          hitFlash: 0,
          swayPhase: 0,
          layer: 'surface',
          altZ2D: getPlatformDeckZAt(plat, ox, oy),
        });
      }

      if (rng() < 0.75) {
        const wa = rng() * Math.PI * 2;
        const wx = plat.x + Math.cos(wa) * (plat.radius * 0.56);
        const wy = plat.y + Math.sin(wa) * (plat.radius * 0.56);
        props.push({
          id: nextId(),
          kind: 'wind_spire',
          x: wx,
          y: wy,
          radius: 17,
          height: 60,
          hp: 999,
          maxHp: 999,
          destructible: false,
          solid: true,
          rotation: rng() * Math.PI * 2,
          variant: Math.floor(rng() * 3),
          hitFlash: 0,
          swayPhase: 0,
          layer: 'surface',
          altZ2D: getPlatformDeckZAt(plat, wx, wy),
        });
      }

      const pa = rng() * Math.PI * 2;
      const fx = plat.x + Math.cos(pa) * (plat.radius * 0.32);
      const fy = plat.y + Math.sin(pa) * (plat.radius * 0.32);
      const isPod = plat.kind === 'sky_ledge' && rng() < 0.52;
      pickups.push({
        id: nextId(),
        kind: isPod ? 'nesting_pod' : 'sky_berry',
        x: fx,
        y: fy,
        radius: 14,
        hungerRestore: isPod ? 36 : 28,
        hpRestore: isPod ? 18 : 14,
        scoreValue: isPod ? 75 : 52,
        biomassValue: isPod ? 16 : 10,
        woodValue: isPod ? 2 : undefined,
        bobPhase: rng() * Math.PI * 2,
        ttl: -1,
        layer: 'surface',
        altZ2D: getPlatformDeckZAt(plat, fx, fy),
      });
    }
  }

  return { key, cx, cy, platforms, bridges, updrafts, props, pickups };
}

export function buildSkyChunkGroup3D(
  chunkData: SkyChunkData,
  textures: GroundDetailTextures,
  barkTex: THREE.CanvasTexture,
  barkBumpTex: THREE.CanvasTexture,
  foliageTex: THREE.CanvasTexture,
  foliageRoughTex: THREE.CanvasTexture,
  seed: number,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  group.name = `sky_${chunkData.key}`;
  const updraftRings: THREE.Mesh[] = [];

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#52606b',
    map: textures.rockMap,
    normalMap: textures.rockNormalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.rockRoughnessMap,
    roughness: 0.9,
    metalness: 0.06,
  });

  const mossTopMat = new THREE.MeshStandardMaterial({
    color: '#3c7045',
    map: foliageTex,
    roughnessMap: foliageRoughTex,
    roughness: 0.84,
    metalness: 0.02,
  });

  const barkMat = new THREE.MeshStandardMaterial({
    color: '#4c3828',
    map: barkTex,
    bumpMap: barkBumpTex,
    bumpScale: 0.06,
    roughness: 0.9,
  });

  const windGlowMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // 1. Platforms (Canopy Plateaus with grounded trunk roots + Floating Sky Ledges)
  for (let i = 0; i < chunkData.platforms.length; i++) {
    const plat = chunkData.platforms[i];
    const pxM = plat.x * WORLD_SCALE;
    const pzM = plat.y * WORLD_SCALE;
    const rM = plat.radius * WORLD_SCALE;
    const deckM = plat.deckZ2D * WORLD_SCALE;
    const thickM = plat.thickness2D * WORLD_SCALE;

    const platGroup = new THREE.Group();
    platGroup.position.set(pxM, 0, pzM);

    // Top turf / rock cap
    const topCap = new THREE.Mesh(
      new THREE.CylinderGeometry(rM * 0.98, rM * 1.02, 0.55, 18),
      plat.kind === 'canopy_plateau' ? mossTopMat : rockMat
    );
    topCap.position.y = deckM - 0.12;
    topCap.receiveShadow = true;
    topCap.castShadow = !isSoftwareGl;
    platGroup.add(topCap);

    // Craggy lower rocky bowl
    const underBody = new THREE.Mesh(
      new THREE.CylinderGeometry(rM * 0.96, rM * 0.36, thickM, 14),
      rockMat
    );
    underBody.position.y = deckM - 0.35 - thickM * 0.5;
    underBody.castShadow = !isSoftwareGl;
    underBody.receiveShadow = true;
    platGroup.add(underBody);

    if (plat.hasRootTrunk) {
      const surfM = getTerrainHeight2D(plat.x, plat.y, seed) * WORLD_SCALE;
      const trunkH = Math.max(2.0, deckM - surfM + 0.6);
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(rM * 0.28, rM * 0.44, trunkH, 10),
        barkMat
      );
      trunk.position.y = surfM + trunkH * 0.5 - 0.3;
      trunk.castShadow = !isSoftwareGl;
      trunk.receiveShadow = true;
      platGroup.add(trunk);

      // Buttress roots anchoring trunk cleanly to terrain
      for (let b = 0; b < 4; b++) {
        const a = (b / 4) * Math.PI * 2 + (plat.seed % 7) * 0.3;
        const rootMesh = new THREE.Mesh(
          new THREE.ConeGeometry(rM * 0.16, Math.min(3.4, trunkH * 0.45), 6),
          barkMat
        );
        rootMesh.position.set(Math.cos(a) * rM * 0.36, surfM + 0.9, Math.sin(a) * rM * 0.36);
        rootMesh.rotation.z = -Math.cos(a) * 0.45;
        rootMesh.rotation.x = Math.sin(a) * 0.45;
        platGroup.add(rootMesh);
      }
    } else {
      // Floating sky ledge underside basalt spire
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(rM * 0.42, thickM * 1.45, 7),
        rockMat
      );
      spire.rotation.x = Math.PI;
      spire.position.y = deckM - thickM * 1.45;
      platGroup.add(spire);
    }

    group.add(platGroup);
  }

  // 2. Walkable Ramps & Sky Bridges
  for (let i = 0; i < chunkData.bridges.length; i++) {
    const br = chunkData.bridges[i];
    const axM = br.ax * WORLD_SCALE;
    const ayM = br.az2D * WORLD_SCALE;
    const azM = br.ay * WORLD_SCALE;
    const bxM = br.bx * WORLD_SCALE;
    const byM = br.bz2D * WORLD_SCALE;
    const bzM = br.by * WORLD_SCALE;

    const dx = bxM - axM;
    const dy = byM - ayM;
    const dz = bzM - azM;
    const totalLen = Math.max(0.5, Math.hypot(dx, dy, dz));
    const widthM = Math.max(0.5, br.halfWidth * 2 * WORLD_SCALE);

    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set((axM + bxM) * 0.5, (ayM + byM) * 0.5 - 0.18, (azM + bzM) * 0.5);
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    bridgeGroup.quaternion.copy(q);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(totalLen, 0.36, widthM),
      br.kind === 'root_ramp' ? barkMat : rockMat
    );
    deck.receiveShadow = true;
    deck.castShadow = !isSoftwareGl;
    bridgeGroup.add(deck);

    // Underside spine beam
    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(totalLen * 0.96, 0.46, widthM * 0.52),
      rockMat
    );
    spine.position.y = -0.34;
    bridgeGroup.add(spine);

    group.add(bridgeGroup);
  }

  // 3. Rising Thermal Air Updraft Columns & Animated Wind Rings
  for (let i = 0; i < chunkData.updrafts.length; i++) {
    const u = chunkData.updrafts[i];
    const rM = Math.max(0.5, u.radius * WORLD_SCALE);
    const baseM = u.baseZ2D * WORLD_SCALE;
    const topM = u.topZ2D * WORLD_SCALE;
    const colH = Math.max(2.0, topM - baseM);

    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(rM * 0.92, rM * 0.65, colH, 14, 1, true),
      windGlowMat
    );
    col.position.set(u.x * WORLD_SCALE, baseM + colH * 0.5, u.y * WORLD_SCALE);
    group.add(col);

    for (let r = 0; r < 3; r++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rM * 0.78, 0.06, 6, 18), ringMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(u.x * WORLD_SCALE, baseM + (r / 3) * colH, u.y * WORLD_SCALE);
      ring.userData = {
        baseY: baseM,
        colHeight: colH,
        phase: r / 3,
      };
      group.add(ring);
      updraftRings.push(ring);
    }
  }

  group.userData.updraftRings = updraftRings;
  return group;
}

export interface CloudBankController {
  group: THREE.Group;
  update: (pxM: number, pzM: number, time: number, skyBlend: number, stormFactor: number) => void;
}

export function buildCloudBankLayer3D(): CloudBankController {
  const group = new THREE.Group();
  group.name = 'sky_cloud_banks';

  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#eef8ff',
    emissive: '#38bdf8',
    emissiveIntensity: 0.08,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });

  const clouds: Array<{ mesh: THREE.Group; offX: number; offY: number; offZ: number; speed: number; phase: number }> = [];
  const puffGeo = new THREE.DodecahedronGeometry(1.0, 1);

  for (let i = 0; i < 16; i++) {
    const cGroup = new THREE.Group();
    const angle = (i / 16) * Math.PI * 2;
    const dist = 16 + (i % 4) * 14;
    const ox = Math.cos(angle) * dist;
    const oz = Math.sin(angle) * dist;
    const oy = 13.5 + (i % 5) * 2.8;

    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.scale.set(2.8 + p * 0.7, 0.85 + (p % 2) * 0.25, 2.2 + (2 - p) * 0.5);
      puff.position.set((p - 1) * 1.9, (p % 2) * 0.35, (p - 1) * 0.6);
      cGroup.add(puff);
    }

    cGroup.position.set(ox, oy, oz);
    group.add(cGroup);
    clouds.push({
      mesh: cGroup,
      offX: ox,
      offY: oy,
      offZ: oz,
      speed: 0.35 + (i % 3) * 0.18,
      phase: i * 1.13,
    });
  }

  return {
    group,
    update: (pxM, pzM, time, skyBlend, stormFactor) => {
      cloudMat.opacity = clamp(0.14 + skyBlend * 0.36 + stormFactor * 0.16, 0.1, 0.62);
      cloudMat.color.set(stormFactor > 0.35 ? '#94a3b8' : '#f0f9ff');
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        const driftX = ((c.offX + time * c.speed + 48) % 96) - 48;
        c.mesh.position.set(
          pxM + driftX,
          c.offY + Math.sin(time * 0.35 + c.phase) * 0.45,
          pzM + c.offZ
        );
      }
    },
  };
}
