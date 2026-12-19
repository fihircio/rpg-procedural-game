import {
  CHUNK_SIZE,
  SPAWN_SAFE_RADIUS,
} from './rules';
import {
  BiomeId,
  CaveEntrance,
  GroundPatch,
  PickupItem,
  PickupKind,
  PropKind,
  WorldChunk,
  WorldProp,
} from './types';

/**
 * Deterministic 32-bit integer hash for coordinates + seed.
 */
export function hash2D(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

export function createSeededRng(seed: number): () => number {
  let s = seed | 0;
  if (s === 0) s = 123456789;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm2D(x: number, y: number, seed: number, octaves = 3): number {
  let total = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    total += valueNoise2D(x * freq, y * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return total / norm;
}

export function getBiomeAt(worldX: number, worldY: number, seed: number): BiomeId {
  const dist = Math.hypot(worldX, worldY);
  if (dist < 620) return 'canopy';
  const n = fbm2D(worldX * 0.00055, worldY * 0.00055, seed + 503, 3);
  const heat = fbm2D(worldX * 0.00045 + 17.3, worldY * 0.00045 - 8.1, seed + 911, 2);

  if ((worldY < -900 && heat < 0.48) || (dist > 1700 && heat < 0.42)) return 'glacier';
  if (dist > 1650 && heat > 0.57) return 'caldera';
  if (dist > 1050 && n > 0.56) return 'ruins';
  if (n < 0.44) return 'fernglade';
  return 'canopy';
}

export const SINKHOLE_CLEAR_RADIUS = 148;

const SINKHOLE_NAMES = [
  'Obsidian Maw Sinkhole',
  'Gloomroot Burrow',
  'Amethyst Chasm',
  'Ember-Vent Shaft',
] as const;

export function getCaveEntrances(seed: number): CaveEntrance[] {
  const rng = createSeededRng((seed ^ 0x51f29a3b) | 0);
  const specs = [
    { baseAngle: -Math.PI * 0.76, angleJitter: 0.22, minD: 435, maxD: 495 },
    { baseAngle: -Math.PI * 0.12, angleJitter: 0.26, minD: 920, maxD: 1120 },
    { baseAngle: Math.PI * 0.34, angleJitter: 0.28, minD: 1180, maxD: 1420 },
    { baseAngle: Math.PI * 0.86, angleJitter: 0.26, minD: 1440, maxD: 1680 },
  ];

  const entrances: CaveEntrance[] = [];
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const angle = sp.baseAngle + (rng() - 0.5) * 2 * sp.angleJitter;
    const dist = sp.minD + rng() * (sp.maxD - sp.minD);
    const sx = Math.round(Math.cos(angle) * dist);
    const sy = Math.round(Math.sin(angle) * dist);
    const tunnelDir = angle + Math.PI * 0.15 * (i % 2 === 0 ? 1 : -1);
    const tunnelRun = 260;
    const cx = Math.round(sx + Math.cos(tunnelDir) * tunnelRun);
    const cy = Math.round(sy + Math.sin(tunnelDir) * tunnelRun);
    entrances.push({
      id: i + 1,
      name: SINKHOLE_NAMES[i],
      surfaceX: sx,
      surfaceY: sy,
      cavernX: cx,
      cavernY: cy,
      angle: tunnelDir,
      radius: 76,
    });
  }
  return entrances;
}

export function isNearAnySinkhole(
  wx: number,
  wy: number,
  entrances: readonly CaveEntrance[],
  padding = SINKHOLE_CLEAR_RADIUS
): boolean {
  for (let i = 0; i < entrances.length; i++) {
    const e = entrances[i];
    if (Math.hypot(wx - e.surfaceX, wy - e.surfaceY) < padding) {
      return true;
    }
  }
  return false;
}

export interface SiteLocation {
  x: number;
  y: number;
  angle: number;
  dist: number;
}

/**
 * Site-501: the lab, at a fixed spot in the Overgrown Ruins for a given seed.
 * Searched deterministically so it always lands in the ruins ring, clear of sinkholes.
 */
export function getSiteLocation(seed: number): SiteLocation {
  const rng = createSeededRng((seed * 7919 + 501) | 0);
  const sinkholes = getCaveEntrances(seed);
  const rings = [1160, 1310, 1460];
  for (let r = 0; r < rings.length; r++) {
    const dist = rings[r];
    const baseAngle = rng() * Math.PI * 2;
    for (let step = 0; step < 32; step++) {
      const angle = baseAngle + (step / 32) * Math.PI * 2;
      const x = Math.round(Math.cos(angle) * dist);
      const y = Math.round(Math.sin(angle) * dist);
      if (getBiomeAt(x, y, seed) !== 'ruins') continue;
      if (isNearAnySinkhole(x, y, sinkholes, 220)) continue;
      return { x, y, angle, dist };
    }
  }
  // Last resort: any ruins spot on a wider ring.
  for (let step = 0; step < 72; step++) {
    const angle = (step / 72) * Math.PI * 2;
    const x = Math.round(Math.cos(angle) * 1200);
    const y = Math.round(Math.sin(angle) * 1200);
    if (getBiomeAt(x, y, seed) === 'ruins') return { x, y, angle, dist: 1200 };
  }
  return { x: 1200, y: 0, angle: 0, dist: 1200 };
}

/** The perimeter post: a small lab outpost a short walk from the clearing. */
export function getPerimeterLocation(seed: number): SiteLocation {
  const rng = createSeededRng((seed * 104729 + 17) | 0);
  const sinkholes = getCaveEntrances(seed);
  const dist = 560 + rng() * 60;
  const baseAngle = rng() * Math.PI * 2;
  for (let step = 0; step < 24; step++) {
    const angle = baseAngle + (step / 24) * Math.PI * 2;
    const x = Math.round(Math.cos(angle) * dist);
    const y = Math.round(Math.sin(angle) * dist);
    if (Math.hypot(x, y) < SPAWN_SAFE_RADIUS + 280) continue;
    if (isNearAnySinkhole(x, y, sinkholes, 150)) continue;
    return { x, y, angle, dist };
  }
  return { x: 0, y: Math.round(dist), angle: Math.PI / 2, dist };
}

/**
 * The Jungle Campsite: where the campers, livestreamers and adventure hunters
 * have pitched their tents. A short walk out from the clearing in the canopy or
 * the fernglade — deterministic for a seed, clear of sinkholes and the other
 * landmarks (Site-501 in the ruins, the perimeter post).
 */
export function getCampLocation(seed: number): SiteLocation {
  const rng = createSeededRng((seed * 2654435761 + 733) | 0);
  const sinkholes = getCaveEntrances(seed);
  const site = getSiteLocation(seed);
  const perimeter = getPerimeterLocation(seed);
  const rings = [700, 780, 860, 920];
  for (const dist of rings) {
    const baseAngle = rng() * Math.PI * 2;
    for (let step = 0; step < 36; step++) {
      const angle = baseAngle + (step / 36) * Math.PI * 2;
      const x = Math.round(Math.cos(angle) * dist);
      const y = Math.round(Math.sin(angle) * dist);
      const biome = getBiomeAt(x, y, seed);
      if (biome !== 'canopy' && biome !== 'fernglade') continue;
      if (Math.hypot(x, y) < SPAWN_SAFE_RADIUS + 320) continue;
      if (isNearAnySinkhole(x, y, sinkholes, 200)) continue;
      if (Math.hypot(x - perimeter.x, y - perimeter.y) < 270) continue;
      if (Math.hypot(x - site.x, y - site.y) < 340) continue;
      return { x, y, angle, dist };
    }
  }
  // Fallback: any canopy / fernglade spot on a safe ring, away from the other landmarks.
  for (let step = 0; step < 96; step++) {
    const angle = (step / 96) * Math.PI * 2;
    const x = Math.round(Math.cos(angle) * 760);
    const y = Math.round(Math.sin(angle) * 760);
    const biome = getBiomeAt(x, y, seed);
    if (biome !== 'canopy' && biome !== 'fernglade') continue;
    if (isNearAnySinkhole(x, y, sinkholes, 160)) continue;
    if (Math.hypot(x - perimeter.x, y - perimeter.y) < 200) continue;
    if (Math.hypot(x - site.x, y - site.y) < 280) continue;
    return { x, y, angle, dist: 760 };
  }
  return { x: 760, y: 0, angle: 0, dist: 760 };
}

export function generateChunk(
  cx: number,
  cy: number,
  seed: number,
  nextId: () => number
): WorldChunk {
  const chunkSeed = ((cx * 73856093) ^ (cy * 19349663) ^ (seed * 83492791)) | 0;
  const rng = createSeededRng(chunkSeed);
  const baseX = cx * CHUNK_SIZE;
  const baseY = cy * CHUNK_SIZE;
  const sinkholes = getCaveEntrances(seed);

  const props: WorldProp[] = [];
  const pickups: PickupItem[] = [];
  const patches: GroundPatch[] = [];

  // Decorative mossy/dirt floor patches
  const patchCount = 7 + Math.floor(rng() * 5);
  for (let i = 0; i < patchCount; i++) {
    const px = baseX + rng() * CHUNK_SIZE;
    const py = baseY + rng() * CHUNK_SIZE;
    const biome = getBiomeAt(px, py, seed);
    let color = '#214532';
    if (biome === 'fernglade') color = '#2b593c';
    else if (biome === 'ruins') color = '#2d3733';
    else if (biome === 'caldera') color = '#2c2524';
    else if (biome === 'glacier') color = '#173642';
    patches.push({
      x: px,
      y: py,
      rx: 55 + rng() * 90,
      ry: 40 + rng() * 65,
      rot: rng() * Math.PI,
      color,
      alpha: 0.32 + rng() * 0.22,
    });
  }

  // Helper to check overlap against existing solid props, sinkholes & spawn clearing
  const canPlace = (x: number, y: number, r: number, solid: boolean): boolean => {
    if (solid && Math.hypot(x, y) < SPAWN_SAFE_RADIUS + r) {
      return false;
    }
    if (isNearAnySinkhole(x, y, sinkholes, SINKHOLE_CLEAR_RADIUS + r)) {
      return false;
    }
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      const minD = p.radius + r + (solid && p.solid ? 24 : 10);
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < minD * minD) {
        return false;
      }
    }
    return true;
  };

  // --- Site-501 landmarks: the lab in the ruins and the perimeter post near the clearing ---
  const site = getSiteLocation(seed);
  const perimeter = getPerimeterLocation(seed);
  const inChunk = (wx: number, wy: number): boolean =>
    wx >= baseX && wx < baseX + CHUNK_SIZE && wy >= baseY && wy < baseY + CHUNK_SIZE;

  type LandmarkSpec = [PropKind, number, number, number, number, { logId?: string; variant?: number }?];
  const addLandmark = (originX: number, originY: number, spec: LandmarkSpec) => {
    const [kind, ox, oy, radius, height, extra] = spec;
    const x = originX + ox;
    const y = originY + oy;
    if (!inChunk(x, y)) return;
    props.push({
      id: nextId(),
      kind,
      x,
      y,
      radius,
      height,
      hp: 999,
      maxHp: 999,
      destructible: false,
      solid: true,
      rotation: (ox * 0.017 + oy * 0.013) % (Math.PI * 2),
      variant: extra?.variant ?? 0,
      hitFlash: 0,
      swayPhase: 0,
      logId: extra?.logId,
    });
  };

  // Site-501 proper: the shattered tube, the tank door, five terminals, a containment pedestal
  // and the collapsed outbuildings around them.
  const siteLandmarks: LandmarkSpec[] = [
    ['lab_tube', 0, 0, 34, 84],
    ['lab_tank', 0, -190, 38, 88],
    ['lab_console', -150, 80, 14, 20, { logId: 'mandate' }],
    ['lab_console', 75, 150, 14, 20, { logId: 'specimen' }],
    ['lab_console', 160, 40, 14, 20, { logId: 'trial' }],
    ['lab_console', 120, -110, 14, 20, { logId: 'breach' }],
    ['lab_console', -100, -130, 14, 20, { logId: 'prime' }],
    ['altar', 0, 120, 28, 34],
    ['outpost', -250, -10, 32, 36, { variant: 1 }],
    ['outpost', 230, 160, 32, 36],
    ['crate', -60, 190, 20, 24],
    ['crate', 200, -40, 20, 24],
    ['barricade', -200, 160, 24, 26],
    ['barricade', 170, 190, 24, 26],
  ];
  for (const spec of siteLandmarks) addLandmark(site.x, site.y, spec);

  // The perimeter post: where the field note and the recovery order were left behind.
  const perimeterLandmarks: LandmarkSpec[] = [
    ['lab_console', 0, 0, 14, 20, { logId: 'clutch' }],
    ['lab_console', 70, 45, 14, 20, { logId: 'recovery' }],
    ['outpost', -70, 20, 32, 36],
    ['crate', 40, -55, 20, 24],
    ['barricade', -30, 80, 24, 26],
  ];
  for (const spec of perimeterLandmarks) addLandmark(perimeter.x, perimeter.y, spec);

  // The Jungle Campsite: two canvas tents, a campfire, a livestream camera on a
  // tripod and supply crates — the humans themselves wake on approach (engine).
  const camp = getCampLocation(seed);
  const campLandmarks: LandmarkSpec[] = [
    ['tent', -74, -54, 34, 46, { variant: 0 }],
    ['tent', 76, -46, 34, 44, { variant: 1 }],
    ['campfire', 4, 16, 20, 22],
    ['camera_tripod', 42, -10, 10, 34],
    ['crate', -38, 62, 20, 24],
    ['crate', 98, 42, 20, 24],
  ];
  for (const spec of campLandmarks) addLandmark(camp.x, camp.y, spec);

  // Generate obstacle & flora props
  const candidates = 26;
  for (let i = 0; i < candidates; i++) {
    const px = baseX + 44 + rng() * (CHUNK_SIZE - 88);
    const py = baseY + 44 + rng() * (CHUNK_SIZE - 88);
    const biome = getBiomeAt(px, py, seed);
    const density = fbm2D(px * 0.0022, py * 0.0022, seed + 31, 2);

    const roll = rng();
    let kind: PropKind = 'fern';

    if (biome === 'glacier') {
      if (roll < 0.26) {
        kind = 'ice_patch';
      } else if (roll < 0.44) {
        kind = 'outpost';
      } else if (roll < 0.65) {
        kind = 'boulder';
      } else {
        kind = 'crate';
      }
    } else if (biome === 'ruins' && roll < 0.12) {
      kind = 'altar';
    } else if (biome === 'caldera' && roll < 0.24) {
      kind = 'acid_pool';
    } else if (roll < 0.38 && density > 0.33) {
      kind = 'tree';
    } else if (roll < 0.52) {
      kind = 'boulder';
    } else if (roll < 0.65) {
      kind = rng() < 0.6 ? 'crate' : 'barricade';
    } else {
      kind = 'fern';
    }

    if (biome === 'caldera' && kind === 'tree' && rng() < 0.45) {
      kind = 'boulder';
    }

    // Keep a camping clearing around the Jungle Campsite: only ferns inside ~215 units,
    // so the tents, fire and people are actually visible when you walk up.
    if (Math.hypot(px - camp.x, py - camp.y) < 215) {
      kind = 'fern';
    }

    let radius = 22;
    let height = 40;
    let hp = 999;
    let destructible = false;
    let solid = true;

    if (kind === 'tree') {
      radius = 24 + rng() * 10;
      height = 76 + rng() * 24;
      hp = 65;
      destructible = true;
      solid = true;
    } else if (kind === 'boulder') {
      radius = 22 + rng() * 14;
      height = 28 + rng() * 14;
    } else if (kind === 'crate') {
      radius = 20;
      height = 24;
      hp = 38;
      destructible = true;
    } else if (kind === 'barricade') {
      radius = 24;
      height = 26;
      hp = 52;
      destructible = true;
    } else if (kind === 'outpost') {
      radius = 32;
      height = 36;
      hp = 68;
      destructible = true;
      solid = true;
    } else if (kind === 'altar') {
      radius = 28;
      height = 34;
      solid = true;
      destructible = false;
    } else if (kind === 'ice_patch') {
      radius = 36 + rng() * 18;
      height = 4;
      solid = false;
      destructible = false;
    } else if (kind === 'acid_pool') {
      radius = 32 + rng() * 16;
      height = 4;
      solid = false;
      destructible = false;
    } else {
      radius = 18 + rng() * 10;
      height = 16;
      solid = false;
    }

    if (!canPlace(px, py, radius, solid)) continue;

    props.push({
      id: nextId(),
      kind,
      x: px,
      y: py,
      radius,
      height,
      hp,
      maxHp: hp,
      destructible,
      solid,
      rotation: rng() * Math.PI * 2,
      variant: Math.floor(rng() * 3),
      hitFlash: 0,
      swayPhase: rng() * Math.PI * 2,
    });
  }

  // Scatter foraging items in clearings & near foliage
  const forageCount = 5 + Math.floor(rng() * 4);
  for (let i = 0; i < forageCount; i++) {
    const fx = baseX + 40 + rng() * (CHUNK_SIZE - 80);
    const fy = baseY + 40 + rng() * (CHUNK_SIZE - 80);
    // Avoid spawning directly inside solid obstacles
    let blocked = false;
    for (let j = 0; j < props.length; j++) {
      const p = props[j];
      if (p.solid && (p.x - fx) ** 2 + (p.y - fy) ** 2 < (p.radius + 20) ** 2) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const r = rng();
    let kind: PickupKind = 'berry';
    let hungerRestore = 16;
    let hpRestore = 6;
    let scoreValue = 15;
    if (r > 0.72) {
      kind = 'fruit';
      hungerRestore = 28;
      hpRestore = 12;
      scoreValue = 30;
    } else if (r > 0.38) {
      kind = 'tuber';
      hungerRestore = 21;
      hpRestore = 8;
      scoreValue = 20;
    }

    pickups.push({
      id: nextId(),
      kind,
      x: fx,
      y: fy,
      radius: 13,
      hungerRestore,
      hpRestore,
      scoreValue,
      bobPhase: rng() * Math.PI * 2,
      ttl: -1,
    });
  }

  // Guarantee nearby forage items, a choppable grove, and rock outcrops in chunk (0,0) outside safe clearing
  if (cx === 0 && cy === 0) {
    pickups.push(
      {
        id: nextId(),
        kind: 'berry',
        x: 145,
        y: -75,
        radius: 13,
        hungerRestore: 18,
        hpRestore: 8,
        scoreValue: 15,
        bobPhase: 0.4,
        ttl: -1,
      },
      {
        id: nextId(),
        kind: 'fruit',
        x: -135,
        y: 110,
        radius: 13,
        hungerRestore: 28,
        hpRestore: 12,
        scoreValue: 30,
        bobPhase: 2.1,
        ttl: -1,
      }
    );

    const curatedProps: Array<{
      kind: PropKind;
      x: number;
      y: number;
      radius: number;
      height: number;
      hp: number;
      destructible: boolean;
    }> = [
      { kind: 'crate', x: 270, y: 65, radius: 20, height: 24, hp: 38, destructible: true },
      // Small choppable tree grove northeast for stealth nest scouting & tree chopping
      { kind: 'tree', x: 295, y: -210, radius: 26, height: 82, hp: 65, destructible: true },
      { kind: 'tree', x: 405, y: -245, radius: 28, height: 86, hp: 65, destructible: true },
      // Twin rock ridge boulders southeast for defense nest scouting
      { kind: 'boulder', x: 285, y: 245, radius: 28, height: 34, hp: 999, destructible: false },
      { kind: 'boulder', x: 375, y: 315, radius: 30, height: 36, hp: 999, destructible: false },
    ];

    for (const item of curatedProps) {
      if (canPlace(item.x, item.y, item.radius, true)) {
        props.push({
          id: nextId(),
          kind: item.kind,
          x: item.x,
          y: item.y,
          radius: item.radius,
          height: item.height,
          hp: item.hp,
          maxHp: item.hp,
          destructible: item.destructible,
          solid: true,
          rotation: 0.4,
          variant: 0,
          hitFlash: 0,
          swayPhase: 0.3,
        });
      }
    }
  }

  return {
    key: `${cx},${cy}`,
    cx,
    cy,
    props,
    pickups,
    patches,
  };
}
