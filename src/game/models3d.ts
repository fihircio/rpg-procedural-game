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
  chitinRough: THREE.CanvasTexture;
  fleshBump: THREE.CanvasTexture;
  fleshRough: THREE.CanvasTexture;
  foliage: THREE.CanvasTexture;
  foliageRough: THREE.CanvasTexture;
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

  // Mossy Rock & Matte Spike Ridge Maps (Linear Bump + Roughness)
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
    // Fine ridge striations
    ctx.strokeStyle = 'rgba(48,48,48,0.4)';
    ctx.lineWidth = 1.5;
    for (let y = 4; y < h; y += 10) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + ((y % 20 === 4) ? 4 : -4));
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

  // Glossy Wet Dark Chitin Plates (Albedo + Linear Bump + Linear Roughness)
  const chitin = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#cfdce0';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      for (let x = 0; x < w; x += 16) {
        const ox = (y / 16) % 2 === 0 ? 0 : 8;
        ctx.strokeStyle = 'rgba(8,14,18,0.28)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x + ox, y, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, true);

  const chitinBump = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#8a8a8a';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      for (let x = 0; x < w; x += 16) {
        const ox = (y / 16) % 2 === 0 ? 0 : 8;
        ctx.strokeStyle = 'rgba(42,42,42,0.55)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(x + ox, y, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    for (let y = 0; y < h; y += 24) {
      ctx.fillStyle = 'rgba(210,210,210,0.25)';
      ctx.fillRect(0, y, w, 3);
    }
  }, false);

  const chitinRough = makeTex((ctx, w, h) => {
    // Low values = glossy wet carapace; dark seams slightly rougher
    ctx.fillStyle = '#363636';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      for (let x = 0; x < w; x += 16) {
        const ox = (y / 16) % 2 === 0 ? 0 : 8;
        ctx.strokeStyle = 'rgba(130,130,130,0.6)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x + ox, y, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, false);

  // Organic Fleshy Joint & Abdomen Membrane Maps (Linear Bump + Roughness)
  const fleshBump = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#7e7e7e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(195,195,195,0.42)';
    ctx.lineWidth = 2.0;
    for (let i = 0; i < 24; i++) {
      const y = (i * 11) % h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.33, y + ((i % 2 === 0 ? 1 : -1) * 9), w * 0.66, y - ((i % 2 === 0 ? 1 : -1) * 9), w, y);
      ctx.stroke();
    }
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(55,55,55,0.28)' : 'rgba(185,185,185,0.24)';
      ctx.beginPath();
      ctx.arc((i * 29) % w, (i * 43) % h, 2 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
  }, false);

  const fleshRough = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#8e8e8e';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(65,65,65,0.4)' : 'rgba(155,155,155,0.35)';
      ctx.beginPath();
      ctx.arc((i * 37) % w, (i * 59) % h, 4 + (i % 6), 0, Math.PI * 2);
      ctx.fill();
    }
  }, false);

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
    chitin,
    chitinBump,
    chitinRough,
    fleshBump,
    fleshRough,
    foliage,
    foliageRough,
    glowSprite,
    dispose: () => {
      bark.dispose();
      barkBump.dispose();
      barkRough.dispose();
      rockBump.dispose();
      rockRough.dispose();
      chitin.dispose();
      chitinBump.dispose();
      chitinRough.dispose();
      fleshBump.dispose();
      fleshRough.dispose();
      foliage.dispose();
      foliageRough.dispose();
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
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

export interface XenogorgonAnimateOpts {
  time: number;
  dt?: number;
  gaitPhase: number;
  tailPhase: number;
  speedRatio: number;
  slashTimer: number;
  slashDir: number;
  isBreathing: boolean;
  hitFlash: number;
  worldPos?: { x: number; y: number; z: number };
  headingAngle?: number;
  groundHeightAt?: (wxM: number, wzM: number) => number;
  eggLayProgress?: number; // 0 = inactive, 0..1 = 1.2s crouch-and-arch cycle
  treadmillMode?: boolean;
}

export interface XenogorgonRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  abdomenGroup: THREE.Group;
  rearAbdomenPivot: THREE.Group;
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
  side: -1 | 1;
  hipLocalX: number;
  hipLocalZ: number;
  femurLen: number;
  tibiaLen: number;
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

const _ikHipWorld = new THREE.Vector3();
const _ikFootWorld = new THREE.Vector3();
const _ikIdealWorld = new THREE.Vector3();
const _ikRel = new THREE.Vector3();
const _ikRootRight = new THREE.Vector3();
const _ikRootFwd = new THREE.Vector3();
const _ikInvQuat = new THREE.Quaternion();

function buildClawAssembly(
  style: CharacterAppearance['clawStyle'],
  armMat: THREE.Material,
  fleshMat: THREE.Material,
  clawMat: THREE.Material,
  scale = 1
): THREE.Group {
  const group = new THREE.Group();
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 * scale, 0.36 * scale, 4, 8), armMat);
  upper.rotation.z = Math.PI * 0.35;
  upper.position.set(0.18 * scale, -0.08 * scale, 0);
  upper.castShadow = true;
  group.add(upper);

  const elbowTendon = new THREE.Mesh(new THREE.SphereGeometry(0.085 * scale, 8, 6), fleshMat);
  elbowTendon.position.set(0.34 * scale, -0.1 * scale, 0);
  group.add(elbowTendon);

  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.095 * scale, 0.38 * scale, 4, 8), armMat);
  forearm.rotation.z = Math.PI * 0.45;
  forearm.position.set(0.5 * scale, -0.1 * scale, 0);
  forearm.castShadow = true;
  group.add(forearm);

  if (style === 'crusher') {
    const gauntlet = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17 * scale, 0), armMat);
    gauntlet.scale.set(1.3, 0.9, 1.0);
    gauntlet.position.set(0.72 * scale, -0.09 * scale, 0);
    gauntlet.castShadow = true;
    group.add(gauntlet);
    for (let i = -1; i <= 1; i++) {
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.042 * scale, 0.28 * scale, 5), clawMat);
      talon.rotation.z = -Math.PI * 0.52;
      talon.position.set(0.92 * scale, -0.1 * scale, i * 0.085 * scale);
      talon.castShadow = true;
      group.add(talon);
    }
  } else if (style === 'scythe') {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, 0.56 * scale, 5), clawMat);
    blade.scale.set(0.5, 1, 1.6);
    blade.rotation.z = -Math.PI * 0.62;
    blade.position.set(0.92 * scale, -0.16 * scale, 0);
    blade.castShadow = true;
    group.add(blade);
    const subBlade = new THREE.Mesh(new THREE.ConeGeometry(0.032 * scale, 0.3 * scale, 5), clawMat);
    subBlade.rotation.z = -Math.PI * 0.48;
    subBlade.position.set(0.8 * scale, -0.05 * scale, 0.06 * scale);
    group.add(subBlade);
  } else {
    for (let i = -1; i <= 1; i++) {
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.032 * scale, 0.36 * scale, 5), clawMat);
      talon.rotation.z = -Math.PI * 0.56;
      talon.rotation.y = i * 0.14;
      talon.position.set(0.88 * scale, -0.11 * scale, i * 0.068 * scale);
      talon.castShadow = true;
      group.add(talon);
    }
  }
  return group;
}

/**
 * Builds the composite 3D Xenogorgon model facing +X with bottom-center at y=0.
 * Features glossy wet chitin armor, matte ridged spikes, organic fleshy joint/abdomen membranes,
 * 2-bone procedural ground-raycast IK legs, spring-damped spine & multi-joint tail secondary motion,
 * continuous breathing, and an anatomical posterior underside eggSocket for rear egg laying.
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

  const carapaceHex = form === 'stalker_arachnid' ? '#171321' : appearance.carapaceColor;
  const accentHex = form === 'pyre_maw' ? '#fb923c' : appearance.accentColor;
  const glowHex = form === 'pyre_maw' ? '#fde047' : appearance.glowColor;

  // 1. Glossy wet dark chitin plates (low roughness + physical clearcoat)
  const chitinMat = new THREE.MeshPhysicalMaterial({
    color: carapaceHex,
    map: textures?.chitin ?? null,
    bumpMap: textures?.chitinBump ?? null,
    bumpScale: 0.028,
    roughnessMap: textures?.chitinRough ?? null,
    roughness: form === 'stalker_arachnid' ? 0.14 : 0.18,
    metalness: 0.16,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });

  // 2. Matte ridged dorsal spikes, horns, and talons (high roughness)
  const spikeColor = new THREE.Color(accentHex).lerp(new THREE.Color('#272220'), 0.22);
  const spikeMat = new THREE.MeshStandardMaterial({
    color: spikeColor,
    bumpMap: textures?.rockBump ?? null,
    bumpScale: 0.036,
    roughnessMap: textures?.rockRough ?? null,
    roughness: 0.84,
    metalness: 0.06,
  });

  // 3. Organic fleshy joint & ventral abdomen membranes (medium roughness)
  const fleshColor = new THREE.Color(carapaceHex).lerp(new THREE.Color('#5b2833'), 0.42);
  const fleshMat = new THREE.MeshStandardMaterial({
    color: fleshColor,
    bumpMap: textures?.fleshBump ?? null,
    bumpScale: 0.04,
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 0.54,
    metalness: 0.03,
  });

  const accentArmorMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    bumpMap: textures?.chitinBump ?? null,
    bumpScale: 0.024,
    roughness: 0.24,
    metalness: 0.28,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 1.55,
    roughness: 0.18,
    metalness: 0.08,
  });

  const sacMat = new THREE.MeshPhysicalMaterial({
    color: glowHex,
    emissive: form === 'pyre_maw' ? '#f97316' : glowHex,
    emissiveIntensity: 1.05,
    bumpMap: textures?.fleshBump ?? null,
    bumpScale: 0.03,
    roughness: 0.28,
    clearcoat: 0.65,
    transparent: true,
    opacity: 0.9,
  });

  const root = new THREE.Group();
  const baseHipHeight = 0.88;
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = baseHipHeight;
  root.add(bodyGroup);

  const abdomenGroup = new THREE.Group();
  abdomenGroup.rotation.z = posture * 0.85;
  bodyGroup.add(abdomenGroup);

  // Hierarchical chained spine segments from anterior thorax -> rear abdomen
  const segCount = torsoLen > 1.3 ? 4 : torsoLen > 1.05 ? 3 : 2;
  const totalSpan = 1.15 * torsoLen;
  const stepSpan = totalSpan / Math.max(1, segCount - 1);
  const abdomenBulk = form === 'brood_matriarch' ? 1.24 : 1.0;

  const spinePivots: THREE.Group[] = [];
  const ribMeshes: THREE.Mesh[] = [];
  const abdomenMembranes: THREE.Mesh[] = [];
  let parentSpine: THREE.Group = abdomenGroup;

  for (let i = 0; i < segCount; i++) {
    const t = i / Math.max(1, segCount - 1);
    const pivot = new THREE.Group();
    if (i === 0) {
      pivot.position.set(0.24, 0, 0);
    } else {
      pivot.position.set(-stepSpan, 0.025, 0);
    }
    parentSpine.add(pivot);
    spinePivots.push(pivot);
    parentSpine = pivot;

    const sx = (0.34 - t * 0.04) * (0.95 + torsoLen * 0.2);
    const sy = (0.28 - t * 0.02) * abdomenBulk;
    const sz = (0.32 - t * 0.03) * abdomenBulk;

    // Fleshy under-abdomen & ribcage membrane (breathes continuously)
    const membrane = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10), fleshMat);
    membrane.scale.set(sx * 1.02, sy * 0.88, sz * 0.96);
    membrane.position.set(0, -sy * 0.14, 0);
    membrane.castShadow = true;
    pivot.add(membrane);
    abdomenMembranes.push(membrane);

    // Glossy dorsal chitin carapace shell
    const carapace = new THREE.Mesh(
      new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.64),
      chitinMat
    );
    carapace.scale.set(sx, sy, sz);
    carapace.position.set(0, 0.03, 0);
    carapace.castShadow = true;
    pivot.add(carapace);

    // Fleshy rib arches on anterior/mid segments for organic breathing expansion
    if (i < segCount - 1) {
      const ribRing = new THREE.Mesh(new THREE.TorusGeometry(sz * 0.82, 0.038, 6, 14, Math.PI * 1.15), fleshMat);
      ribRing.rotation.y = Math.PI * 0.5;
      ribRing.rotation.x = Math.PI * 0.42;
      ribRing.position.set(0.06, -0.02, 0);
      pivot.add(ribRing);
      ribMeshes.push(ribRing);
    }

    // Chitin ridge plates
    if (appearance.features.chitinPlates || form === 'brood_matriarch') {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(sx * 1.15, 0.075, sz * 1.45), accentArmorMat);
      plate.position.set(0, sy * 0.84, 0);
      plate.rotation.z = -0.12;
      plate.castShadow = true;
      pivot.add(plate);
    }

    // Matte ridged Dorsal Spines
    if (appearance.features.dorsalSpines || form === 'brood_matriarch') {
      const spineH = (form === 'brood_matriarch' ? 0.38 : 0.26) * (1 - t * 0.18);
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.055, spineH, 5), spikeMat);
      spine.position.set(0, sy + spineH * 0.35, 0);
      spine.rotation.z = 0.32;
      spine.castShadow = true;
      pivot.add(spine);
    }
  }

  const rearAbdomenPivot = spinePivots[spinePivots.length - 1];

  // Posterior underside Egg Spawn Socket + Ovipositor Gland on the rear abdomen segment
  const eggSocket = new THREE.Group();
  eggSocket.name = 'rearAbdomenEggSocket';
  eggSocket.position.set(-0.24, -0.22 * abdomenBulk, 0);
  rearAbdomenPivot.add(eggSocket);

  const ovipositorRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.11 * abdomenBulk, 0.035, 8, 14),
    fleshMat
  );
  ovipositorRim.rotation.x = Math.PI * 0.36;
  ovipositorRim.rotation.y = Math.PI * 0.5;
  eggSocket.add(ovipositorRim);

  // Glowing Thermal Sac along ventral abdomen
  if (appearance.features.thermalSac) {
    const midSpine = spinePivots[Math.min(1, spinePivots.length - 1)];
    const sac = new THREE.Mesh(
      new THREE.SphereGeometry(0.22 * abdomenBulk, 12, 10),
      sacMat
    );
    sac.scale.set(1.25 * torsoLen, 0.65, 0.84);
    sac.position.set(0, -0.16, 0);
    midSpine.add(sac);
    abdomenMembranes.push(sac);
  }

  // Wing / Glider Fins on anterior thorax
  if (appearance.features.wingFins) {
    const thoraxPivot = spinePivots[0];
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 4), accentArmorMat);
      fin.scale.set(1.4, 1, 0.16);
      fin.rotation.x = side * 0.95;
      fin.rotation.z = 0.65;
      fin.position.set(-0.22, 0.18, side * 0.42);
      thoraxPivot.add(fin);
    }
  }

  // Shoulder Pauldrons
  if (appearance.features.shoulderPlates || form === 'brood_matriarch') {
    const thoraxPivot = spinePivots[0];
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.19, 0), accentArmorMat);
      pauldron.scale.set(1.2, 0.72, 1.0);
      pauldron.position.set(0.08, 0.16, side * 0.34);
      thoraxPivot.add(pauldron);
    }
  }

  // Head + Crest + Jaw + Eyes + Mandibles
  const headGroup = new THREE.Group();
  headGroup.position.set(0.56, 0.14, 0);
  bodyGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), chitinMat);
  cranium.scale.set(1.32, 0.9, 1.05);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const neckFlesh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.24, 8), fleshMat);
  neckFlesh.rotation.z = Math.PI * 0.46;
  neckFlesh.position.set(-0.24, -0.03, 0);
  headGroup.add(neckFlesh);

  // Lower jaw (opens during Thermal Breath)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0.08, -0.09, 0);
  headGroup.add(jawGroup);
  const lowerJaw = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.34, 6), chitinMat);
  lowerJaw.rotation.z = -Math.PI * 0.5;
  lowerJaw.scale.set(0.55, 1, 0.9);
  lowerJaw.position.set(0.14, -0.02, 0);
  jawGroup.add(lowerJaw);

  const mawCore = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), glowMat);
  mawCore.position.set(0.14, 0.02, 0);
  jawGroup.add(mawCore);

  // Twin Glowing Predator Eyes
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), glowMat);
    eye.position.set(0.24, 0.08, side * 0.14);
    headGroup.add(eye);
  }

  // Optional Mandibles (matte ridged horn)
  if (appearance.features.mandibles) {
    for (const side of [-1, 1]) {
      const mand = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.28, 5), spikeMat);
      mand.rotation.z = -Math.PI * 0.48;
      mand.rotation.y = side * -0.28;
      mand.position.set(0.36, -0.07, side * 0.16);
      headGroup.add(mand);
    }
  }

  // Crest Styles (+ Pyre-Maw wider blazing crest)
  const crestSpread = form === 'pyre_maw' ? 1.35 : 1.0;
  if (appearance.crestStyle === 'crown') {
    for (let i = -2; i <= 2; i++) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.42 - Math.abs(i) * 0.05, 5), spikeMat);
      horn.rotation.z = 0.65;
      horn.rotation.y = i * 0.24 * crestSpread;
      horn.position.set(-0.08, 0.24, i * 0.11 * crestSpread);
      headGroup.add(horn);
    }
  } else if (appearance.crestStyle === 'razor') {
    const bladeCrest = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.34, 0.06), spikeMat);
    bladeCrest.rotation.z = 0.28;
    bladeCrest.position.set(-0.06, 0.22, 0);
    headGroup.add(bladeCrest);
  } else if (appearance.crestStyle === 'spire') {
    for (const side of [-1, 0, 1]) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.048, side === 0 ? 0.55 : 0.4, 5), spikeMat);
      spire.rotation.z = 0.45;
      spire.position.set(-0.05, 0.28, side * 0.13 * crestSpread);
      headGroup.add(spire);
    }
  } else {
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.28 * crestSpread, 0.62, 6), accentArmorMat);
    hood.scale.set(0.45, 1, 1.25);
    hood.rotation.z = Math.PI * 0.36;
    hood.position.set(-0.14, 0.16, 0);
    headGroup.add(hood);
  }

  // Parent-Child Chained Articulated Tail attached to Rear Abdomen
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.22, 0.04, 0);
  rearAbdomenPivot.add(tailGroup);

  const tailPivots: THREE.Group[] = [];
  const tailSegCount = 4;
  const segLen = 0.34 * appearance.tailScale;
  let parentTail: THREE.Group = tailGroup;

  for (let i = 0; i < tailSegCount; i++) {
    const pivot = new THREE.Group();
    if (i > 0) {
      pivot.position.set(-segLen * 0.92, 0.04, 0);
    }
    parentTail.add(pivot);
    tailPivots.push(pivot);
    parentTail = pivot;

    const rad = Math.max(0.032, 0.105 - i * 0.02);
    const tSeg = new THREE.Mesh(
      new THREE.CapsuleGeometry(rad, segLen, 4, 8),
      i % 2 === 0 ? chitinMat : fleshMat
    );
    tSeg.rotation.z = Math.PI * 0.47;
    tSeg.position.set(-segLen * 0.48, 0.02, 0);
    tSeg.castShadow = true;
    pivot.add(tSeg);

    if (appearance.features.dorsalSpines && i < 3) {
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.14 - i * 0.02, 4), spikeMat);
      ridge.rotation.z = 0.42;
      ridge.position.set(-segLen * 0.48, rad + 0.06, 0);
      pivot.add(ridge);
    }
  }

  if (appearance.features.tailBarb) {
    const tipPivot = tailPivots[tailPivots.length - 1];
    const barb = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 5), glowMat);
    barb.rotation.z = Math.PI * 0.54;
    barb.position.set(-segLen * 0.98, 0.06, 0);
    tipPivot.add(barb);
  }

  // Forelimbs (Clawed Arms)
  const leftArm = buildClawAssembly(appearance.clawStyle, chitinMat, fleshMat, spikeMat, 0.92);
  leftArm.position.set(0.32, -0.02, -0.28);
  bodyGroup.add(leftArm);

  const rightArm = buildClawAssembly(appearance.clawStyle, chitinMat, fleshMat, spikeMat, 0.92);
  rightArm.position.set(0.32, -0.02, 0.28);
  bodyGroup.add(rightArm);

  // Articulated 2-Bone Walking Legs with Procedural Ground IK
  const legPairs: Array<{ left: THREE.Group; right: THREE.Group; phaseOffset: number }> = [];
  const ikLegs: LegIKJoint[] = [];

  const legXs: number[] = [0.05, -0.35 * torsoLen];
  if (torsoLen > 1.25) {
    legXs.push(-0.68 * torsoLen);
  }
  if (form === 'stalker_arachnid') {
    legXs.push(0.18, -0.2 * torsoLen);
  }

  const isArachnid = form === 'stalker_arachnid';
  const femurLen = isArachnid ? 0.56 : 0.46;
  const tibiaLen = isArachnid ? 0.72 : 0.58;
  const hipBaseZ = 0.24 * abdomenBulk;

  legXs.forEach((lx, idx) => {
    const isHind = idx === 1 || (torsoLen > 1.25 && idx === 2);

    const buildLeg = (side: -1 | 1): { hip: THREE.Group; ik: LegIKJoint } => {
      const hip = new THREE.Group();
      const hipY = -0.08;
      const hipZ = side * hipBaseZ;
      hip.position.set(lx, hipY, hipZ);

      const hipSocket = new THREE.Mesh(
        new THREE.SphereGeometry(isArachnid ? 0.058 : 0.08, 8, 6),
        fleshMat
      );
      hip.add(hipSocket);

      // Femur extends downward along -Y inside hipPivot
      const femur = new THREE.Mesh(
        new THREE.CapsuleGeometry(isArachnid ? 0.04 : 0.062, femurLen, 4, 6),
        chitinMat
      );
      femur.position.set(0, -femurLen * 0.5, 0);
      femur.castShadow = true;
      hip.add(femur);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -femurLen, 0);
      hip.add(kneePivot);

      const kneeJoint = new THREE.Mesh(
        new THREE.SphereGeometry(isArachnid ? 0.044 : 0.064, 7, 6),
        fleshMat
      );
      kneePivot.add(kneeJoint);

      const tibia = new THREE.Mesh(
        new THREE.ConeGeometry(isArachnid ? 0.036 : 0.052, tibiaLen, 5),
        chitinMat
      );
      tibia.rotation.z = Math.PI;
      tibia.position.set(0, -tibiaLen * 0.5, 0);
      tibia.castShadow = true;
      kneePivot.add(tibia);

      const footClaw = new THREE.Mesh(
        new THREE.ConeGeometry(isArachnid ? 0.032 : 0.046, 0.14, 5),
        spikeMat
      );
      footClaw.rotation.z = -Math.PI * 0.45;
      footClaw.position.set(0.05, -tibiaLen, 0);
      kneePivot.add(footClaw);

      const phaseOffset = (idx % 2) * Math.PI + (side > 0 ? Math.PI : 0);
      return {
        hip,
        ik: {
          hipPivot: hip,
          kneePivot,
          side,
          hipLocalX: lx,
          hipLocalZ: hipZ,
          femurLen,
          tibiaLen,
          phaseOffset,
          restOutX: lx * 0.92 + (idx === 0 ? 0.12 : -0.06),
          restOutZ: side * (isArachnid ? 0.72 : 0.48) * abdomenBulk,
          isHind,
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

  root.scale.setScalar(scale);

  // Persistent animation state for spring-damped secondary motion
  let prevHeading = 0;
  let headingInitialized = false;
  let turnBend = 0;
  const tailYaw = new Float32Array(tailSegCount);
  const tailYawVel = new Float32Array(tailSegCount);

  return {
    root,
    bodyGroup,
    abdomenGroup,
    rearAbdomenPivot,
    eggSocket,
    headGroup,
    jawGroup,
    tailGroup,
    leftArm,
    rightArm,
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
      hitFlash,
      worldPos,
      headingAngle,
      groundHeightAt,
      eggLayProgress = 0,
      treadmillMode = false,
    }) => {
      const safeDt = Math.min(0.05, Math.max(0.001, dt));

      // 1. Egg-laying 1.2s crouch-and-arch curve (peaks around progress = 0.72)
      let archCurve = 0;
      if (eggLayProgress > 0 && eggLayProgress < 1) {
        if (eggLayProgress < 0.72) {
          archCurve = Math.sin((eggLayProgress / 0.72) * (Math.PI * 0.5));
        } else {
          archCurve = Math.cos(((eggLayProgress - 0.72) / 0.28) * (Math.PI * 0.5));
        }
      }

      // 2. Continuous idle breathing + crouch dip + gait bob
      const breathWave = Math.sin(time * 2.35);
      const bob = Math.sin(gaitPhase * 2) * 0.05 * speedRatio * (1 - archCurve * 0.7);
      bodyGroup.position.y = baseHipHeight * 0.92 + bob - archCurve * 0.24 + breathWave * 0.014;

      for (let i = 0; i < ribMeshes.length; i++) {
        const ribBreath = 1 + breathWave * 0.055;
        ribMeshes[i].scale.set(1, ribBreath, ribBreath);
      }
      for (let i = 0; i < abdomenMembranes.length; i++) {
        const memBreath = 1 + Math.sin(time * 2.35 - i * 0.45) * 0.05 + archCurve * 0.08;
        abdomenMembranes[i].scale.y =
          ((0.28 - (i / Math.max(1, segCount - 1)) * 0.02) * abdomenBulk) * 0.88 * memBreath;
      }

      // 3. Spring-damped turn bend across spine, head & multi-joint tail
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

      abdomenGroup.rotation.z = posture * 0.85 + breathWave * 0.022 - archCurve * 0.24;
      for (let i = 0; i < spinePivots.length; i++) {
        const t = i / Math.max(1, spinePivots.length - 1);
        spinePivots[i].rotation.y = turnBend * (0.28 + t * 0.42);
        // Arch the rear abdomen down toward ground during egg deposit
        if (i === spinePivots.length - 1) {
          spinePivots[i].rotation.z = archCurve * 0.48;
        } else {
          spinePivots[i].rotation.z = -archCurve * 0.06;
        }
      }

      headGroup.rotation.y = Math.sin(time * 1.4) * 0.08 - turnBend * 0.85;
      headGroup.rotation.z = archCurve * 0.14;

      // Multi-joint parent-child tail spring-damped whip wave
      const swayAmp = 0.16 + speedRatio * 0.13;
      for (let i = 0; i < tailPivots.length; i++) {
        const target =
          Math.sin(tailPhase - i * 0.72) * swayAmp +
          turnBend * (0.52 + i * 0.18);
        const stiffness = 62 - i * 8;
        const damping = 10.5;
        const force = (target - tailYaw[i]) * stiffness - tailYawVel[i] * damping;
        tailYawVel[i] += force * safeDt;
        tailYaw[i] += tailYawVel[i] * safeDt;
        tailPivots[i].rotation.y = tailYaw[i];
        tailPivots[i].rotation.z = Math.cos(tailPhase * 0.75 - i * 0.5) * 0.06 + (i === 0 ? -archCurve * 0.35 : 0.04);
      }

      // Jaw opens wide during thermal breath
      jawGroup.rotation.z = isBreathing ? -0.52 : -0.05 - Math.sin(time * 3) * 0.03;

      // Alternating claw slash in 3rd-person
      if (slashTimer > 0) {
        const swing = Math.sin((1 - slashTimer / 0.18) * Math.PI);
        if (slashDir >= 0) {
          rightArm.rotation.y = swing * 1.1;
          rightArm.rotation.z = swing * 0.45;
          leftArm.rotation.y = 0;
        } else {
          leftArm.rotation.y = -swing * 1.1;
          leftArm.rotation.z = swing * 0.45;
          rightArm.rotation.y = 0;
        }
      } else {
        leftArm.rotation.y = Math.sin(gaitPhase) * 0.22 * speedRatio;
        rightArm.rotation.y = -Math.sin(gaitPhase) * 0.22 * speedRatio;
        leftArm.rotation.z = archCurve * 0.22;
        rightArm.rotation.z = archCurve * 0.22;
      }

      // 4. Analytical 2-Bone Procedural Ground-Raycast IK Legs (zero foot sliding!)
      const useWorldIK = !treadmillMode && Boolean(worldPos) && Boolean(groundHeightAt);
      const yaw = root.rotation.y;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      // Local +X -> world (cosY, 0, -sinY); Local +Z -> world (sinY, 0, cosY)
      _ikRootFwd.set(cosY, 0, -sinY);
      _ikRootRight.set(sinY, 0, cosY);

      const strideLimit = 0.62 * scale;
      const stepHeight = (0.24 + speedRatio * 0.14) * scale;
      const rootX = worldPos ? worldPos.x : root.position.x;
      const rootY = worldPos ? worldPos.y : root.position.y;
      const rootZ = worldPos ? worldPos.z : root.position.z;

      for (let i = 0; i < ikLegs.length; i++) {
        const leg = ikLegs[i];
        const braceExtraZ = leg.isHind ? archCurve * leg.side * 0.24 : 0;
        const idealLocalX = leg.restOutX;
        const idealLocalZ = leg.restOutZ + braceExtraZ;

        if (useWorldIK && worldPos && groundHeightAt) {
          // Lead foot target slightly forward when moving
          const lead = speedRatio * 0.28 * scale;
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

          const gaitWave = Math.sin(gaitPhase + leg.phaseOffset);
          const drift = leg.plantedWorld.distanceTo(_ikIdealWorld);
          if (!leg.isStepping && (drift > strideLimit || (speedRatio > 0.08 && gaitWave > 0.55 && drift > 0.12 * scale))) {
            leg.isStepping = true;
            leg.stepProgress = 0;
            leg.stepStartWorld.copy(leg.plantedWorld);
            leg.stepTargetWorld.copy(_ikIdealWorld);
          }

          if (leg.isStepping) {
            leg.stepProgress = Math.min(1, leg.stepProgress + safeDt * (4.8 + speedRatio * 5.2));
            const t = leg.stepProgress;
            _ikFootWorld.lerpVectors(leg.stepStartWorld, leg.stepTargetWorld, t);
            _ikFootWorld.y += Math.sin(t * Math.PI) * stepHeight;
            if (leg.stepProgress >= 1) {
              leg.isStepping = false;
              leg.plantedWorld.copy(leg.stepTargetWorld);
            }
          } else {
            // Foot stays locked on terrain surface
            leg.plantedWorld.y = groundHeightAt(leg.plantedWorld.x, leg.plantedWorld.z);
            _ikFootWorld.copy(leg.plantedWorld);
          }

          // Compute hip world position analytically
          const hipBaseY = rootY + bodyGroup.position.y * scale - 0.08 * scale;
          _ikHipWorld.set(
            rootX + _ikRootFwd.x * (leg.hipLocalX * scale) + _ikRootRight.x * (leg.hipLocalZ * scale),
            hipBaseY,
            rootZ + _ikRootFwd.z * (leg.hipLocalX * scale) + _ikRootRight.z * (leg.hipLocalZ * scale)
          );
          _ikRel.subVectors(_ikFootWorld, _ikHipWorld);
          // Transform relative delta into unscaled root local frame
          _ikInvQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -yaw);
          _ikRel.applyQuaternion(_ikInvQuat).divideScalar(scale);
        } else {
          // Specimen / treadmill gait cycle (EvolutionModal & title screen)
          const cycle = gaitPhase + leg.phaseOffset;
          const swing = Math.sin(cycle) * 0.24 * (0.15 + speedRatio * 0.85);
          const lift = Math.max(0, Math.cos(cycle)) * 0.16 * speedRatio;
          const hipYLocal = bodyGroup.position.y - 0.08;
          _ikRel.set(
            idealLocalX - leg.hipLocalX + swing,
            -hipYLocal + lift,
            idealLocalZ - leg.hipLocalZ
          );
        }

        // Solve 2-bone analytical IK in hip space:
        // Hip aims femur outward/downward along radial plane; knee bends downward into tibia
        const dx = _ikRel.x;
        const dy = _ikRel.y;
        const dz = _ikRel.z;
        const horiz = Math.hypot(dx, dz);
        const reach = THREE.MathUtils.clamp(
          Math.hypot(horiz, dy),
          Math.abs(leg.tibiaLen - leg.femurLen) + 0.08,
          leg.femurLen + leg.tibiaLen - 0.04
        );

        const L1 = leg.femurLen;
        const L2 = leg.tibiaLen;
        const cosKnee = THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - reach * reach) / (2 * L1 * L2), -0.98, 0.98);
        const kneeInterior = Math.acos(cosKnee); // angle between femur & tibia

        const cosAlpha = THREE.MathUtils.clamp((L1 * L1 + reach * reach - L2 * L2) / (2 * L1 * reach), -0.98, 0.98);
        const alpha = Math.acos(cosAlpha);

        // Angle of target vector from straight down (-Y) toward outward horizontal
        const targetPitchFromDown = Math.atan2(horiz, -dy);
        // Femur angles further outward (+alpha) so knee bows naturally upward like an arthropod/predator leg
        const femurPitch = targetPitchFromDown + alpha * 0.88;

        // Yaw hip around Y so +Z points radially outward in (dx, dz)
        const outYaw = Math.atan2(dx, dz);
        leg.hipPivot.rotation.set(-femurPitch, outYaw, 0, 'YXZ');
        leg.kneePivot.rotation.set(Math.PI - kneeInterior, 0, 0);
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
    eggLayProgress?: number;
  }) => void;
  dispose: () => void;
}

/**
 * First-person predator forelimbs + jaw rig attached to camera (local -Z is forward).
 */
export function buildFirstPersonRig(
  appearance: CharacterAppearance,
  evolution: EvolutionState,
  textures?: SharedTextures
): FirstPersonRig {
  const form = resolveEvolvedForm(evolution);
  const carapaceHex = form === 'stalker_arachnid' ? '#171321' : appearance.carapaceColor;
  const accentHex = form === 'pyre_maw' ? '#fb923c' : appearance.accentColor;
  const glowHex = form === 'pyre_maw' ? '#fde047' : appearance.glowColor;

  const armMat = new THREE.MeshPhysicalMaterial({
    color: carapaceHex,
    map: textures?.chitin ?? null,
    bumpMap: textures?.chitinBump ?? null,
    bumpScale: 0.025,
    roughnessMap: textures?.chitinRough ?? null,
    roughness: form === 'stalker_arachnid' ? 0.14 : 0.18,
    metalness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });
  const fleshMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(carapaceHex).lerp(new THREE.Color('#5b2833'), 0.42),
    bumpMap: textures?.fleshBump ?? null,
    bumpScale: 0.035,
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 0.54,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: form === 'pyre_maw' ? '#ea580c' : '#000000',
    emissiveIntensity: form === 'pyre_maw' ? 0.65 : 0,
    bumpMap: textures?.rockBump ?? null,
    bumpScale: 0.03,
    roughnessMap: textures?.rockRough ?? null,
    roughness: 0.78,
    metalness: 0.18,
  });
  const emberMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const root = new THREE.Group();

  const makeFPArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.42, -0.34, -0.52);

    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(form === 'brood_matriarch' ? 0.088 : 0.068, 0.42, 5, 8),
      armMat
    );
    forearm.rotation.x = Math.PI * 0.48;
    forearm.rotation.z = side * -0.22;
    forearm.position.set(side * -0.06, 0.02, -0.16);
    pivot.add(forearm);

    const wristJoint = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), fleshMat);
    wristJoint.position.set(side * -0.08, 0.02, -0.34);
    pivot.add(wristJoint);

    // Brood Matriarch heavy spiked gauntlet plates
    if (form === 'brood_matriarch' || appearance.features.shoulderPlates) {
      const gauntlet = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), armMat);
      gauntlet.scale.set(0.9, 0.8, 1.4);
      gauntlet.position.set(side * -0.09, 0.08, -0.22);
      pivot.add(gauntlet);
      for (let s = 0; s < 2; s++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.14, 5), clawMat);
        spike.rotation.x = -0.35;
        spike.position.set(side * -0.09, 0.15, -0.15 - s * 0.11);
        pivot.add(spike);
      }
    }

    // Pyre-Maw glowing thermal veins along wrist
    if (form === 'pyre_maw') {
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.28), emberMat);
      vein.position.set(side * -0.08, 0.075, -0.2);
      pivot.add(vein);
    }

    // Claws pointing forward toward -Z
    const clawCount = appearance.clawStyle === 'scythe' ? 2 : 3;
    for (let c = 0; c < clawCount; c++) {
      const offset = (c - (clawCount - 1) * 0.5) * 0.055;
      const len = appearance.clawStyle === 'scythe' ? 0.36 : appearance.clawStyle === 'crusher' ? 0.24 : 0.29;
      const rad = appearance.clawStyle === 'crusher' ? 0.028 : 0.018;
      const talon = new THREE.Mesh(new THREE.ConeGeometry(rad, len, 5), clawMat);
      talon.rotation.x = -Math.PI * 0.44;
      talon.rotation.z = side * 0.18;
      talon.position.set(side * -0.1 + offset, 0.04, -0.44);
      pivot.add(talon);
    }

    // Stalker-Arachnid extra side spider-limbs visible at outer screen edges!
    if (form === 'stalker_arachnid') {
      const spiderLeg = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.55, 5), clawMat);
      spiderLeg.rotation.x = -Math.PI * 0.38;
      spiderLeg.rotation.z = side * 0.65;
      spiderLeg.position.set(side * 0.28, 0.08, -0.22);
      pivot.add(spiderLeg);
    }

    return pivot;
  };

  const leftArm = makeFPArm(-1);
  const rightArm = makeFPArm(1);
  root.add(leftArm, rightArm);

  // Bottom-center predator lower jaw / mandible ridge for Thermal Breath eruption
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.36, -0.45);
  root.add(jawGroup);

  for (const side of [-1, 1]) {
    const jawFang = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.18, 5), clawMat);
    jawFang.rotation.x = -Math.PI * 0.36;
    jawFang.rotation.z = side * -0.22;
    jawFang.position.set(side * 0.1, 0.04, -0.06);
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
      eggLayProgress = 0,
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

      // Jaw opens and rises slightly into bottom-center FOV when breathing fire/acid
      jawGroup.position.y = isBreathing ? -0.31 : -0.41;
      jawGroup.rotation.x = isBreathing ? -0.28 + Math.sin(time * 24) * 0.04 : 0.15;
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

  // Stump remains permanently at ground pivot
  const stumpGroup = new THREE.Group();
  const stumpMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusMeters * 0.42, radiusMeters * 0.58, 0.75, 8),
    trunkMat
  );
  stumpMesh.position.y = 0.37;
  stumpMesh.castShadow = true;
  stumpMesh.receiveShadow = true;
  stumpGroup.add(stumpMesh);

  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2 + 0.3;
    const buttress = new THREE.Mesh(
      new THREE.ConeGeometry(radiusMeters * 0.24, 0.95, 5),
      trunkMat
    );
    buttress.position.set(Math.cos(a) * radiusMeters * 0.44, 0.32, Math.sin(a) * radiusMeters * 0.44);
    buttress.rotation.z = -Math.cos(a) * 0.4;
    buttress.rotation.x = Math.sin(a) * 0.4;
    buttress.castShadow = true;
    buttress.receiveShadow = true;
    stumpGroup.add(buttress);
  }
  root.add(stumpGroup);

  // Upper trunk + multi-tier canopy pivot (wobbles on hit and topples when felled)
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
    const box = new THREE.Mesh(new THREE.BoxGeometry(radiusMeters * 1.45, heightMeters, radiusMeters * 1.45), woodMat);
    box.position.y = heightMeters * 0.5;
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
      const stake = new THREE.Mesh(new THREE.ConeGeometry(0.16, heightMeters * 1.25, 6), woodMat);
      stake.position.set(i * radiusMeters * 0.55, heightMeters * 0.55, 0);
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
    const roofMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughnessMap: textures.rockRough, roughness: 0.72 });
    const lampMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 1.5 });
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
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(radiusMeters * 0.85, radiusMeters, 0.5, 6), stoneMat);
    plinth.position.y = 0.25;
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
  } else {
    // Fern cluster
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
  };
  const pal = colorMap[kind];
  const orbMat = new THREE.MeshPhysicalMaterial({
    color: pal.body,
    emissive: pal.glow,
    emissiveIntensity: kind === 'apex_core' ? 1.8 : 0.85,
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
  animate: (time: number, gaitPhase: number, aiState: string, hitFlash: number, burnTimer: number) => void;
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
  }

  const mainMat = new THREE.MeshStandardMaterial({
    color: primary,
    map: textures.chitin,
    bumpMap: textures.chitinBump,
    bumpScale: 0.03,
    roughnessMap: textures.chitinRough,
    roughness: kind === 'hunter' ? 0.36 : 0.42,
    metalness: kind === 'hunter' ? 0.45 : 0.15,
  });
  const accMat = new THREE.MeshStandardMaterial({
    color: accent,
    bumpMap: textures.rockBump,
    bumpScale: 0.03,
    roughness: 0.72,
    metalness: 0.15,
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: eye, emissive: eye, emissiveIntensity: 1.5 });

  let spotlight: THREE.Mesh | undefined;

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

  return {
    root,
    body,
    spotlight,
    animate: (time, gaitPhase, aiState, hitFlash, burnTimer) => {
      body.position.y = Math.abs(Math.sin(gaitPhase)) * 0.12;
      body.rotation.z = aiState === 'windup' ? 0.22 : Math.sin(time * 2) * 0.03;
      if (hitFlash > 0) {
        mainMat.emissive.set('#ffffff');
        mainMat.emissiveIntensity = 0.6;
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
 * Builds Brood allies.
 * Eyeless Acoustic Hunter Drones have a smooth armored faceplate (NO eyes) + flared acoustic ear-crests!
 */
export function buildAlly3D(
  variant: 'skirmisher' | 'spitter' | 'drone',
  matured: boolean,
  textures: SharedTextures
): THREE.Group {
  const group = new THREE.Group();
  const isDrone = variant === 'drone';
  const mainMat = new THREE.MeshPhysicalMaterial({
    color: isDrone ? '#0f3940' : variant === 'spitter' ? '#365314' : '#164e63',
    map: textures.chitin,
    bumpMap: textures.chitinBump,
    bumpScale: 0.025,
    roughnessMap: textures.chitinRough,
    roughness: 0.24,
    metalness: 0.22,
    clearcoat: 0.72,
  });
  const accMat = new THREE.MeshStandardMaterial({
    color: isDrone ? '#a5f3fc' : variant === 'spitter' ? '#a3e635' : '#67e8f9',
    emissive: isDrone ? '#0891b2' : '#000000',
    emissiveIntensity: isDrone ? 0.4 : 0,
    roughness: 0.45,
  });

  const s = isDrone && matured ? 0.62 : 0.46;
  const torso = new THREE.Mesh(new THREE.SphereGeometry(s * 0.72, 10, 8), mainMat);
  torso.scale.set(1.35, 0.78, 0.95);
  torso.position.y = s * 0.72;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(s * 0.44, 10, 8), mainMat);
  head.scale.set(1.2, 0.85, 0.95);
  head.position.set(s * 0.85, s * 0.78, 0);
  group.add(head);

  if (isDrone) {
    // Eyeless Acoustic Plate + Flared Sonar Crest Antennae (explicitly NO eyes!)
    const crestPlate = new THREE.Mesh(new THREE.ConeGeometry(s * 0.34, s * 0.72, 6), accMat);
    crestPlate.scale.set(0.35, 1, 1.35);
    crestPlate.rotation.z = 0.55;
    crestPlate.position.set(s * 0.55, s * 1.05, 0);
    group.add(crestPlate);

    for (const side of [-1, 1]) {
      const earCrest = new THREE.Mesh(new THREE.ConeGeometry(s * 0.1, s * 0.65, 5), accMat);
      earCrest.rotation.x = side * -0.65;
      earCrest.rotation.z = 0.35;
      earCrest.position.set(s * 0.68, s * 1.05, side * s * 0.42);
      group.add(earCrest);
    }
  } else {
    const eyeMat = new THREE.MeshStandardMaterial({
      color: variant === 'spitter' ? '#bef264' : '#67e8f9',
      emissive: variant === 'spitter' ? '#a3e635' : '#22d3ee',
      emissiveIntensity: 1.5,
    });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(s * 0.1, 6, 6), eyeMat);
      eye.position.set(s * 1.15, s * 0.88, side * s * 0.22);
      group.add(eye);
    }
  }

  for (const side of [-1, 1]) {
    for (const xOff of [-0.35, 0.3]) {
      const leg = new THREE.Mesh(new THREE.ConeGeometry(s * 0.11, s * 0.75, 5), accMat);
      leg.rotation.z = Math.PI;
      leg.rotation.x = side * -0.45;
      leg.position.set(xOff * s, s * 0.35, side * s * 0.65);
      group.add(leg);
    }
  }

  return group;
}

export function buildEgg3D(variant: 'skirmisher' | 'spitter' | 'drone', textures?: SharedTextures): THREE.Group {
  const group = new THREE.Group();
  const isDrone = variant === 'drone';
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: isDrone ? '#134e5e' : variant === 'spitter' ? '#3f6212' : '#0e7490',
    emissive: isDrone ? '#22d3ee' : variant === 'spitter' ? '#84cc16' : '#0284c7',
    emissiveIntensity: 0.42,
    bumpMap: textures?.fleshBump ?? null,
    bumpScale: 0.035,
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 0.16,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const egg = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), shellMat);
  egg.scale.set(0.88, 1.32, 0.88);
  egg.position.y = 0.56;
  egg.castShadow = true;
  egg.receiveShadow = true;
  group.add(egg);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 14), shellMat);
  ring.rotation.x = Math.PI * 0.5;
  ring.position.y = 0.28;
  group.add(ring);
  return group;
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

  const floor = new THREE.Mesh(new THREE.CylinderGeometry(radiusMeters, radiusMeters, 0.14, 24), floorMat);
  floor.position.y = 0.07;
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
