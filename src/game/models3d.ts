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

  // Organic Fleshy Joint & Rib-Cage Membrane Maps (Linear Bump + Roughness)
  const fleshBump = makeTex((ctx, w, h) => {
    ctx.fillStyle = '#7e7e7e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(195,195,195,0.42)';
    ctx.lineWidth = 2.0;
    for (let i = 0; i < 24; i++) {
      const y = (i * 11) % h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        w * 0.33,
        y + (i % 2 === 0 ? 1 : -1) * 9,
        w * 0.66,
        y - (i % 2 === 0 ? 1 : -1) * 9,
        w,
        y
      );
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
    chitin,
    chitinBump,
    chitinRough,
    fleshBump,
    fleshRough,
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
      chitin.dispose();
      chitinBump.dispose();
      chitinRough.dispose();
      fleshBump.dispose();
      fleshRough.dispose();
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
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

export type PreviewAnimationMode = 'idle' | 'walk' | 'maw_bloom' | 'tail_slam' | 'egg_lay';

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
  eggLayProgress?: number;
  treadmillMode?: boolean;
  previewAnim?: PreviewAnimationMode;
  showRigGuides?: boolean;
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

function buildRaptorialForelimb(
  side: -1 | 1,
  armMat: THREE.Material,
  fleshMat: THREE.Material,
  clawMat: THREE.Material,
  boneMat: THREE.Material,
  scale = 1
): RaptorialArmHandle {
  const shoulder = new THREE.Group();

  const shoulderSocket = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 8, 6), fleshMat);
  shoulder.add(shoulderSocket);

  // Humerus angled down/forward
  const humerus = new THREE.Mesh(new THREE.CapsuleGeometry(0.095 * scale, 0.34 * scale, 4, 8), armMat);
  humerus.rotation.z = Math.PI * 0.28;
  humerus.position.set(0.16 * scale, -0.11 * scale, side * 0.04 * scale);
  humerus.castShadow = true;
  shoulder.add(humerus);

  const elbow = new THREE.Group();
  elbow.position.set(0.3 * scale, -0.2 * scale, side * 0.08 * scale);
  shoulder.add(elbow);

  const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.082 * scale, 8, 6), fleshMat);
  elbow.add(elbowJoint);

  // Raptorial armored forearm angled forward-upward like a mantis/raptor strike arm
  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.092 * scale, 0.38 * scale, 4, 8), armMat);
  forearm.rotation.z = Math.PI * 0.56;
  forearm.position.set(0.22 * scale, 0.05 * scale, 0);
  forearm.castShadow = true;
  elbow.add(forearm);

  // Serrated raptorial forearm spurs
  for (let i = 0; i < 3; i++) {
    const spur = new THREE.Mesh(new THREE.ConeGeometry(0.022 * scale, 0.1 * scale, 4), boneMat);
    spur.rotation.z = -Math.PI * 0.72;
    spur.position.set((0.12 + i * 0.11) * scale, -0.04 * scale, 0);
    elbow.add(spur);
  }

  const wrist = new THREE.Group();
  wrist.position.set(0.44 * scale, 0.1 * scale, 0);
  elbow.add(wrist);

  const palm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.105 * scale, 0), armMat);
  palm.scale.set(1.25, 0.85, 0.9);
  palm.position.set(0.08 * scale, 0, 0);
  wrist.add(palm);

  // 2-FINGER RAPTORIAL HOOKED CLAWS (signature 2-finger raptorial forelimb from model sheet)
  for (const fingerIdx of [-1, 1]) {
    const fingerRoot = new THREE.Group();
    fingerRoot.position.set(0.14 * scale, 0, fingerIdx * 0.068 * scale);
    fingerRoot.rotation.y = fingerIdx * 0.16;
    wrist.add(fingerRoot);

    const phalanx = new THREE.Mesh(new THREE.CapsuleGeometry(0.032 * scale, 0.18 * scale, 4, 6), armMat);
    phalanx.rotation.z = Math.PI * 0.44;
    phalanx.position.set(0.09 * scale, -0.02 * scale, 0);
    fingerRoot.add(phalanx);

    const hookedTalon = new THREE.Mesh(new THREE.ConeGeometry(0.036 * scale, 0.32 * scale, 5), clawMat);
    hookedTalon.rotation.z = -Math.PI * 0.68;
    hookedTalon.position.set(0.26 * scale, -0.11 * scale, 0);
    hookedTalon.castShadow = true;
    fingerRoot.add(hookedTalon);
  }

  // Inner opposable dewclaw spur
  const thumbSpur = new THREE.Mesh(new THREE.ConeGeometry(0.024 * scale, 0.14 * scale, 4), boneMat);
  thumbSpur.rotation.z = -Math.PI * 0.85;
  thumbSpur.position.set(0.1 * scale, -0.07 * scale, -side * 0.06 * scale);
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
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 * scale, 0.36 * scale, 4, 8), armMat);
  upper.rotation.z = Math.PI * 0.35;
  upper.position.set(0.18 * scale, -0.08 * scale, 0);
  upper.castShadow = true;
  shoulder.add(upper);

  const elbow = new THREE.Group();
  elbow.position.set(0.34 * scale, -0.1 * scale, 0);
  shoulder.add(elbow);

  const elbowTendon = new THREE.Mesh(new THREE.SphereGeometry(0.085 * scale, 8, 6), fleshMat);
  elbow.add(elbowTendon);

  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.095 * scale, 0.38 * scale, 4, 8), armMat);
  forearm.rotation.z = Math.PI * 0.45;
  forearm.position.set(0.16 * scale, 0, 0);
  forearm.castShadow = true;
  elbow.add(forearm);

  const wrist = new THREE.Group();
  wrist.position.set(0.38 * scale, 0, 0);
  elbow.add(wrist);

  if (style === 'crusher') {
    const gauntlet = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17 * scale, 0), armMat);
    gauntlet.scale.set(1.3, 0.9, 1.0);
    gauntlet.castShadow = true;
    wrist.add(gauntlet);
    for (let i = -1; i <= 1; i++) {
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.042 * scale, 0.28 * scale, 5), clawMat);
      talon.rotation.z = -Math.PI * 0.52;
      talon.position.set(0.2 * scale, -0.01 * scale, i * 0.085 * scale);
      talon.castShadow = true;
      wrist.add(talon);
    }
  } else if (style === 'scythe') {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, 0.56 * scale, 5), clawMat);
    blade.scale.set(0.5, 1, 1.6);
    blade.rotation.z = -Math.PI * 0.62;
    blade.position.set(0.2 * scale, -0.06 * scale, 0);
    blade.castShadow = true;
    wrist.add(blade);
  } else {
    for (let i = -1; i <= 1; i++) {
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.032 * scale, 0.36 * scale, 5), clawMat);
      talon.rotation.z = -Math.PI * 0.56;
      talon.rotation.y = i * 0.14;
      talon.position.set(0.16 * scale, -0.01 * scale, i * 0.068 * scale);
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
 * Implements full model-sheet anatomy: Demogorgon 5-petal Maw, Crest & Neck Fin Frills, Sensing Eyes,
 * Added Mid-Body + Short Arms, Rib-Cage Membrage, Curved Dorsal Spikes, Spider-Like Mid-Limbs,
 * Elongated Brood Sac + Egg Contents + Serrated Rear Scales, Spiky Segmented Tail + Bone Mace,
 * Raptorial 2-Finger Forelimbs, Digitigrade Hind Legs + Non-Slip Pad Grip, and blue IK Rig Guides.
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

  const carapaceHex = form === 'stalker_arachnid' ? '#171321' : appearance.carapaceColor;
  const accentHex = form === 'pyre_maw' ? '#fb923c' : appearance.accentColor;
  const glowHex = form === 'pyre_maw' ? '#fde047' : appearance.glowColor;

  // 1. Glossy wet dark chitin plates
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

  // 2. Matte ridged dorsal spikes, bone mace, claws, and teeth
  const spikeColor = new THREE.Color(accentHex).lerp(new THREE.Color('#272220'), 0.2);
  const spikeMat = new THREE.MeshStandardMaterial({
    color: spikeColor,
    bumpMap: textures?.rockBump ?? null,
    bumpScale: 0.036,
    roughnessMap: textures?.rockRough ?? null,
    roughness: 0.84,
    metalness: 0.06,
  });

  const boneMat = new THREE.MeshStandardMaterial({
    color: '#d8d2c5',
    bumpMap: textures?.rockBump ?? null,
    bumpScale: 0.03,
    roughnessMap: textures?.rockRough ?? null,
    roughness: 0.78,
    metalness: 0.04,
  });

  // 3. Organic fleshy joint & rib-cage membrage materials
  const fleshColor = new THREE.Color(carapaceHex).lerp(new THREE.Color('#5b2833'), 0.42);
  const fleshMat = new THREE.MeshStandardMaterial({
    color: fleshColor,
    bumpMap: textures?.fleshBump ?? null,
    bumpScale: 0.04,
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 0.54,
    metalness: 0.03,
  });

  const ribMembraneMat = new THREE.MeshPhysicalMaterial({
    color: torsoCfg.ribMembraneColor,
    emissive: new THREE.Color(torsoCfg.ribMembraneColor).multiplyScalar(0.18),
    bumpMap: textures?.fleshBump ?? null,
    bumpScale: 0.045,
    roughnessMap: textures?.fleshRough ?? null,
    roughness: 0.36,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  });

  const finMat = new THREE.MeshPhysicalMaterial({
    color: faceCfg.finColor,
    emissive: new THREE.Color(faceCfg.finColor).multiplyScalar(0.22),
    bumpMap: textures?.fleshBump ?? null,
    bumpScale: 0.025,
    roughness: 0.32,
    clearcoat: 0.6,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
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

  const pupilMat = new THREE.MeshStandardMaterial({
    color: faceCfg.pupilColor,
    emissive: faceCfg.pupilColor,
    emissiveIntensity: 1.75,
    roughness: 0.12,
  });

  const sacMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(abdCfg.eggColor).lerp(new THREE.Color(carapaceHex), 0.45),
    emissive: form === 'pyre_maw' ? '#f97316' : abdCfg.eggColor,
    emissiveIntensity: abdCfg.broodContents === 'empty' ? 0.18 : 0.55,
    bumpMap: textures?.fleshBump ?? null,
    bumpScale: 0.032,
    roughness: 0.22,
    clearcoat: 0.85,
    transparent: true,
    opacity: abdCfg.broodContents === 'empty' ? 0.92 : 0.58,
  });

  const eggMat = new THREE.MeshPhysicalMaterial({
    color: abdCfg.eggColor,
    emissive: abdCfg.eggColor,
    emissiveIntensity: abdCfg.broodContents === 'hatching' ? 1.15 : 0.65,
    bumpMap: abdCfg.eggTexture === 'veined' ? (textures?.fleshBump ?? null) : null,
    bumpScale: 0.035,
    roughness: abdCfg.eggTexture === 'crystalline' ? 0.1 : abdCfg.eggTexture === 'smooth' ? 0.14 : 0.28,
    metalness: abdCfg.eggTexture === 'crystalline' ? 0.25 : 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    flatShading: abdCfg.eggTexture === 'crystalline',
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
    bumpScale: 0.04,
    roughness: 0.92,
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
    const sz = (0.32 - t * 0.02) * (i === segCount - 1 ? abdomenBulk : 1.0);

    // Inner organic membrane / Rib-Cage Membrage on thorax segments
    const useRibMembrane = i < segCount - 1 && torsoCfg.ribMembraneVisible;
    const membrane = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 14, 10),
      useRibMembrane ? ribMembraneMat : fleshMat
    );
    membrane.scale.set(sx * 1.02, sy * 0.88, sz * 0.96);
    membrane.position.set(0, -sy * 0.12, 0);
    membrane.castShadow = true;
    pivot.add(membrane);
    abdomenMembranes.push(membrane);
    if (useRibMembrane) ribMembraneMeshes.push(membrane);

    // Glossy dorsal chitin carapace shell (split slightly at ribcage so exposed red membrane shows cleanly!)
    const carapace = new THREE.Mesh(
      new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, useRibMembrane ? Math.PI * 0.48 : Math.PI * 0.64),
      chitinMat
    );
    carapace.scale.set(sx, sy, sz);
    carapace.position.set(0, 0.04, 0);
    carapace.castShadow = true;
    pivot.add(carapace);

    // Sculpted ribcage arches wrapping the exposed red fleshy rib membrane
    if (i < segCount - 1) {
      for (const ribSide of [-1, 1]) {
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(sz * 0.88, 0.034, 6, 12, Math.PI * 0.82),
          boneMat
        );
        rib.rotation.y = Math.PI * 0.5;
        rib.rotation.x = ribSide * 0.36 + Math.PI * 0.1;
        rib.position.set(0.05, -0.02, ribSide * 0.02);
        pivot.add(rib);
        ribMeshes.push(rib);
      }
    }

    // Chitin ridge plates
    if (appearance.features.chitinPlates || form === 'brood_matriarch') {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(sx * 1.15, 0.075, sz * 1.45), accentArmorMat);
      plate.position.set(0, sy * 0.84, 0);
      plate.rotation.z = -0.12;
      plate.castShadow = true;
      pivot.add(plate);
    }
  }

  // Procedural Dorsal & Bilateral Left/Right Flank Spikes along torso & extended abdomen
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
      spikeRoot.position.set(localOffset, 0.27, 0);
      spikeRoot.rotation.z = torsoCfg.dorsalSpikeCurve * 0.85;
      host.add(spikeRoot);

      const baseCone = new THREE.Mesh(new THREE.ConeGeometry(0.05, spineH * 0.62, 5), spikeMat);
      baseCone.position.y = spineH * 0.3;
      baseCone.castShadow = true;
      spikeRoot.add(baseCone);

      const tipCone = new THREE.Mesh(new THREE.ConeGeometry(0.028, spineH * 0.52, 5), spikeMat);
      tipCone.position.set(-torsoCfg.dorsalSpikeCurve * spineH * 0.18, spineH * 0.72, 0);
      tipCone.rotation.z = torsoCfg.dorsalSpikeCurve * 0.7;
      spikeRoot.add(tipCone);

      // Bilateral Left (-Z) and Right (+Z) lateral flank spikes hugging the torso & abdomen
      const flankSegZ = (0.32 - frac * 0.02) * (segIdx === spinePivots.length - 1 ? abdomenBulk : 1.0);
      for (const side of [-1, 1] as const) {
        const flankSpike = new THREE.Mesh(
          new THREE.ConeGeometry(0.026, spineH * 0.56, 4),
          spikeMat
        );
        flankSpike.rotation.x = side * 0.78;
        flankSpike.rotation.z = 0.38 + torsoCfg.dorsalSpikeCurve * 0.45;
        flankSpike.position.set(localOffset, 0.1, side * flankSegZ * 0.76);
        flankSpike.castShadow = true;
        host.add(flankSpike);
      }
    }
  }

  const rearAbdomenPivot = spinePivots[spinePivots.length - 1];

  // =========================================================================
  // 2. ELONGATED ABDOMEN (BROOD SAC) + LEFT/RIGHT LOBES, EGGS & FLANK SCALES
  // =========================================================================
  const sacWidth = abdCfg.broodSacWidth;
  const sacDepth = abdCfg.broodSacDepth;
  const sacSym = abdCfg.broodSacSymmetry;
  const sacProx = abdCfg.broodSacProximity;

  const broodSacGroup = new THREE.Group();
  broodSacGroup.position.set(
    -0.22 * abdLen + sacProx * 0.62 * abdLen,
    -0.025 - (sacDepth - 1.0) * 0.04,
    sacSym * 0.12 * sacWidth
  );
  rearAbdomenPivot.add(broodSacGroup);

  const sacMult = abdCfg.broodContents === 'empty' ? 0.68 : abdCfg.broodContents === 'hatching' ? 1.16 : 1.0;
  const broodSacMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32 * abdomenBulk, 16, 12), sacMat);
  broodSacMesh.scale.set(1.58 * abdLen, 0.76 * sacMult * sacDepth, 0.88 * sacMult * sacWidth);
  broodSacMesh.position.set(-0.1 * abdLen, -0.04 * sacDepth, 0);
  broodSacMesh.castShadow = true;
  broodSacGroup.add(broodSacMesh);
  abdomenMembranes.push(broodSacMesh);

  // Bilateral Left (-Z) and Right (+Z) Brood Sac Lobes scaled simultaneously by width/depth and balanced by symmetry
  for (const side of [-1, 1] as const) {
    const sideBias = side < 0 ? 1 - sacSym * 0.65 : 1 + sacSym * 0.65;
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.22 * abdomenBulk, 14, 10), sacMat);
    lobe.scale.set(
      1.36 * abdLen * (0.92 + 0.08 * sideBias),
      0.7 * sacMult * sacDepth * sideBias,
      0.76 * sacMult * sacWidth * sideBias
    );
    lobe.position.set(
      -0.09 * abdLen,
      -0.055 * sacDepth,
      side * 0.15 * abdomenBulk * sacWidth
    );
    lobe.castShadow = true;
    broodSacGroup.add(lobe);
    abdomenMembranes.push(lobe);
  }

  // Dorsal armored carapace hood tapering smoothly across the extended abdomen
  const abdCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.31 * abdomenBulk, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
    chitinMat
  );
  abdCap.scale.set(1.52 * abdLen, 0.68, 0.86 * (0.7 + 0.3 * sacWidth));
  abdCap.position.set(-0.08 * abdLen, 0.08, 0);
  abdCap.castShadow = true;
  broodSacGroup.add(abdCap);

  // Bilateral Left (-Z) and Right (+Z) lateral scale-spines placed snugly along the extended abdomen
  for (let af = 0; af < 4; af++) {
    const ax = (0.14 - af * 0.17) * abdLen;
    const radScale = 1 - af * 0.15;
    for (const side of [-1, 1] as const) {
      const latScale = new THREE.Mesh(
        new THREE.ConeGeometry(0.052 * radScale, 0.2 * abdCfg.rearScaleLength, 4),
        accentArmorMat
      );
      latScale.scale.set(1.0, 1.0, 0.34);
      latScale.rotation.z = Math.PI * 0.44;
      latScale.rotation.x = side * 0.82;
      latScale.position.set(
        ax,
        0.04,
        side * 0.21 * abdomenBulk * radScale * (0.65 + 0.35 * sacWidth)
      );
      broodSacGroup.add(latScale);
    }
  }

  const broodEggMeshes: THREE.Mesh[] = [];
  if (abdCfg.broodContents !== 'empty') {
    const eggGeo =
      abdCfg.eggTexture === 'crystalline'
        ? new THREE.OctahedronGeometry(0.082 * abdomenBulk, 0)
        : new THREE.SphereGeometry(0.08 * abdomenBulk, 10, 8);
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
      broodSacGroup.add(egg);
      broodEggMeshes.push(egg);
    }
  }

  // Rear Scales at base of tail on Left, Center, and Right (tucked slightly nearer to the abdomen)
  const rearScalesGroup = new THREE.Group();
  rearScalesGroup.position.set(-0.36 * abdLen, 0.06, 0);
  rearAbdomenPivot.add(rearScalesGroup);
  const scalePlateCount = 6;
  for (let rs = 0; rs < scalePlateCount; rs++) {
    const a = ((rs / (scalePlateCount - 1)) - 0.5) * Math.PI * 1.12;
    const len = 0.24 * abdCfg.rearScaleLength;
    const scalePlate = new THREE.Mesh(new THREE.ConeGeometry(0.082, len, 4), accentArmorMat);
    scalePlate.scale.set(1.0, 1.0, 0.32);
    scalePlate.rotation.z = Math.PI * 0.42;
    scalePlate.rotation.x = a;
    scalePlate.position.set(-0.06, Math.cos(a) * 0.12, Math.sin(a) * 0.19 * abdomenBulk);
    rearScalesGroup.add(scalePlate);

    if (abdCfg.rearScaleSerration > 0.15) {
      const toothCount = abdCfg.rearScaleSerration > 0.6 ? 2 : 1;
      for (let st = 0; st < toothCount; st++) {
        const barb = new THREE.Mesh(
          new THREE.ConeGeometry(0.022, 0.09 * abdCfg.rearScaleSerration, 4),
          boneMat
        );
        barb.rotation.z = Math.PI * 0.35;
        barb.position.set(
          -0.06 - st * 0.07,
          Math.cos(a) * 0.17,
          Math.sin(a) * 0.21 * abdomenBulk
        );
        rearScalesGroup.add(barb);
      }
    }
  }

  // Posterior underside Egg Spawn Socket + Ovipositor Gland
  const eggSocket = new THREE.Group();
  eggSocket.name = 'rearAbdomenEggSocket';
  eggSocket.position.set(-0.34 * abdLen, -0.2 * abdomenBulk, 0);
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

  // =========================================================================
  // 3. ADDED MID-BODY (NEW SEGMENT) + SHORT ARMS (BETWEEN NECK & MAIN TORSO)
  // =========================================================================
  const midBodyPivot = new THREE.Group();
  const midLen = midCfg.enabled ? 0.38 * midCfg.segmentLength : 0.05;
  midBodyPivot.position.set(0.42, 0.04, 0);
  bodyGroup.add(midBodyPivot);

  const shortArmPairs: Array<{ shoulder: THREE.Group; forearm: THREE.Group; side: -1 | 1 }> = [];

  if (midCfg.enabled) {
    const midShell = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), chitinMat);
    midShell.scale.set(1.18 * midCfg.segmentLength, 0.86, 0.96);
    midShell.position.set(midLen * 0.42, 0.02, 0);
    midShell.castShadow = true;
    midBodyPivot.add(midShell);

    const midFlesh = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), fleshMat);
    midFlesh.scale.set(1.1 * midCfg.segmentLength, 0.74, 0.88);
    midFlesh.position.set(midLen * 0.42, -0.05, 0);
    midBodyPivot.add(midFlesh);

    const midPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.24 * midCfg.segmentLength, 0.06, 0.34),
      accentArmorMat
    );
    midPlate.position.set(midLen * 0.42, 0.21, 0);
    midBodyPivot.add(midPlate);

    // Independent "Short Arms" attached to Added Mid-Body segment
    if (midCfg.shortArmsEnabled) {
      for (const side of [-1, 1] as const) {
        const sArm = new THREE.Group();
        sArm.position.set(midLen * 0.48, -0.09, side * 0.22);
        midBodyPivot.add(sArm);

        const upperLen = 0.2 * midCfg.shortArmLength;
        const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, upperLen, 4, 6), chitinMat);
        upper.rotation.z = Math.PI * 0.3;
        upper.position.set(upperLen * 0.38, -upperLen * 0.45, side * 0.03);
        sArm.add(upper);

        const forearm = new THREE.Group();
        forearm.position.set(upperLen * 0.72, -upperLen * 0.85, side * 0.05);
        sArm.add(forearm);

        const lowerLen = 0.18 * midCfg.shortArmLength;
        const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, lowerLen, 4, 6), fleshMat);
        lower.rotation.z = Math.PI * 0.45;
        lower.position.set(lowerLen * 0.45, -0.02, 0);
        forearm.add(lower);

        const hand = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.048 * midCfg.shortArmHandScale, 0),
          chitinMat
        );
        hand.position.set(lowerLen * 0.9, -0.02, 0);
        forearm.add(hand);

        const clawLen = 0.13 * midCfg.shortArmHandScale * midCfg.shortArmClawSharpness;
        const clawRad = Math.max(0.008, 0.018 / Math.sqrt(midCfg.shortArmClawSharpness));
        for (const f of [-1, 1]) {
          const tinyClaw = new THREE.Mesh(new THREE.ConeGeometry(clawRad, clawLen, 4), boneMat);
          tinyClaw.rotation.z = -Math.PI * 0.58;
          tinyClaw.rotation.y = f * 0.2;
          tinyClaw.position.set(lowerLen * 0.9 + clawLen * 0.45, -0.03, f * 0.025 * midCfg.shortArmHandScale);
          forearm.add(tinyClaw);
        }

        shortArmPairs.push({ shoulder: sArm, forearm, side });
      }
    }
  }

  // =========================================================================
  // 4. NECK + DEPLOYABLE FIN FRILLS + HEAD + DEMOGORGON 5-PETAL MAW + EYES
  // =========================================================================
  const neckPivot = new THREE.Group();
  neckPivot.position.set(midCfg.enabled ? midLen * 0.85 : 0.12, 0.07, 0);
  midBodyPivot.add(neckPivot);

  const neckFlesh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.34, 10), fleshMat);
  neckFlesh.rotation.z = Math.PI * 0.46;
  neckFlesh.position.set(0.13, 0, 0);
  neckPivot.add(neckFlesh);

  // Segmented chitin neck plates under the fin (matching Extended Neck in model sheet)
  for (let nr = 0; nr < 3; nr++) {
    const neckRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.145 - nr * 0.012, 0.026, 6, 12, Math.PI * 1.25),
      chitinMat
    );
    neckRing.rotation.y = Math.PI * 0.5;
    neckRing.rotation.x = -Math.PI * 0.12;
    neckRing.position.set(0.05 + nr * 0.085, 0.01, 0);
    neckPivot.add(neckRing);
  }

  // Neck Fin Frills (color, scale, and deployment angle morphs)
  const finPivots: Array<{ pivot: THREE.Group; side: number }> = [];
  for (const side of [-1, 1]) {
    const finPivot = new THREE.Group();
    finPivot.position.set(0.14, 0.04, side * 0.13);
    neckPivot.add(finPivot);

    const fScale = faceCfg.finScale;
    const finMesh = new THREE.Mesh(new THREE.ConeGeometry(0.24 * fScale, 0.52 * fScale, 5), finMat);
    finMesh.scale.set(0.12, 1.0, 1.35);
    finMesh.rotation.z = Math.PI * 0.36;
    finMesh.position.set(-0.08, 0.16 * fScale, side * 0.16 * fScale);
    finPivot.add(finMesh);

    // Fin support cartilage rays
    for (let r = -1; r <= 1; r++) {
      const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.44 * fScale, 4), spikeMat);
      ray.rotation.z = Math.PI * 0.36 + r * 0.18;
      ray.position.set(-0.06 - r * 0.03, 0.14 * fScale, side * 0.15 * fScale);
      finPivot.add(ray);
    }

    finPivots.push({ pivot: finPivot, side });
  }

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0.26, 0.05, 0);
  neckPivot.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), chitinMat);
  cranium.scale.set(1.22, 0.88, 1.02);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // DEMOGORGON-TYPE 5-PETAL RADIALLY SYMMETRICAL MAW
  const mawGroup = new THREE.Group();
  mawGroup.position.set(0.22, -0.02, 0);
  headGroup.add(mawGroup);

  // Inner thermal throat core
  const mawCore = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), glowMat);
  mawCore.position.set(0.04, 0, 0);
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

    // Outer armored chitin petal
    const outerPetal = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 5), chitinMat);
    outerPetal.scale.set(1.1, 1.0, 0.42);
    outerPetal.rotation.z = -Math.PI * 0.5;
    outerPetal.position.set(0.16, 0.015, 0);
    outerPetal.castShadow = true;
    petalHinge.add(outerPetal);

    // Inner red fleshy petal lining
    const innerPetal = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.3, 5), ribMembraneMat);
    innerPetal.scale.set(1.0, 1.0, 0.25);
    innerPetal.rotation.z = -Math.PI * 0.5;
    innerPetal.position.set(0.15, -0.012, 0);
    petalHinge.add(innerPetal);

    // Paired rows of sharp inward-curving bone teeth on each petal
    for (let t = 0; t < 3; t++) {
      for (const side of [-1, 1]) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.068, 4), boneMat);
        tooth.rotation.z = Math.PI * 0.82;
        tooth.position.set(0.09 + t * 0.075, -0.035, side * (0.042 - t * 0.008));
        petalHinge.add(tooth);
      }
    }
  }

  // Sensing Eyes (size, orbital depth, and pupil color)
  const eSize = faceCfg.eyeSize;
  const eDepthOffset = (0.5 - faceCfg.eyeDepth) * 0.08; // deeper = tucked inward along Z & X
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(
      new THREE.TorusGeometry(0.058 * eSize, 0.02, 6, 12),
      chitinMat
    );
    socket.rotation.y = side * Math.PI * 0.38;
    socket.position.set(0.14, 0.09, side * 0.17);
    headGroup.add(socket);

    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.046 * eSize, 10, 8),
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

  // Optional Mandibles
  if (appearance.features.mandibles) {
    for (const side of [-1, 1]) {
      const mand = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.24, 5), spikeMat);
      mand.rotation.z = -Math.PI * 0.48;
      mand.rotation.y = side * -0.28;
      mand.position.set(0.3, -0.08, side * 0.16);
      headGroup.add(mand);
    }
  }

  // Crest Spines (individual scale & feathering)
  const crestSpread = (form === 'pyre_maw' ? 1.35 : 1.0) * (1 + faceCfg.crestFeathering * 0.55);
  const cScale = faceCfg.crestScale;
  if (appearance.crestStyle === 'crown') {
    for (let i = -2; i <= 2; i++) {
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(0.048 * cScale, (0.42 - Math.abs(i) * 0.05) * cScale, 5),
        spikeMat
      );
      horn.rotation.z = 0.65 + faceCfg.crestFeathering * 0.22;
      horn.rotation.y = i * 0.24 * crestSpread;
      horn.position.set(-0.08, 0.22, i * 0.1 * crestSpread);
      headGroup.add(horn);
    }
  } else if (appearance.crestStyle === 'razor') {
    const bladeCount = faceCfg.crestFeathering > 0.35 ? 3 : 1;
    for (let b = 0; b < bladeCount; b++) {
      const off = b === 0 ? 0 : b === 1 ? -1 : 1;
      const bladeCrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.62 * cScale, 0.32 * cScale, 0.05),
        spikeMat
      );
      bladeCrest.rotation.z = 0.28 + Math.abs(off) * 0.15;
      bladeCrest.rotation.y = off * faceCfg.crestFeathering * 0.35;
      bladeCrest.position.set(-0.06, 0.22, off * 0.09);
      headGroup.add(bladeCrest);
    }
  } else if (appearance.crestStyle === 'spire') {
    for (const side of [-1, 0, 1]) {
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(0.046 * cScale, (side === 0 ? 0.55 : 0.4) * cScale, 5),
        spikeMat
      );
      spire.rotation.z = 0.45 + faceCfg.crestFeathering * 0.18;
      spire.rotation.x = side * faceCfg.crestFeathering * 0.32;
      spire.position.set(-0.05, 0.26, side * 0.12 * crestSpread);
      headGroup.add(spire);
    }
  } else {
    // Swept feathered crest spines
    const spineCount = 5;
    for (let i = 0; i < spineCount; i++) {
      const t = (i / (spineCount - 1)) - 0.5;
      const spine = new THREE.Mesh(
        new THREE.ConeGeometry(0.044 * cScale, (0.52 - Math.abs(t) * 0.16) * cScale, 5),
        accentArmorMat
      );
      spine.rotation.z = Math.PI * 0.32 + Math.abs(t) * faceCfg.crestFeathering * 0.38;
      spine.rotation.y = t * (0.55 + faceCfg.crestFeathering * 0.65);
      spine.position.set(-0.14, 0.18, t * 0.22 * crestSpread);
      headGroup.add(spine);
    }
  }

  // =========================================================================
  // 5. SPIKY SEGMENTED TAIL + DRAMATIC EXTENSION + BONE MACE WEAPON
  // =========================================================================
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.38 * abdLen, 0.03, 0);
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
      new THREE.CapsuleGeometry(rad, segLen, 4, 8),
      i % 2 === 0 ? chitinMat : fleshMat
    );
    tSeg.rotation.z = Math.PI * 0.48;
    tSeg.position.set(-segLen * 0.48, 0.01, 0);
    tSeg.castShadow = true;
    pivot.add(tSeg);

    // Spiky tail dorsal & lateral barbs
    if (appearance.features.dorsalSpines || i % 2 === 0) {
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.028, (0.16 - frac * 0.08), 4), spikeMat);
      ridge.rotation.z = 0.45;
      ridge.position.set(-segLen * 0.48, rad + 0.055, 0);
      pivot.add(ridge);
    }
  }

  // Terminal Bone Mace-like Spiky Weapon (Club-Tail) or Tail Barb
  const tipPivot = tailPivots[tailPivots.length - 1];
  const maceGroup = new THREE.Group();
  maceGroup.position.set(-segLen * 0.98, 0.02, 0);
  tipPivot.add(maceGroup);

  if (tailCfg.maceEnabled) {
    const mSize = tailCfg.maceSize;
    const maceHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 * mSize, 1), boneMat);
    maceHead.scale.set(1.35, 0.92, 0.95);
    maceHead.castShadow = true;
    maceGroup.add(maceHead);

    const maceCollar = new THREE.Mesh(new THREE.TorusGeometry(0.11 * mSize, 0.032 * mSize, 6, 12), chitinMat);
    maceCollar.rotation.y = Math.PI * 0.5;
    maceCollar.position.set(0.12 * mSize, 0, 0);
    maceGroup.add(maceCollar);

    // Radiating spikes on Bone Mace
    const spikeTotal = tailCfg.maceSpikeCount;
    for (let ms = 0; ms < spikeTotal; ms++) {
      const phi = Math.acos(1 - (2 * (ms + 0.5)) / spikeTotal);
      const theta = Math.PI * (1 + Math.sqrt(5)) * ms;
      const nx = Math.cos(phi);
      const ny = Math.sin(phi) * Math.cos(theta);
      const nz = Math.sin(phi) * Math.sin(theta);

      const mSpike = new THREE.Mesh(
        new THREE.ConeGeometry(0.032 * mSize, 0.19 * mSize, 4),
        ms % 3 === 0 ? spikeMat : boneMat
      );
      mSpike.position.set(nx * 0.16 * mSize, ny * 0.13 * mSize, nz * 0.13 * mSize);
      mSpike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, ny, nz).normalize());
      maceGroup.add(mSpike);
    }
  } else if (appearance.features.tailBarb) {
    const barb = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 5), glowMat);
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

      const jointA = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), fleshMat);
      coxaPivot.add(jointA);

      const femurPivot = new THREE.Group();
      coxaPivot.add(femurPivot);

      const sFemurLen = 0.44 * spLen;
      const sFemur = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, sFemurLen, 4, 6), chitinMat);
      sFemur.rotation.x = side * Math.PI * 0.5;
      sFemur.position.set(0, 0, side * sFemurLen * 0.5);
      sFemur.castShadow = true;
      femurPivot.add(sFemur);

      const tibiaPivot = new THREE.Group();
      tibiaPivot.position.set(0, 0, side * sFemurLen);
      femurPivot.add(tibiaPivot);

      const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), fleshMat);
      tibiaPivot.add(kneeBall);

      const sTibiaLen = 0.62 * spLen;
      const sTibia = new THREE.Mesh(new THREE.ConeGeometry(0.022, sTibiaLen, 5), spikeMat);
      sTibia.rotation.z = Math.PI;
      sTibia.position.set(0, -sTibiaLen * 0.5, 0);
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

  const legXs: number[] = [-0.32 * torsoLen - 0.14 * abdLen];
  if (torsoLen > 1.25 || abdLen > 1.65) {
    legXs.push(-0.62 * torsoLen - 0.24 * abdLen);
  }

  const isDigitigrade = limbCfg.hindLegType === 'digitigrade';
  const femurLen = isDigitigrade ? 0.48 : 0.46;
  const tibiaLen = isDigitigrade ? 0.62 : 0.58;
  const hipBaseZ = 0.21 * Math.max(1.0, abdomenBulk * 0.86);

  legXs.forEach((lx, idx) => {
    const buildLeg = (side: -1 | 1): { hip: THREE.Group; ik: LegIKJoint } => {
      const hip = new THREE.Group();
      const hipY = -0.08;
      const hipZ = side * hipBaseZ;
      hip.position.set(lx, hipY, hipZ);

      const hipSocket = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 6), fleshMat);
      hip.add(hipSocket);

      // Muscular thigh/femur
      const femur = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, femurLen, 4, 6), chitinMat);
      femur.position.set(0, -femurLen * 0.5, 0);
      femur.castShadow = true;
      hip.add(femur);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -femurLen, 0);
      hip.add(kneePivot);

      const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.064, 7, 6), fleshMat);
      kneePivot.add(kneeJoint);

      let hockPivot: THREE.Group | undefined;

      if (isDigitigrade) {
        // Upper crus angled backward to hock, then elongated metatarsal forward to toes
        const crusLen = tibiaLen * 0.58;
        const metaLen = tibiaLen * 0.48;
        const crus = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, crusLen, 4, 6), chitinMat);
        crus.rotation.z = -0.42;
        crus.position.set(-crusLen * 0.2, -crusLen * 0.45, 0);
        crus.castShadow = true;
        kneePivot.add(crus);

        hockPivot = new THREE.Group();
        hockPivot.position.set(-crusLen * 0.4, -crusLen * 0.88, 0);
        kneePivot.add(hockPivot);

        const hockBall = new THREE.Mesh(new THREE.SphereGeometry(0.046, 6, 5), fleshMat);
        hockPivot.add(hockBall);

        const meta = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, metaLen, 4, 6), chitinMat);
        meta.rotation.z = 0.52;
        meta.position.set(metaLen * 0.24, -metaLen * 0.42, 0);
        meta.castShadow = true;
        hockPivot.add(meta);

        // Digitigrade twin toe claws + Non-Slip Pad Grip
        const footAnchorY = -metaLen * 0.84;
        const footAnchorX = metaLen * 0.48;
        for (const toeSide of [-1, 0, 1]) {
          const toe = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.16, 4), boneMat);
          toe.rotation.z = -Math.PI * 0.48;
          toe.rotation.y = toeSide * 0.22;
          toe.position.set(footAnchorX + 0.08, footAnchorY + 0.01, toeSide * 0.045);
          hockPivot.add(toe);
        }

        if (limbCfg.nonSlipPadVisible) {
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.04, 8), padMat);
          pad.scale.set(1.35, 1.0, 1.05);
          pad.position.set(footAnchorX, footAnchorY - 0.015, 0);
          hockPivot.add(pad);
        }
      } else {
        const tibia = new THREE.Mesh(new THREE.ConeGeometry(0.052, tibiaLen, 5), chitinMat);
        tibia.rotation.z = Math.PI;
        tibia.position.set(0, -tibiaLen * 0.5, 0);
        tibia.castShadow = true;
        kneePivot.add(tibia);

        const footClaw = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.14, 5), spikeMat);
        footClaw.rotation.z = -Math.PI * 0.45;
        footClaw.position.set(0.05, -tibiaLen, 0);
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
  rigPairs.push([spinePivots[spinePivots.length - 1], tailPivots[0]]);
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
      hitFlash,
      worldPos,
      headingAngle,
      groundHeightAt,
      eggLayProgress = 0,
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
      } else if (previewAnim === 'walk') {
        effectiveSpeedRatio = 0.85;
        effectiveGait = time * 5.4;
      } else if (previewAnim === 'idle' && treadmillMode) {
        effectiveSpeedRatio = 0.08;
      }

      // 1. Egg-laying 1.2s crouch-and-arch curve
      let archCurve = 0;
      if (effectiveEggProgress > 0 && effectiveEggProgress < 1) {
        if (effectiveEggProgress < 0.72) {
          archCurve = Math.sin((effectiveEggProgress / 0.72) * (Math.PI * 0.5));
        } else {
          archCurve = Math.cos(((effectiveEggProgress - 0.72) / 0.28) * (Math.PI * 0.5));
        }
      }

      // 2. Continuous idle breathing + crouch dip + gait bob
      const breathWave = Math.sin(time * 2.35);
      const bob = Math.sin(effectiveGait * 2) * 0.05 * effectiveSpeedRatio * (1 - archCurve * 0.7);
      bodyGroup.position.y = baseHipHeight * 0.92 + bob - archCurve * 0.24 + breathWave * 0.014;

      for (let i = 0; i < ribMeshes.length; i++) {
        const ribBreath = 1 + breathWave * 0.055;
        ribMeshes[i].scale.set(1, ribBreath, ribBreath);
      }
      for (let i = 0; i < ribMembraneMeshes.length; i++) {
        const pulse = 1 + breathWave * 0.06;
        ribMembraneMeshes[i].scale.z = 0.32 * 0.96 * pulse;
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

      abdomenGroup.rotation.z = posture * 0.85 + breathWave * 0.022 - archCurve * 0.24;
      for (let i = 0; i < spinePivots.length; i++) {
        const t = i / Math.max(1, spinePivots.length - 1);
        spinePivots[i].rotation.y = turnBend * (0.28 + t * 0.42);
        if (i === spinePivots.length - 1) {
          spinePivots[i].rotation.z = archCurve * 0.48;
        } else {
          spinePivots[i].rotation.z = -archCurve * 0.06;
        }
      }

      midBodyPivot.rotation.y = -turnBend * 0.35;
      midBodyPivot.rotation.z = breathWave * 0.025 + archCurve * 0.08;
      neckPivot.rotation.y = -turnBend * 0.32;
      headGroup.rotation.y = Math.sin(time * 1.4) * 0.07 - turnBend * 0.55;
      headGroup.rotation.z = archCurve * 0.14;

      // Neck Fin Frill deployment angle morph + subtle flutter
      const finDeploy = faceCfg.finAngle * 1.05 + (isBreathing || previewAnim === 'maw_bloom' ? 0.25 : 0);
      for (const fp of finPivots) {
        fp.pivot.rotation.y = fp.side * -(0.18 + finDeploy * 0.92 + Math.sin(time * 3.1) * 0.05);
      }

      // Demogorgon 5-Petal Radial Maw Morph Target (0 = closed, 0.45 = splayed, 1 = fully open)
      const effectiveMaw = isBreathing ? Math.max(0.88, mawOverride) : mawOverride;
      const petalSpreadAngle = 0.06 + effectiveMaw * 1.12;
      for (let p = 0; p < mawPetalPivots.length; p++) {
        mawPetalPivots[p].rotation.z = -petalSpreadAngle + Math.sin(time * 3.4 + p) * 0.025;
      }

      // Short Arms subtle grasping articulation on Added Mid-Body
      for (const sa of shortArmPairs) {
        sa.shoulder.rotation.y = sa.side * (0.2 + Math.sin(time * 3.5) * 0.12);
        sa.forearm.rotation.z = 0.15 + Math.sin(time * 4.2 + sa.side) * 0.14;
      }

      // Multi-joint parent-child tail spring-damped whip wave (+ Tail Mace Slam in preview)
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
          (i === 0 ? -archCurve * 0.35 : 0.03) +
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

          const hipBaseY = rootY + bodyGroup.position.y * scale - 0.08 * scale;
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
        const kneeInterior = Math.acos(cosKnee);
        const cosAlpha = THREE.MathUtils.clamp((L1 * L1 + reach * reach - L2 * L2) / (2 * L1 * reach), -0.98, 0.98);
        const alpha = Math.acos(cosAlpha);

        const targetPitchFromDown = Math.atan2(horiz, -dy);
        const femurPitch = targetPitchFromDown + alpha * 0.88;
        const outYaw = Math.atan2(dx, dz);

        leg.hipPivot.rotation.set(-femurPitch, outYaw, 0, 'YXZ');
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
    eggLayProgress?: number;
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
  const isRaptorial = appearance.limbs.forelimbType === 'raptorial_2finger';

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

    if (form === 'pyre_maw') {
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.28), emberMat);
      vein.position.set(side * -0.08, 0.075, -0.2);
      pivot.add(vein);
    }

    // 2-Finger Raptorial claws vs legacy 3-talon
    const clawCount = isRaptorial || appearance.clawStyle === 'scythe' ? 2 : 3;
    for (let c = 0; c < clawCount; c++) {
      const offset = (c - (clawCount - 1) * 0.5) * (isRaptorial ? 0.075 : 0.055);
      const len = isRaptorial ? 0.34 : appearance.clawStyle === 'scythe' ? 0.36 : appearance.clawStyle === 'crusher' ? 0.24 : 0.29;
      const rad = isRaptorial ? 0.024 : appearance.clawStyle === 'crusher' ? 0.028 : 0.018;
      const talon = new THREE.Mesh(new THREE.ConeGeometry(rad, len, 5), clawMat);
      talon.rotation.x = isRaptorial ? -Math.PI * 0.55 : -Math.PI * 0.44;
      talon.rotation.z = side * 0.18;
      talon.position.set(side * -0.1 + offset, 0.02, -0.46);
      pivot.add(talon);
    }

    if (form === 'stalker_arachnid' || appearance.torso.spiderLimbsCount >= 6) {
      const spiderLeg = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.54, 5), clawMat);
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

  // Bottom-center Demogorgon lower-petal / mandible rim for Thermal Breath eruption
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.36, -0.45);
  root.add(jawGroup);

  for (const side of [-1, 0, 1]) {
    const jawFang = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.18, 5), clawMat);
    jawFang.rotation.x = -Math.PI * 0.36;
    jawFang.rotation.z = side * -0.22;
    jawFang.position.set(side * 0.09, side === 0 ? 0.01 : 0.04, -0.06);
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
