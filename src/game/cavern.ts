import * as THREE from 'three';
import { CHUNK_SIZE, clamp } from './rules';
import {
  BiomeId,
  CaveEntrance,
  PickupItem,
  PickupKind,
  PropKind,
  WorldProp,
} from './types';
import {
  SINKHOLE_CLEAR_RADIUS,
  createSeededRng,
  fbm2D,
  getCaveEntrances,
  isNearAnySinkhole,
} from './worldGen';
import {
  AcidCrater,
  CHUNK_METERS,
  GroundDetailTextures,
  TERRAIN_HOTSPOT_COUNT,
  WORLD_SCALE,
  getCraterOffset2D,
} from './terrain3d';

export { SINKHOLE_CLEAR_RADIUS, getCaveEntrances, isNearAnySinkhole };

export const CAVERN_FLOOR_BASE_Y = -28; // Three.js meters beneath surface
export const CAVERN_CEILING_BASE_Y = -16.8;
export const SINKHOLE_TRIGGER_RADIUS = 118; // sim units for crawl prompt / auto-slope
export const CAVERN_OPEN_THRESHOLD = 0.06;

function distanceToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-4) return (px - ax) ** 2 + (py - ay) ** 2;
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1);
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

export interface CavernFieldSample {
  openness: number; // > CAVERN_OPEN_THRESHOLD = walkable cavern, <= threshold = rock wall
  thermalFactor: number; // 0..1 -> Thermal Abyss intensity
  floorHeight2D: number; // relative to CAVERN_FLOOR_BASE_Y (sim units)
  ceilingHeight2D: number; // relative to CAVERN_CEILING_BASE_Y (sim units)
}

/**
 * Evaluates the multi-chamber subterranean cave network at world (wx, wy).
 * Combines warped winding corridors, vaulted chambers, a central hub beneath (0,0),
 * and guaranteed carved corridors connecting every sinkhole entrance.
 */
export function sampleCavernField(
  wx: number,
  wy: number,
  seed: number,
  entrances?: readonly CaveEntrance[]
): CavernFieldSample {
  const warpX = (fbm2D(wx * 0.0007 + 3.2, wy * 0.0007 - 1.9, seed + 613, 2) - 0.5) * 420;
  const warpY = (fbm2D(wx * 0.0007 - 5.4, wy * 0.0007 + 4.1, seed + 641, 2) - 0.5) * 420;
  const qx = wx + warpX;
  const qy = wy + warpY;

  // Winding interconnected cave arteries
  const ridge = fbm2D(qx * 0.00125, qy * 0.00125, seed + 701, 2);
  const tunnelOpen = 0.48 - Math.abs(ridge - 0.5) * 2.15;

  // Large vaulted rooms
  const chamberNoise = fbm2D(wx * 0.00095 + 8.3, wy * 0.00095 - 4.7, seed + 809, 3);
  const chamberOpen = (chamberNoise - 0.45) * 1.95;

  let openness = Math.max(tunnelOpen, chamberOpen);

  // Central subterranean cathedral hub beneath spawn
  const hubDist = Math.hypot(wx, wy);
  if (hubDist < 340) {
    openness = Math.max(openness, clamp((340 - hubDist) / 210, 0, 0.92));
  }

  // Guarantee every sinkhole landing sits in a generous chamber and links back to the network
  if (entrances && entrances.length > 0) {
    for (let i = 0; i < entrances.length; i++) {
      const e = entrances[i];
      const dPortal = Math.hypot(wx - e.cavernX, wy - e.cavernY);
      if (dPortal < 260) {
        openness = Math.max(openness, clamp((260 - dPortal) / 145, 0, 0.96));
      }
      // Carved meandering arterial link from each portal toward central hub (with sinusoidal bend)
      const midX = e.cavernX * 0.5 + (warpX * 0.35);
      const midY = e.cavernY * 0.5 + (warpY * 0.35);
      const dSeg1 = Math.sqrt(distanceToSegmentSq(wx, wy, e.cavernX, e.cavernY, midX, midY));
      const dSeg2 = Math.sqrt(distanceToSegmentSq(wx, wy, midX, midY, 0, 0));
      const dPath = Math.min(dSeg1, dSeg2);
      if (dPath < 145) {
        openness = Math.max(openness, clamp((145 - dPath) / 105, 0, 0.72));
      }
    }
  }

  const thermalSample = fbm2D(wx * 0.0008 + 19.1, wy * 0.0008 - 14.3, seed + 953, 2);
  const distOut = clamp((hubDist - 520) / 900, 0, 1);
  const thermalFactor = clamp((thermalSample - 0.44) * 2.1 * (0.35 + 0.65 * distOut), 0, 1);

  const floorNoise =
    (fbm2D(wx * 0.0032, wy * 0.0032, seed + 1013, 3) - 0.5) * 44 +
    (fbm2D(wx * 0.011, wy * 0.011, seed + 1049, 2) - 0.5) * 10;

  // Raise perimeter wall floor upward slightly when approaching rock barrier
  const wallT = clamp((0.12 - openness) / 0.14, 0, 1);
  const floorHeight2D = floorNoise + wallT * 110;

  const ceilDome = clamp(openness, 0, 1) * 58 + (fbm2D(wx * 0.004, wy * 0.004, seed + 1117, 2) - 0.5) * 32;
  const ceilingHeight2D = ceilDome - wallT * 145;

  return {
    openness,
    thermalFactor,
    floorHeight2D,
    ceilingHeight2D,
  };
}

export function getCavernBiomeAt(
  wx: number,
  wy: number,
  seed: number,
  entrances?: readonly CaveEntrance[]
): BiomeId {
  const sample = sampleCavernField(wx, wy, seed, entrances);
  return sample.thermalFactor > 0.52 ? 'thermal_abyss' : 'cavern';
}

export function getCavernFloorHeight2D(
  wx: number,
  wy: number,
  seed: number,
  entrances?: readonly CaveEntrance[]
): number {
  const sample = sampleCavernField(wx, wy, seed, entrances);
  return CAVERN_FLOOR_BASE_Y / WORLD_SCALE + sample.floorHeight2D;
}

export function getCavernFloorHeightMeters(
  wx: number,
  wy: number,
  seed: number,
  entrances?: readonly CaveEntrance[],
  craters: readonly AcidCrater[] = []
): number {
  const craterDrop = craters.length > 0 ? getCraterOffset2D(wx, wy, craters) : 0;
  return (getCavernFloorHeight2D(wx, wy, seed, entrances) - craterDrop) * WORLD_SCALE;
}

export function getCavernCeilingHeightMeters(
  wx: number,
  wy: number,
  seed: number,
  entrances?: readonly CaveEntrance[]
): number {
  const sample = sampleCavernField(wx, wy, seed, entrances);
  return CAVERN_CEILING_BASE_Y + sample.ceilingHeight2D * WORLD_SCALE;
}

/**
 * Resolves entity collision against solid cavern rock walls when openness drops below threshold.
 */
export function resolveCavernWallPush(
  wx: number,
  wy: number,
  radius: number,
  seed: number,
  entrances?: readonly CaveEntrance[]
): { x: number; y: number; collided: boolean } {
  const center = sampleCavernField(wx, wy, seed, entrances);
  const probeStep = Math.max(14, radius * 0.8);
  const pxRight = sampleCavernField(wx + probeStep, wy, seed, entrances).openness;
  const pxLeft = sampleCavernField(wx - probeStep, wy, seed, entrances).openness;
  const pyDown = sampleCavernField(wx, wy + probeStep, seed, entrances).openness;
  const pyUp = sampleCavernField(wx, wy - probeStep, seed, entrances).openness;

  const minOpen = Math.min(center.openness, pxRight, pxLeft, pyDown, pyUp);
  if (minOpen >= CAVERN_OPEN_THRESHOLD) {
    return { x: wx, y: wy, collided: false };
  }

  let gx = pxRight - pxLeft;
  let gy = pyDown - pyUp;
  const len = Math.hypot(gx, gy);
  if (len < 1e-4) {
    // Fallback push toward nearest sinkhole cavern anchor or origin
    const dx = -wx;
    const dy = -wy;
    const dl = Math.max(1, Math.hypot(dx, dy));
    return { x: wx + (dx / dl) * 16, y: wy + (dy / dl) * 16, collided: true };
  }
  gx /= len;
  gy /= len;
  const depth = clamp((CAVERN_OPEN_THRESHOLD - minOpen) * 260, 2, 28);
  return {
    x: wx + gx * depth,
    y: wy + gy * depth,
    collided: true,
  };
}

/**
 * Generates deterministic subterranean props & high-value cavern forage for chunk (cx, cy).
 */
export function generateCavernChunk(
  cx: number,
  cy: number,
  seed: number,
  nextId: () => number,
  entrances: readonly CaveEntrance[]
): { props: WorldProp[]; pickups: PickupItem[] } {
  const chunkSeed = ((cx * 9187123) ^ (cy * 4915731) ^ (seed * 668265263)) | 0;
  const rng = createSeededRng(chunkSeed);
  const baseX = cx * CHUNK_SIZE;
  const baseY = cy * CHUNK_SIZE;

  const props: WorldProp[] = [];
  const pickups: PickupItem[] = [];

  const isNearExit = (x: number, y: number, pad: number): boolean => {
    for (let i = 0; i < entrances.length; i++) {
      const e = entrances[i];
      if (Math.hypot(x - e.cavernX, y - e.cavernY) < pad) return true;
    }
    return false;
  };

  const canPlace = (x: number, y: number, r: number, solid: boolean): boolean => {
    const field = sampleCavernField(x, y, seed, entrances);
    if (field.openness < 0.16) return false;
    if (solid && isNearExit(x, y, 128 + r)) return false;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      const minD = p.radius + r + (solid && p.solid ? 26 : 12);
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < minD * minD) return false;
    }
    return true;
  };

  // Curated formations near the starter sinkhole chamber so the player sees glowing crystals,
  // bioluminescent fungi, and a geothermal recharge vent right upon descending
  if (entrances.length > 0) {
    const starter = entrances[0];
    if (
      starter.cavernX >= baseX &&
      starter.cavernX < baseX + CHUNK_SIZE &&
      starter.cavernY >= baseY &&
      starter.cavernY < baseY + CHUNK_SIZE
    ) {
      const curated: Array<{ kind: PropKind; dx: number; dy: number; r: number; h: number; solid: boolean; destructible: boolean; hp: number }> = [
        { kind: 'crystal_cluster', dx: 155, dy: -90, r: 24, h: 48, solid: true, destructible: true, hp: 55 },
        { kind: 'fungal_cluster', dx: -135, dy: -115, r: 20, h: 24, solid: false, destructible: false, hp: 999 },
        { kind: 'geothermal_vent', dx: 120, dy: 145, r: 26, h: 24, solid: true, destructible: false, hp: 999 },
        { kind: 'stalagmite', dx: -165, dy: 125, r: 25, h: 52, solid: true, destructible: false, hp: 999 },
      ];
      for (const item of curated) {
        const px = starter.cavernX + item.dx;
        const py = starter.cavernY + item.dy;
        if (sampleCavernField(px, py, seed, entrances).openness > 0.12) {
          props.push({
            id: nextId(),
            kind: item.kind,
            x: px,
            y: py,
            radius: item.r,
            height: item.h,
            hp: item.hp,
            maxHp: item.hp,
            destructible: item.destructible,
            solid: item.solid,
            rotation: rng() * Math.PI * 2,
            variant: Math.floor(rng() * 3),
            hitFlash: 0,
            swayPhase: rng() * Math.PI * 2,
            layer: 'cavern',
          });
        }
      }
      pickups.push(
        {
          id: nextId(),
          kind: 'crystal_shard',
          x: starter.cavernX + 105,
          y: starter.cavernY - 45,
          radius: 14,
          hungerRestore: 8,
          hpRestore: 6,
          scoreValue: 55,
          biomassValue: 12,
          woodValue: 2,
          bobPhase: 0.6,
          ttl: -1,
          layer: 'cavern',
        },
        {
          id: nextId(),
          kind: 'root_bulb',
          x: starter.cavernX - 95,
          y: starter.cavernY - 70,
          radius: 14,
          hungerRestore: 32,
          hpRestore: 15,
          scoreValue: 45,
          biomassValue: 8,
          bobPhase: 1.8,
          ttl: -1,
          layer: 'cavern',
        }
      );
    }
  }

  const propAttempts = 26;
  for (let i = 0; i < propAttempts; i++) {
    const px = baseX + 46 + rng() * (CHUNK_SIZE - 92);
    const py = baseY + 46 + rng() * (CHUNK_SIZE - 92);
    const field = sampleCavernField(px, py, seed, entrances);
    if (field.openness < 0.16) continue;

    const roll = rng();
    let kind: PropKind = 'stalagmite';
    if (field.thermalFactor > 0.45 && roll < 0.28) {
      kind = 'geothermal_vent';
    } else if (roll < 0.26) {
      kind = 'crystal_cluster';
    } else if (roll < 0.56) {
      kind = 'fungal_cluster';
    } else if (roll < 0.72 && field.openness > 0.34) {
      kind = 'cave_pillar';
    } else if (roll < 0.84) {
      kind = 'stalagmite';
    } else {
      kind = 'geothermal_vent';
    }

    let radius = 22;
    let height = 42;
    let solid = true;
    let destructible = false;
    let hp = 999;

    if (kind === 'crystal_cluster') {
      radius = 22 + rng() * 10;
      height = 42 + rng() * 20;
      destructible = true;
      hp = 55;
    } else if (kind === 'fungal_cluster') {
      radius = 18 + rng() * 10;
      height = 22 + rng() * 12;
      solid = false;
    } else if (kind === 'geothermal_vent') {
      radius = 25 + rng() * 8;
      height = 24;
      solid = true;
    } else if (kind === 'cave_pillar') {
      radius = 28 + rng() * 10;
      height = 210;
      solid = true;
    } else {
      radius = 20 + rng() * 12;
      height = 44 + rng() * 24;
      solid = true;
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
      layer: 'cavern',
    });
  }

  // High-value subterranean biomass & crystal pickups
  const pickupCount = 6 + Math.floor(rng() * 4);
  for (let i = 0; i < pickupCount; i++) {
    const fx = baseX + 44 + rng() * (CHUNK_SIZE - 88);
    const fy = baseY + 44 + rng() * (CHUNK_SIZE - 88);
    const field = sampleCavernField(fx, fy, seed, entrances);
    if (field.openness < 0.14) continue;

    let blocked = false;
    for (let j = 0; j < props.length; j++) {
      const p = props[j];
      if (p.solid && (p.x - fx) ** 2 + (p.y - fy) ** 2 < (p.radius + 22) ** 2) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const r = rng();
    let kind: PickupKind = 'grub';
    let hungerRestore = 24;
    let hpRestore = 10;
    let scoreValue = 35;
    let biomassValue = 6;
    let woodValue = 0;
    if (r > 0.65) {
      kind = 'crystal_shard';
      hungerRestore = 8;
      hpRestore = 5;
      scoreValue = 55;
      biomassValue = 12;
      woodValue = 2;
    } else if (r > 0.32) {
      kind = 'root_bulb';
      hungerRestore = 34;
      hpRestore = 16;
      scoreValue = 45;
      biomassValue = 8;
    }

    pickups.push({
      id: nextId(),
      kind,
      x: fx,
      y: fy,
      radius: 14,
      hungerRestore,
      hpRestore,
      scoreValue,
      bobPhase: rng() * Math.PI * 2,
      ttl: -1,
      biomassValue,
      woodValue: woodValue > 0 ? woodValue : undefined,
      layer: 'cavern',
    });
  }

  return { props, pickups };
}

export interface CavernShaderUniforms {
  uTime: { value: number };
  uHotspots: { value: THREE.Vector4[] };
  uEchoOrigin: { value: THREE.Vector4 }; // xyz = world meters, w = wave radius meters
  uEchoStrength: { value: number }; // 0..1 fading envelope
}

/**
 * Creates subterranean rock PBR material with magma fissure veins, acid scorch pools,
 * and an expanding 3D acoustic Echolocation sonar pulse ring triggered on Roar (R).
 */
export function createCavernPBRMaterial(
  textures: GroundDetailTextures,
  mode: 'floor' | 'ceiling'
): {
  material: THREE.MeshStandardMaterial;
  uniforms: CavernShaderUniforms;
} {
  const hotspots: THREE.Vector4[] = [];
  for (let i = 0; i < TERRAIN_HOTSPOT_COUNT; i++) {
    hotspots.push(new THREE.Vector4(0, 0, 0, 0));
  }
  const uniforms: CavernShaderUniforms = {
    uTime: { value: 0 },
    uHotspots: { value: hotspots },
    uEchoOrigin: { value: new THREE.Vector4(0, CAVERN_FLOOR_BASE_Y, 0, 0) },
    uEchoStrength: { value: 0 },
  };

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.rockMap,
    normalMap: textures.rockNormalMap,
    normalScale: new THREE.Vector2(mode === 'ceiling' ? 1.35 : 1.25, 1.25),
    roughnessMap: textures.rockRoughnessMap,
    roughness: 0.94,
    metalness: 0.08,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uHotspots = uniforms.uHotspots;
    shader.uniforms.uEchoOrigin = uniforms.uEchoOrigin;
    shader.uniforms.uEchoStrength = uniforms.uEchoStrength;
    shader.uniforms.uMacroNoiseMap = { value: textures.macroNoiseMap };
    shader.uniforms.uAshMap = { value: textures.ashMap };

    shader.vertexShader =
      `attribute vec2 aScorchAcid;\nvarying vec3 vCavernWorldPos;\nvarying vec2 vCavernScorchAcid;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vCavernWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vCavernScorchAcid = aScorchAcid;`
      );

    const fragHdr = `
uniform float uTime;
uniform vec4 uHotspots[${TERRAIN_HOTSPOT_COUNT}];
uniform vec4 uEchoOrigin;
uniform float uEchoStrength;
uniform sampler2D uMacroNoiseMap;
uniform sampler2D uAshMap;
varying vec3 vCavernWorldPos;
varying vec2 vCavernScorchAcid;
`;

    shader.fragmentShader =
      fragHdr +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
          vec2 cXZ = vCavernWorldPos.xz;
          mat2 cRot = mat2(0.819, -0.573, 0.573, 0.819);
          vec2 cUvA = cXZ * 0.145;
          vec2 cUvB = (cRot * cXZ) * 0.055 + vec2(0.27, 0.61);
          vec3 cMacro = texture2D(uMacroNoiseMap, cXZ * 0.022).rgb;
          vec3 cRockA = texture2D(map, cUvA).rgb;
          vec3 cRockB = texture2D(map, cUvB).rgb;
          vec3 cAlbedo = mix(cRockA, cRockB, cMacro.b) * mix(0.68, 1.08, cMacro.r);

          float cAcidMelt = clamp(vCavernScorchAcid.y, 0.0, 1.0);
          float cAcidGlow = 0.0;
          float cThermalHeat = clamp(vCavernScorchAcid.x, 0.0, 1.0);
          for (int hi = 0; hi < ${TERRAIN_HOTSPOT_COUNT}; hi++) {
            vec4 hs = uHotspots[hi];
            if (hs.z > 0.01) {
              float d = length(cXZ - hs.xy) / hs.z;
              if (d < 1.0) {
                float fall = clamp(1.0 - d, 0.0, 1.0);
                if (hs.w > 0.0) {
                  cThermalHeat = max(cThermalHeat, smoothstep(0.15, 0.9, fall) * hs.w);
                } else if (hs.w < 0.0) {
                  float aS = smoothstep(0.0, 0.65, fall) * clamp(-hs.w, 0.0, 1.2);
                  cAcidMelt = max(cAcidMelt, aS);
                  cAcidGlow = max(cAcidGlow, smoothstep(0.32, 0.92, fall) * clamp(-hs.w, 0.0, 1.2));
                }
              }
            }
          }

          diffuseColor.rgb *= cAlbedo;
          vec3 cAcidTint = mix(vec3(0.12, 0.28, 0.05), vec3(0.42, 0.78, 0.12), cMacro.g);
          diffuseColor.rgb = mix(diffuseColor.rgb, cAcidTint, clamp(cAcidMelt * 0.76, 0.0, 0.85));
          `
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
          #include <emissivemap_fragment>
          // Subtle bioluminescent mineral flecks & Thermal Abyss fissures
          float cVein = smoothstep(0.76, 0.94, cMacro.g * 0.7 + (1.0 - cMacro.r) * 0.35);
          if (cThermalHeat > 0.08) {
            float cPulse = 0.75 + 0.25 * sin(uTime * 3.4 + cXZ.x * 1.1 + cXZ.y * 0.9);
            totalEmissiveRadiance += vec3(1.15, 0.32, 0.06) * cThermalHeat * (0.14 + cVein * 0.75) * cPulse;
          } else if (cVein > 0.15) {
            totalEmissiveRadiance += vec3(0.06, 0.22, 0.28) * cVein * 0.16;
          }
          if (cAcidGlow > 0.02) {
            totalEmissiveRadiance += vec3(0.28, 0.72, 0.08) * cAcidGlow * 0.75;
          }

          // Visible glowing 3D Echolocation sonar wavefront sweeping cave walls & floor
          if (uEchoStrength > 0.002) {
            float echoDist = length(vCavernWorldPos - uEchoOrigin.xyz);
            float echoRadius = uEchoOrigin.w;
            float ringBand = exp(-pow((echoDist - echoRadius) / 1.45, 2.0));
            float trail = smoothstep(echoRadius, max(0.0, echoRadius - 12.0), echoDist) * step(echoDist, echoRadius + 1.8);
            float contour = 0.55 + 0.45 * sin(vCavernWorldPos.y * 5.2 + cMacro.r * 6.2831);
            float echoGlow = (ringBand * 1.35 + trail * 0.34 * contour) * uEchoStrength;
            totalEmissiveRadiance += vec3(0.14, 0.88, 0.98) * echoGlow;
          }
          `
        );
  };

  material.customProgramCacheKey = () => `xenogorgon_cavern_pbr_v1_${mode}`;
  return { material, uniforms };
}

const _caveColor = new THREE.Color();
const _caveBasalt = new THREE.Color('#232a35');
const _caveSlate = new THREE.Color('#2d3746');
const _caveMoss = new THREE.Color('#1d3b38');
const _caveEmber = new THREE.Color('#4a211c');
const _caveWall = new THREE.Color('#1a1f28');

/**
 * Builds both the subterranean floor mesh and vaulted ceiling/wall dome mesh for chunk (cx, cy).
 */
export function buildCavernChunkMeshes(
  cx: number,
  cy: number,
  seed: number,
  floorMat: THREE.MeshStandardMaterial,
  ceilingMat: THREE.MeshStandardMaterial,
  entrances: readonly CaveEntrance[],
  craters: readonly AcidCrater[] = []
): { floorMesh: THREE.Mesh; ceilingMesh: THREE.Mesh } {
  const segs = 26;
  const centerX2D = (cx + 0.5) * CHUNK_SIZE;
  const centerY2D = (cy + 0.5) * CHUNK_SIZE;

  // 1. Cavern Floor Mesh (normals +Y upward)
  const floorGeo = new THREE.PlaneGeometry(CHUNK_METERS, CHUNK_METERS, segs, segs);
  floorGeo.rotateX(-Math.PI / 2);
  const fPos = floorGeo.attributes.position as THREE.BufferAttribute;
  const fColors = new Float32Array(fPos.count * 3);
  const fScorchAcid = new Float32Array(fPos.count * 2);

  for (let i = 0; i < fPos.count; i++) {
    const wx = centerX2D + fPos.getX(i) / WORLD_SCALE;
    const wy = centerY2D + fPos.getZ(i) / WORLD_SCALE;
    const field = sampleCavernField(wx, wy, seed, entrances);
    const craterDrop = craters.length > 0 ? getCraterOffset2D(wx, wy, craters) : 0;
    const hM = (CAVERN_FLOOR_BASE_Y / WORLD_SCALE + field.floorHeight2D - craterDrop) * WORLD_SCALE;
    fPos.setY(i, hM);

    _caveColor.copy(_caveBasalt);
    const n = fbm2D(wx * 0.0045, wy * 0.0045, seed + 1201, 2);
    _caveColor.lerp(_caveSlate, clamp(n, 0, 1));
    if (field.thermalFactor > 0.35) {
      _caveColor.lerp(_caveEmber, clamp((field.thermalFactor - 0.35) * 1.4, 0, 0.85));
      fScorchAcid[i * 2] = clamp(field.thermalFactor, 0, 1);
    } else if (n > 0.52 && field.openness > 0.15) {
      _caveColor.lerp(_caveMoss, clamp((n - 0.52) * 1.5, 0, 0.55));
    }
    if (field.openness < 0.12) {
      _caveColor.lerp(_caveWall, clamp((0.12 - field.openness) * 5, 0, 0.9));
    }
    if (craterDrop > 0.5) {
      fScorchAcid[i * 2 + 1] = clamp(craterDrop / 14, 0, 1);
    }
    fColors[i * 3] = _caveColor.r;
    fColors[i * 3 + 1] = _caveColor.g;
    fColors[i * 3 + 2] = _caveColor.b;
  }
  floorGeo.computeVertexNormals();
  floorGeo.setAttribute('color', new THREE.BufferAttribute(fColors, 3));
  floorGeo.setAttribute('aScorchAcid', new THREE.BufferAttribute(fScorchAcid, 2));

  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(centerX2D * WORLD_SCALE, 0, centerY2D * WORLD_SCALE);
  floorMesh.receiveShadow = true;

  // 2. Cavern Ceiling & Perimeter Vault Mesh (rotated +PI/2 so faces point -Y downward)
  const ceilGeo = new THREE.PlaneGeometry(CHUNK_METERS, CHUNK_METERS, segs, segs);
  ceilGeo.rotateX(Math.PI / 2);
  const cPos = ceilGeo.attributes.position as THREE.BufferAttribute;
  const cColors = new Float32Array(cPos.count * 3);
  const cScorchAcid = new Float32Array(cPos.count * 2);

  for (let i = 0; i < cPos.count; i++) {
    const wx = centerX2D + cPos.getX(i) / WORLD_SCALE;
    const wy = centerY2D + cPos.getZ(i) / WORLD_SCALE;
    const field = sampleCavernField(wx, wy, seed, entrances);
    const ceilM = CAVERN_CEILING_BASE_Y + field.ceilingHeight2D * WORLD_SCALE;
    cPos.setY(i, ceilM);

    _caveColor.copy(_caveWall);
    if (field.thermalFactor > 0.45) {
      _caveColor.lerp(_caveEmber, clamp((field.thermalFactor - 0.45) * 1.1, 0, 0.65));
      cScorchAcid[i * 2] = clamp(field.thermalFactor * 0.7, 0, 0.8);
    }
    cColors[i * 3] = _caveColor.r;
    cColors[i * 3 + 1] = _caveColor.g;
    cColors[i * 3 + 2] = _caveColor.b;
  }
  ceilGeo.computeVertexNormals();
  ceilGeo.setAttribute('color', new THREE.BufferAttribute(cColors, 3));
  ceilGeo.setAttribute('aScorchAcid', new THREE.BufferAttribute(cScorchAcid, 2));

  const ceilingMesh = new THREE.Mesh(ceilGeo, ceilingMat);
  ceilingMesh.position.set(centerX2D * WORLD_SCALE, 0, centerY2D * WORLD_SCALE);

  return { floorMesh, ceilingMesh };
}

const _instPos = new THREE.Vector3();
const _instQuat = new THREE.Quaternion();
const _instScale = new THREE.Vector3();
const _instMat = new THREE.Matrix4();
const _instColor = new THREE.Color();
const _downAxis = new THREE.Vector3(0, -1, 0);
const _upAxis = new THREE.Vector3(0, 1, 0);

/**
 * Builds instanced ceiling stalactites, hanging underground root vines, and glowing cavern floor spore tufts.
 */
export function buildCavernClutter3D(
  cx: number,
  cy: number,
  seed: number,
  textures: GroundDetailTextures,
  entrances: readonly CaveEntrance[],
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  const rng = createSeededRng(((cx * 55117) ^ (cy * 91813) ^ (seed * 31337)) | 0);
  const minX = cx * CHUNK_SIZE + 28;
  const minY = cy * CHUNK_SIZE + 28;
  const span = CHUNK_SIZE - 56;

  // 1. Ceiling Stalactites (up to 42 per chunk)
  const stalMax = isSoftwareGl ? 24 : 42;
  const stalGeo = new THREE.ConeGeometry(0.45, 2.6, 6);
  stalGeo.translate(0, -1.25, 0); // hangs downward from origin
  const stalMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: textures.rockMap,
    bumpMap: textures.rockNormalMap,
    bumpScale: 0.04,
    roughness: 0.88,
    metalness: 0.06,
  });
  const stalInst = new THREE.InstancedMesh(stalGeo, stalMat, stalMax);
  let stalCount = 0;

  for (let attempt = 0; attempt < 90 && stalCount < stalMax; attempt++) {
    const wx = minX + rng() * span;
    const wy = minY + rng() * span;
    const field = sampleCavernField(wx, wy, seed, entrances);
    if (field.openness < 0.14) continue;
    // Skip right over sinkhole shaft exit
    let nearPortal = false;
    for (let p = 0; p < entrances.length; p++) {
      if (Math.hypot(wx - entrances[p].cavernX, wy - entrances[p].cavernY) < 110) {
        nearPortal = true;
        break;
      }
    }
    if (nearPortal) continue;

    const ceilY = CAVERN_CEILING_BASE_Y + field.ceilingHeight2D * WORLD_SCALE;
    const s = 0.65 + rng() * 1.15;
    _instPos.set(wx * WORLD_SCALE, ceilY + 0.35, wy * WORLD_SCALE);
    _instQuat.setFromAxisAngle(_upAxis, rng() * Math.PI * 2);
    _instScale.set(s * (0.7 + rng() * 0.4), s * (0.8 + rng() * 0.7), s * (0.7 + rng() * 0.4));
    _instMat.compose(_instPos, _instQuat, _instScale);
    stalInst.setMatrixAt(stalCount, _instMat);

    _instColor.setHex(field.thermalFactor > 0.45 ? 0x4b3332 : 0x3b4858).offsetHSL(0, 0, (rng() - 0.5) * 0.1);
    stalInst.setColorAt(stalCount, _instColor);
    stalCount++;
  }
  stalInst.count = stalCount;
  stalInst.instanceMatrix.needsUpdate = true;
  if (stalInst.instanceColor) stalInst.instanceColor.needsUpdate = true;
  stalInst.computeBoundingSphere();
  if (stalCount > 0) group.add(stalInst);
  else {
    stalGeo.dispose();
    stalMat.dispose();
  }

  // 2. Hanging Bioluminescent Roots & Moss Tendrils (up to 28 per chunk)
  const rootMax = isSoftwareGl ? 16 : 28;
  const rootGeo = new THREE.CylinderGeometry(0.055, 0.012, 3.2, 5);
  rootGeo.translate(0, -1.55, 0);
  const rootMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#0f766e',
    emissiveIntensity: 0.45,
    roughness: 0.75,
  });
  const rootInst = new THREE.InstancedMesh(rootGeo, rootMat, rootMax);
  let rootCount = 0;

  for (let attempt = 0; attempt < 64 && rootCount < rootMax; attempt++) {
    const wx = minX + rng() * span;
    const wy = minY + rng() * span;
    const field = sampleCavernField(wx, wy, seed, entrances);
    if (field.openness < 0.2 || field.thermalFactor > 0.58) continue;

    const ceilY = CAVERN_CEILING_BASE_Y + field.ceilingHeight2D * WORLD_SCALE;
    const lenScale = 0.65 + rng() * 0.95;
    _instPos.set(wx * WORLD_SCALE, ceilY + 0.2, wy * WORLD_SCALE);
    _instQuat.setFromAxisAngle(_downAxis, rng() * Math.PI * 2);
    _instScale.set(1, lenScale, 1);
    _instMat.compose(_instPos, _instQuat, _instScale);
    rootInst.setMatrixAt(rootCount, _instMat);
    _instColor.setHex(0x2a6d62).offsetHSL((rng() - 0.5) * 0.06, 0, (rng() - 0.5) * 0.1);
    rootInst.setColorAt(rootCount, _instColor);
    rootCount++;
  }
  rootInst.count = rootCount;
  rootInst.instanceMatrix.needsUpdate = true;
  if (rootInst.instanceColor) rootInst.instanceColor.needsUpdate = true;
  rootInst.computeBoundingSphere();
  if (rootCount > 0) group.add(rootInst);
  else {
    rootGeo.dispose();
    rootMat.dispose();
  }

  return group;
}

/**
 * Builds the 3D surface sinkhole crater rim and sloped rocky tunnel mouth.
 */
export function buildSinkholeSurface3D(
  entrance: CaveEntrance,
  surfaceY: number,
  textures: GroundDetailTextures
): THREE.Group {
  const root = new THREE.Group();
  root.position.set(entrance.surfaceX * WORLD_SCALE, surfaceY, entrance.surfaceY * WORLD_SCALE);

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#38434e',
    map: textures.rockMap,
    normalMap: textures.rockNormalMap,
    roughnessMap: textures.rockRoughnessMap,
    roughness: 0.92,
    metalness: 0.08,
  });

  const voidMat = new THREE.MeshBasicMaterial({
    color: '#03060a',
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#0891b2',
    emissiveIntensity: 1.4,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const rM = entrance.radius * WORLD_SCALE;

  // Darkened chasm floor disc nestled inside rocky rim
  const voidDisc = new THREE.Mesh(new THREE.CircleGeometry(rM * 0.88, 18), voidMat);
  voidDisc.rotation.x = -Math.PI * 0.5;
  voidDisc.position.y = 0.08;
  root.add(voidDisc);

  // Subtle glowing subterranean updraft ring
  const glowRing = new THREE.Mesh(new THREE.RingGeometry(rM * 0.72, rM * 0.94, 24), glowMat);
  glowRing.rotation.x = -Math.PI * 0.5;
  glowRing.position.y = 0.14;
  root.add(glowRing);

  // Jagged crater boulder rim around the sinkhole mouth (leaving tunnel side slightly sloped)
  const rimCount = 12;
  for (let i = 0; i < rimCount; i++) {
    const a = (i / rimCount) * Math.PI * 2;
    const diff = Math.abs(Math.atan2(Math.sin(a - entrance.angle), Math.cos(a - entrance.angle)));
    if (diff < 0.48) continue; // open ramp entry side!
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68 + (i % 3) * 0.18, 0), rockMat);
    rock.scale.set(1.2, 0.75, 1.0);
    rock.position.set(Math.cos(a) * rM * 1.02, 0.25, Math.sin(a) * rM * 1.02);
    rock.rotation.y = a * 1.7;
    rock.castShadow = true;
    rock.receiveShadow = true;
    root.add(rock);
  }

  // Hanging twisted surface roots around the burrow lip
  const rootMat = new THREE.MeshStandardMaterial({ color: '#473322', roughness: 0.9 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const vine = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.5, 5), rootMat);
    vine.position.set(Math.cos(a) * rM * 0.85, 0.35, Math.sin(a) * rM * 0.85);
    vine.rotation.z = Math.cos(a) * 0.85;
    vine.rotation.x = -Math.sin(a) * 0.85;
    root.add(vine);
  }

  return root;
}

/**
 * Builds the matching upward-sloped tunnel exit ramp & soft skylight shaft inside the cavern.
 */
export function buildCavernExitRamp3D(
  entrance: CaveEntrance,
  cavernFloorY: number,
  textures: GroundDetailTextures
): THREE.Group {
  const root = new THREE.Group();
  root.position.set(entrance.cavernX * WORLD_SCALE, cavernFloorY, entrance.cavernY * WORLD_SCALE);

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#34404d',
    map: textures.rockMap,
    normalMap: textures.rockNormalMap,
    roughness: 0.9,
  });

  const shaftMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const rM = entrance.radius * WORLD_SCALE;

  // Glowing exit threshold ring on cavern floor
  const ringMat = new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    emissive: '#06b6d4',
    emissiveIntensity: 1.5,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const portalRing = new THREE.Mesh(new THREE.RingGeometry(rM * 0.65, rM * 0.88, 24), ringMat);
  portalRing.rotation.x = -Math.PI * 0.5;
  portalRing.position.y = 0.14;
  root.add(portalRing);

  // Sloped rocky ascent tunnel leading back toward surface entrance
  const backAngle = entrance.angle + Math.PI;
  const rampGroup = new THREE.Group();
  rampGroup.rotation.y = -backAngle;
  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 2.8), rockMat);
    step.position.set(s * 1.45, s * 0.85 - 0.1, 0);
    step.rotation.z = 0.52;
    rampGroup.add(step);
  }
  root.add(rampGroup);

  // Faint surface light beam pouring down through the sinkhole chimney
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.6, 11.5, 14, 1, true), shaftMat);
  shaft.position.y = 5.6;
  root.add(shaft);

  return root;
}
