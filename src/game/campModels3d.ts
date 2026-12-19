/**
 * The Jungle Campsite: human rigs (campers, livestreamers, adventure hunters) and
 * camp props (canvas tents, a campfire, a livestream camera on a tripod).
 *
 * Self-contained module: imports THREE and only *types* from models3d, so
 * models3d can import these builders without a runtime cycle. Humans face +X like
 * every other enemy rig, with their soles on y = 0; props are in metres with their
 * base on y = 0.
 */
import * as THREE from 'three';
import type { Enemy3DRig, SharedTextures } from './models3d';

export type CampHumanKind = 'camper' | 'vlogger' | 'adventurer';
export type CampPropKind = 'tent' | 'campfire' | 'camera_tripod';

const SKIN = '#e3b189';
const DARK = '#1f2430';

function disposeTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    if (m.material) {
      if (Array.isArray(m.material)) m.material.forEach((x) => mats.add(x));
      else mats.add(m.material);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

function triangleGeo(x: number, halfZ: number, height: number): THREE.BufferGeometry {
  // A vertical triangle in the YZ plane at x, apex at (x, height, 0).
  const g = new THREE.BufferGeometry();
  const v = new Float32Array([
    x, 0, -halfZ,
    x, 0, halfZ,
    x, height, 0,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(v, 3));
  g.setIndex([0, 1, 2]);
  g.computeVertexNormals();
  return g;
}

/* ========================================================================== */
/*  Humans                                                                    */
/* ========================================================================== */

export function buildCampHumanRig(kind: CampHumanKind, radiusMeters: number, textures: SharedTextures): Enemy3DRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const rig = new THREE.Group();
  rig.scale.setScalar(Math.max(0.62, radiusMeters / 0.78));
  body.add(rig);

  // ---- Palette per kind --------------------------------------------------
  const jacketColor = kind === 'camper' ? '#2f7f78' : kind === 'vlogger' ? '#f472b6' : '#7d7440';
  const shirtColor = kind === 'camper' ? '#e9e2cf' : kind === 'vlogger' ? '#f9a8d4' : '#5b6630';
  const pantsColor = kind === 'camper' ? '#4b5a63' : kind === 'vlogger' ? '#3b4252' : '#6b5f3d';
  const packColor = kind === 'camper' ? '#6b4a2b' : kind === 'vlogger' ? '#273244' : '#46522a';
  const bootColor = kind === 'camper' ? '#3f2f22' : kind === 'vlogger' ? '#e5e7eb' : '#3a3222';
  const hatColor = kind === 'camper' ? '#f2b035' : kind === 'vlogger' ? '#1f2937' : '#6b5a32';

  const emissiveMats: THREE.MeshStandardMaterial[] = [];
  const mat = (
    color: string,
    roughness = 0.82,
    metalness = 0.04,
    extra: Partial<THREE.MeshStandardMaterialParameters> = {}
  ): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
    emissiveMats.push(m);
    return m;
  };
  const jacketMat = mat(jacketColor, 0.86);
  const shirtMat = mat(shirtColor, 0.88);
  const pantsMat = mat(pantsColor, 0.9);
  const packMat = mat(packColor, 0.82, 0.02, { bumpMap: textures.barkBump, bumpScale: 0.004 });
  const bootMat = mat(bootColor, 0.7, 0.05);
  const skinMat = mat(SKIN, 0.72, 0);
  const hatMat = mat(hatColor, 0.86);
  const darkMat = mat(DARK, 0.6, 0.1);
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#15181f', roughness: 0.4 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: kind === 'vlogger' ? '#bae6fd' : '#fde68a',
    emissive: kind === 'vlogger' ? '#38bdf8' : '#f59e0b',
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  const recMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.8, roughness: 0.3 });
  const woodMat = mat('#7c4a1e', 0.8);
  const steelMat = mat('#3f3f46', 0.42, 0.55);

  const mesh = (
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = rig
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // ---- Legs (pivot at the hip; swing around Z for the walk) --------------
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(0, 0.92, side * 0.115);
    rig.add(leg);
    mesh(new THREE.CapsuleGeometry(0.084, 0.34, 4, 8), pantsMat, 0, -0.22, 0, leg);
    mesh(new THREE.CapsuleGeometry(0.068, 0.36, 4, 8), pantsMat, 0.012, -0.6, 0, leg);
    mesh(new THREE.BoxGeometry(0.25, 0.11, 0.135), bootMat, 0.055, -0.855, 0, leg);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // ---- Torso, jacket, chest details, backpack ----------------------------
  mesh(new THREE.CapsuleGeometry(0.175, 0.36, 6, 10), jacketMat, 0, 1.22, 0).scale.set(1.0, 1.0, 1.12);
  // shirt / zip strip on the chest
  mesh(new THREE.BoxGeometry(0.02, 0.32, 0.1), shirtMat, 0.172, 1.27, 0);
  if (kind === 'adventurer') {
    // khaki vest panels + chest pockets + binoculars
    mesh(new THREE.BoxGeometry(0.03, 0.34, 0.15), mat('#9b8a56', 0.88), 0.168, 1.26, 0.11);
    mesh(new THREE.BoxGeometry(0.03, 0.34, 0.15), mat('#9b8a56', 0.88), 0.168, 1.26, -0.11);
    mesh(new THREE.BoxGeometry(0.035, 0.1, 0.1), mat('#5b6630', 0.9), 0.18, 1.13, 0.12);
    mesh(new THREE.BoxGeometry(0.035, 0.1, 0.1), mat('#5b6630', 0.9), 0.18, 1.13, -0.12);
    mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.07, 8), darkMat, 0.19, 1.08, 0.07).rotation.z = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.07, 8), darkMat, 0.19, 1.08, -0.07).rotation.z = Math.PI / 2;
    mesh(new THREE.BoxGeometry(0.03, 0.03, 0.09), darkMat, 0.19, 1.08, 0);
  } else if (kind === 'camper') {
    // hoodie pocket + drawstrings
    mesh(new THREE.BoxGeometry(0.035, 0.13, 0.22), mat('#245f5a', 0.9), 0.17, 1.08, 0);
    mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 5), shirtMat, 0.18, 1.38, 0.06);
    mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 5), shirtMat, 0.18, 1.38, -0.06);
  } else {
    // lanyard + little phone clipped at the chest
    mesh(new THREE.BoxGeometry(0.025, 0.26, 0.02), mat('#fde68a', 0.6), 0.185, 1.3, 0);
    mesh(new THREE.BoxGeometry(0.035, 0.09, 0.055), darkMat, 0.18, 1.12, 0.12);
  }

  // backpack (behind, -X) with straps over the shoulders
  const pack = mesh(new THREE.BoxGeometry(0.19, 0.36, 0.27), packMat, -0.2, 1.28, 0);
  pack.scale.set(1, 1, kind === 'adventurer' ? 1.14 : 1);
  mesh(new THREE.BoxGeometry(0.12, 0.1, 0.22), packMat, -0.22, 1.46, 0);
  mesh(new THREE.BoxGeometry(0.035, 0.32, 0.045), packMat, 0.11, 1.32, 0.14);
  mesh(new THREE.BoxGeometry(0.035, 0.32, 0.045), packMat, 0.11, 1.32, -0.14);
  if (kind === 'camper') {
    // bedroll strapped under the pack
    mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.3, 8), mat('#b45309', 0.85), -0.2, 1.06, 0).rotation.x = Math.PI / 2;
  } else if (kind === 'adventurer') {
    mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.3, 8), mat('#7c6a3c', 0.86), -0.2, 1.07, 0).rotation.x = Math.PI / 2;
  } else {
    // vlogger: power bank + clip-on light
    mesh(new THREE.BoxGeometry(0.06, 0.16, 0.09), darkMat, -0.3, 1.24, 0.1);
    mesh(new THREE.BoxGeometry(0.022, 0.04, 0.05), glowMat, -0.335, 1.27, 0.1);
  }

  // ---- Arms ---------------------------------------------------------------
  const makeArm = (side: -1 | 1): { shoulder: THREE.Group; fore: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.01, 1.44, side * 0.255);
    rig.add(shoulder);
    mesh(new THREE.CapsuleGeometry(0.066, 0.26, 4, 8), jacketMat, 0, -0.15, 0, shoulder);
    const fore = new THREE.Group();
    fore.position.set(0, -0.34, 0);
    shoulder.add(fore);
    mesh(new THREE.CapsuleGeometry(0.056, 0.26, 4, 8), jacketMat, 0, -0.15, 0, fore);
    mesh(new THREE.SphereGeometry(0.062, 8, 6), skinMat, 0, -0.32, 0, fore);
    return { shoulder, fore };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  const legParts = { legL, legR };
  void legParts;

  // ---- Head + hat ---------------------------------------------------------
  const head = new THREE.Group();
  head.position.set(0.015, 1.66, 0);
  rig.add(head);
  mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.09, 8), skinMat, -0.02, -0.16, 0, head);
  mesh(new THREE.SphereGeometry(0.125, 12, 10), skinMat, 0, 0, 0, head);
  // face
  mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat, 0.108, 0.025, 0.048, head);
  mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat, 0.108, 0.025, -0.048, head);
  mesh(new THREE.ConeGeometry(0.018, 0.05, 6), skinMat, 0.128, -0.005, 0, head).rotation.z = -Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.012, 0.016, 0.055), mat('#8a4b3a', 0.7), 0.114, -0.052, 0, head);
  mesh(new THREE.SphereGeometry(0.03, 6, 6), skinMat, 0, 0.02, 0.122, head);
  mesh(new THREE.SphereGeometry(0.03, 6, 6), skinMat, 0, 0.02, -0.122, head);

  if (kind === 'camper') {
    // mustard beanie with a folded brim
    const dome = mesh(new THREE.SphereGeometry(0.134, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), hatMat, 0, 0.035, 0, head);
    dome.rotation.z = 0;
    mesh(new THREE.CylinderGeometry(0.136, 0.14, 0.06, 12), mat('#d99a22', 0.9), 0, 0.045, 0, head);
    mesh(new THREE.SphereGeometry(0.028, 6, 6), mat('#d99a22', 0.9), 0, 0.16, 0, head);
  } else if (kind === 'vlogger') {
    // baseball cap with a forward brim + headphones
    mesh(new THREE.SphereGeometry(0.134, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), hatMat, 0, 0.03, 0, head);
    const brim = mesh(new THREE.BoxGeometry(0.19, 0.022, 0.2), hatMat, 0.13, 0.065, 0, head);
    brim.rotation.z = -0.12;
    mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.032, 10), darkMat, 0, 0.015, 0.135, head).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.032, 10), darkMat, 0, 0.015, -0.135, head).rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.128, 0.016, 5, 12, Math.PI), darkMat, 0, 0.02, 0, head);
  } else {
    // wide-brim bush hat with a band
    mesh(new THREE.CylinderGeometry(0.265, 0.285, 0.026, 16), hatMat, 0, 0.075, 0, head);
    mesh(new THREE.CylinderGeometry(0.112, 0.14, 0.15, 12), mat('#7c6a3c', 0.88), 0, 0.155, 0, head);
    mesh(new THREE.CylinderGeometry(0.146, 0.148, 0.036, 12), mat('#3f3218', 0.86), 0, 0.1, 0, head);
  }

  // ---- Kind-specific prop in the right hand --------------------------------
  let phoneGroup: THREE.Group | null = null;
  let rifleGroup: THREE.Group | null = null;
  if (kind === 'camper') {
    // a marshmallow stick, held loosely in the right hand
    const stick = new THREE.Group();
    stick.position.set(0.02, -0.34, 0);
    stick.rotation.set(0, 0, 1.15);
    armR.fore.add(stick);
    mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 5), mat('#8a6a3d', 0.86), 0, 0.2, 0, stick);
    mesh(new THREE.SphereGeometry(0.046, 8, 6), mat('#fef3c7', 0.9), 0, 0.52, 0, stick);
    mesh(new THREE.SphereGeometry(0.036, 8, 6), mat('#f5deb3', 0.9), 0, 0.57, 0, stick);
  } else if (kind === 'vlogger') {
    // selfie stick + phone + ring light, held up in the right hand
    phoneGroup = new THREE.Group();
    phoneGroup.position.set(0.02, -0.34, 0);
    phoneGroup.rotation.set(0, 0, 0.95);
    armR.fore.add(phoneGroup);
    mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.36, 6), darkMat, 0, 0.17, 0, phoneGroup);
    const phone = mesh(new THREE.BoxGeometry(0.085, 0.16, 0.036), darkMat, 0, 0.42, 0, phoneGroup);
    phone.rotation.z = 0;
    // glowing screen edge (visible from the vlogger's side) and camera-side ring light
    mesh(new THREE.BoxGeometry(0.066, 0.13, 0.008), glowMat, 0, 0.42, -0.023, phoneGroup);
    mesh(new THREE.TorusGeometry(0.085, 0.016, 6, 16), mat('#fef3c7', 0.5), 0, 0.42, 0.075, phoneGroup);
    mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 10), darkMat, 0, 0.42, 0.03, phoneGroup).rotation.x = Math.PI / 2;
    mesh(new THREE.SphereGeometry(0.018, 6, 6), recMat, 0.0, 0.52, 0.036, phoneGroup);
  } else {
    // hunting rifle held across the body; posed by animate()
    rifleGroup = new THREE.Group();
    rig.add(rifleGroup);
    rifleGroup.scale.setScalar(0.86);
    mesh(new THREE.BoxGeometry(0.34, 0.1, 0.055), woodMat, -0.24, -0.02, 0, rifleGroup);
    mesh(new THREE.BoxGeometry(0.34, 0.08, 0.06), steelMat, 0.04, 0.02, 0, rifleGroup);
    mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.64, 8), steelMat, 0.5, 0.035, 0, rifleGroup).rotation.z = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.07, 8), steelMat, 0.85, 0.035, 0, rifleGroup).rotation.z = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), darkMat, 0.06, 0.115, 0, rifleGroup).rotation.z = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 8), mat('#0ea5e9', 0.3, 0.2, { emissive: '#38bdf8', emissiveIntensity: 0.8 }), 0.18, 0.115, 0, rifleGroup).rotation.z = Math.PI / 2;
    mesh(new THREE.BoxGeometry(0.12, 0.062, 0.05), woodMat, 0.38, -0.035, 0, rifleGroup);
    mesh(new THREE.BoxGeometry(0.028, 0.09, 0.045), steelMat, -0.02, -0.075, 0, rifleGroup);
    mesh(new THREE.BoxGeometry(0.03, 0.09, 0.045), woodMat, -0.34, -0.07, 0, rifleGroup).rotation.z = -0.3;
  }

  // ---- Animation -----------------------------------------------------------
  let prevGait = 0;
  let moveBlend = 0;
  const baseBodyY = 0;
  const animate: Enemy3DRig['animate'] = (time, gaitPhase, aiState, hitFlash, burnTimer, acidTimer = 0) => {
    // Detect whether the engine is moving us (gaitPhase only advances while moving).
    const dg = Math.abs(gaitPhase - prevGait);
    prevGait = gaitPhase;
    moveBlend += ((dg > 0.004 ? 1 : 0) - moveBlend) * 0.22;
    const walk = moveBlend;
    const swing = Math.sin(gaitPhase) * 0.62 * walk;

    let bob = Math.abs(Math.sin(gaitPhase)) * 0.045 * walk;
    let bodyY = baseBodyY + bob;
    let leanZ = -0.06 * walk;
    let bodyX = 0;

    // Reset the pose each frame before applying the state pose.
    legL.rotation.z = swing;
    legR.rotation.z = -swing;
    legL.rotation.x = 0;
    legR.rotation.x = 0;
    armL.shoulder.rotation.set(0, 0, -swing * 0.8);
    armR.shoulder.rotation.set(0, 0, swing * 0.8);
    armL.fore.rotation.set(0, 0, -0.12);
    armR.fore.rotation.set(0, 0, -0.12);
    head.rotation.set(0, Math.sin(time * 0.7 + gaitPhase * 0.2) * 0.08, 0);
    if (rifleGroup) {
      rifleGroup.position.set(0.08, 1.03, 0.18);
      rifleGroup.rotation.set(0.06, Math.sin(time * 0.9) * 0.22, -0.34);
    }

    if (aiState === 'ko') {
      bodyX = 1.32;
      bodyY = 0.12;
      leanZ = 0;
      legL.rotation.z = 0.25;
      legR.rotation.z = -0.18;
      armL.shoulder.rotation.set(0.2, 0, 0.5);
      armR.shoulder.rotation.set(-0.2, 0, -0.4);
      if (rifleGroup) {
        rifleGroup.position.set(0.12, 0.28, 0.35);
        rifleGroup.rotation.set(0.2, 0.5, 0.3);
      }
    } else if (aiState === 'recover') {
      // Cower: hunch right down and cover the head.
      bodyY = -0.3;
      leanZ = 0.22;
      legL.rotation.x = 0.17;
      legR.rotation.x = -0.17;
      legL.rotation.z = 0.12;
      legR.rotation.z = -0.12;
      armL.shoulder.rotation.set(-0.5, 0, 2.25);
      armR.shoulder.rotation.set(0.5, 0, -2.25);
      armL.fore.rotation.set(0, 0, 1.5);
      armR.fore.rotation.set(0, 0, 1.5);
      head.rotation.set(0.1, 0, 0);
      if (rifleGroup) {
        rifleGroup.position.set(0.06, 0.6, 0.26);
        rifleGroup.rotation.set(0, 0.2, -0.8);
      }
    } else if (aiState === 'film') {
      // Vlogger: right arm up, phone & ring light aimed at the matriarch; left arm out for balance.
      armR.shoulder.rotation.set(-0.12, 0, 1.52);
      armR.fore.rotation.set(0, 0, 0.16);
      armL.shoulder.rotation.set(0.5, 0, 0.35);
      armL.fore.rotation.set(0, 0, 0.4);
      leanZ = 0.04 + Math.sin(time * 5.2) * 0.02;
      bodyY += Math.sin(time * 7.5) * 0.008;
      head.rotation.set(0, Math.sin(time * 4.4) * 0.1, 0.05);
    } else if (aiState === 'aim') {
      // Adventure hunter: rifle shouldered and pointing +X, braced stance.
      bodyY = -0.07;
      leanZ = -0.05;
      legL.rotation.z = 0.3;
      legR.rotation.z = -0.34;
      legL.rotation.x = 0.12;
      legR.rotation.x = -0.12;
      armR.shoulder.rotation.set(-0.16, 0, 1.36);
      armR.fore.rotation.set(0, 0, 0.14);
      armL.shoulder.rotation.set(0.32, 0, 1.28);
      armL.fore.rotation.set(0, 0, 0.34);
      head.rotation.set(0, -0.04, -0.06);
      if (rifleGroup) {
        rifleGroup.position.set(0.12, 1.35, 0.19);
        rifleGroup.rotation.set(0, -0.03 + Math.sin(time * 7) * 0.006, 0.03);
      }
      bodyY += Math.sin(time * 7) * 0.004;
    } else if (aiState === 'hunt') {
      // Adventure hunter on the trail: rifle low, scanning the treeline for game.
      leanZ = -0.1 + Math.sin(time * 1.1) * 0.018;
      armR.shoulder.rotation.set(-0.1, 0, 0.56);
      armR.fore.rotation.set(0, 0, 0.42);
      armL.shoulder.rotation.set(0.16, 0, 0.5);
      armL.fore.rotation.set(0, 0, 0.5);
      head.rotation.set(0, Math.sin(time * 0.85) * 0.42, 0.02);
      if (rifleGroup) {
        rifleGroup.position.set(0.1, 1.04, 0.18);
        rifleGroup.rotation.set(0.05, Math.sin(time * 0.85 + 0.4) * 0.34 - 0.06, -0.22);
      }
    } else if (aiState === 'approach') {
      // Running — campers fleeing, vloggers scrambling back, hunters repositioning.
      leanZ = -0.16;
      if (kind === 'adventurer' && rifleGroup) {
        // Combat reposition: rifle up and ready while sidestepping.
        armR.shoulder.rotation.set(-0.14, 0, 1.05);
        armR.fore.rotation.set(0, 0, 0.4);
        armL.shoulder.rotation.set(0.26, 0, 1.0);
        armL.fore.rotation.set(0, 0, 0.5);
        rifleGroup.position.set(0.12, 1.24, 0.18);
        rifleGroup.rotation.set(0.02, -0.08, -0.06);
      } else {
        armL.shoulder.rotation.set(0, 0, -swing * 0.95 - 0.25);
        armR.shoulder.rotation.set(0, 0, swing * 0.95 + 0.25);
        armL.fore.rotation.set(0, 0, -0.7);
        armR.fore.rotation.set(0, 0, -0.7);
        if (kind === 'camper' || kind === 'vlogger') {
          // Arms up a little in panic; vloggers still hold the phone high if they can.
          armL.shoulder.rotation.set(-0.25, 0, -0.55 + swing * 0.5);
          armR.shoulder.rotation.set(-0.2, 0, kind === 'vlogger' ? 1.15 : 0.5 - swing * 0.5);
          armR.fore.rotation.set(0, 0, kind === 'vlogger' ? 0.5 : 0.7);
          leanZ = -0.2;
        }
      }
    } else if (aiState === 'patrol' || aiState === 'idle') {
      // Calm: easy breathing, small idle sway, occasionally glance about.
      armL.shoulder.rotation.set(0.04, 0, -0.1 + Math.sin(time * 1.3) * 0.04);
      armR.shoulder.rotation.set(-0.04, 0, 0.1 + (kind === 'vlogger' ? 0.35 : 0) + Math.sin(time * 1.3 + 1) * 0.04);
      armL.fore.rotation.set(0, 0, -0.16);
      armR.fore.rotation.set(0, 0, -0.16 + (kind === 'vlogger' ? 0.5 : 0));
      leanZ = Math.sin(time * 1.1) * 0.012;
      bodyY += Math.sin(time * 2.1) * 0.008;
      head.rotation.set(0, Math.sin(time * 0.62) * 0.22, 0);
      if (kind === 'adventurer' && rifleGroup) {
        rifleGroup.position.set(0.08, 1.03, 0.18);
        rifleGroup.rotation.set(0.06, Math.sin(time * 0.9) * 0.16, -0.34);
      }
    }

    body.position.y = bodyY;
    body.rotation.z = leanZ;
    body.rotation.x = bodyX;
    if (phoneGroup && aiState === 'film') {
      // A little hand-held shake while the phone is up.
      phoneGroup.position.x = 0.02 + Math.sin(time * 11.5) * 0.008;
      phoneGroup.position.y = -0.34 + Math.cos(time * 9.7) * 0.008;
    }
    if (phoneGroup && aiState !== 'film') {
      phoneGroup.position.x = 0.02;
      phoneGroup.position.y = -0.34;
    }

    const hot = hitFlash > 0 ? '#ffffff' : acidTimer > 0 ? '#84cc16' : burnTimer > 0 ? '#f97316' : null;
    const intensity = hitFlash > 0 ? 0.58 : acidTimer > 0 ? 0.5 + Math.sin(time * 16) * 0.18 : burnTimer > 0 ? 0.5 : 0;
    for (const m of emissiveMats) {
      if (hot) {
        m.emissive.set(hot);
        m.emissiveIntensity = intensity;
      } else {
        m.emissive.set('#000000');
        m.emissiveIntensity = 0;
      }
    }
  };

  return {
    root,
    body,
    animate,
    dispose: () => disposeTree(root),
  };
}

/* ========================================================================== */
/*  Camp props                                                                */
/* ========================================================================== */

export function buildCampProp3D(
  kind: CampPropKind,
  radiusMeters: number,
  heightMeters: number,
  variant: number,
  textures: SharedTextures
): THREE.Group {
  const group = new THREE.Group();
  const cast = (m: THREE.Mesh): THREE.Mesh => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  if (kind === 'tent') {
    // A-frame canvas ridge tent: ridge along X, sloping panels to ±Z, door at +X.
    const halfLen = radiusMeters; // x half-extent
    const halfWide = radiusMeters * 0.96; // z ground half-extent
    const ridge = heightMeters * 0.86; // ridge height
    const slope = Math.hypot(halfWide, ridge);
    const theta = Math.atan2(ridge, halfWide);
    const canvasColor = variant === 1 ? '#c46a3a' : '#b9a878';
    const canvasMat = new THREE.MeshStandardMaterial({
      color: canvasColor,
      roughness: 0.92,
      metalness: 0.02,
      bumpMap: textures.barkBump,
      bumpScale: 0.015,
      side: THREE.DoubleSide,
    });
    const seamMat = new THREE.MeshStandardMaterial({ color: variant === 1 ? '#9c4f26' : '#8a7a4e', roughness: 0.9 });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#5b4630', roughness: 0.7 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#d6c9a3', roughness: 0.95 });

    // Two sloping roof panels
    const slopeGeo = new THREE.BoxGeometry(halfLen * 2, 0.055, slope);
    for (const side of [-1, 1] as const) {
      const panel = cast(new THREE.Mesh(slopeGeo, canvasMat));
      panel.position.set(0, ridge / 2, side * (halfWide / 2));
      panel.rotation.x = side * theta;
      group.add(panel);
    }
    // Front/back triangular walls (+ door)
    for (const x of [-halfLen, halfLen]) {
      const wall = new THREE.Mesh(triangleGeo(x, halfWide, ridge), canvasMat);
      wall.castShadow = true;
      group.add(wall);
    }
    // Dark doorway at +X, slightly inset, with rolled-up flap on one side
    const door = new THREE.Mesh(triangleGeo(halfLen + 0.012, halfWide * 0.58, ridge * 0.78), new THREE.MeshStandardMaterial({ color: '#1a1410', roughness: 1 }));
    group.add(door);
    const flapRoll = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, ridge * 0.78, 8), seamMat));
    flapRoll.position.set(halfLen + 0.03, ridge * 0.42, halfWide * 0.6);
    flapRoll.rotation.z = 0.25;
    group.add(flapRoll);
    // Ridge pole + uprights
    const ridgePole = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, halfLen * 2 + 0.3, 6), poleMat));
    ridgePole.rotation.z = Math.PI / 2;
    ridgePole.position.set(0, ridge + 0.02, 0);
    group.add(ridgePole);
    for (const x of [-halfLen + 0.05, halfLen - 0.05]) {
      const up = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, ridge, 6), poleMat));
      up.position.set(x, ridge / 2, 0);
      group.add(up);
    }
    // Guy ropes + stakes from the ridge ends
    for (const x of [-halfLen, halfLen]) {
      for (const side of [-1, 1] as const) {
        const rope = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 5), ropeMat));
        rope.position.set(x + Math.sign(x) * 0.42, ridge * 0.42, side * (halfWide * 0.72));
        rope.rotation.x = side * 0.72;
        rope.rotation.z = -Math.sign(x) * 0.62;
        group.add(rope);
        const stake = cast(new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24, 6), poleMat));
        stake.position.set(x + Math.sign(x) * 0.78, 0.08, side * (halfWide * 1.24));
        group.add(stake);
      }
    }
    // Bedroll + duffel by the door
    const roll = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.62, 10), new THREE.MeshStandardMaterial({ color: variant === 1 ? '#3f6212' : '#b45309', roughness: 0.9 })));
    roll.rotation.z = Math.PI / 2;
    roll.position.set(halfLen * 0.55, 0.13, halfWide * 1.06);
    group.add(roll);
    const duffel = cast(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.34, 0.34), new THREE.MeshStandardMaterial({ color: '#3b4a5a', roughness: 0.88 })));
    duffel.position.set(-halfLen * 0.5, 0.17, halfWide * 1.05);
    duffel.rotation.y = 0.3;
    group.add(duffel);
    return group;
  }

  if (kind === 'campfire') {
    // Stone ring, crossed logs, glowing embers and layered flames (all emissive — no lights).
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#6b7078', roughness: 0.92, bumpMap: textures.rockBump, bumpScale: 0.05 });
    const stoneMat2 = new THREE.MeshStandardMaterial({ color: '#565b63', roughness: 0.95, bumpMap: textures.rockBump, bumpScale: 0.05 });
    const logMat = new THREE.MeshStandardMaterial({ color: '#4b3320', roughness: 0.88, bumpMap: textures.barkBump, bumpScale: 0.05 });
    const charMat = new THREE.MeshStandardMaterial({ color: '#241c16', roughness: 0.95 });
    const emberMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#f97316', emissiveIntensity: 1.7, roughness: 0.5 });
    const emberHotMat = new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#fbbf24', emissiveIntensity: 2.1, roughness: 0.4 });
    const flameOuter = new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#f97316',
      emissiveIntensity: 1.8,
      roughness: 0.4,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    const flameInner = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#fbbf24',
      emissiveIntensity: 2.3,
      roughness: 0.35,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const r = Math.max(0.8, radiusMeters);
    const stoneCount = 9;
    for (let i = 0; i < stoneCount; i++) {
      const a = (i / stoneCount) * Math.PI * 2 + 0.2;
      const s = cast(new THREE.Mesh(new THREE.DodecahedronGeometry(0.15 + (i % 3) * 0.035, 0), i % 2 === 0 ? stoneMat : stoneMat2));
      s.position.set(Math.cos(a) * r * 0.82, 0.11, Math.sin(a) * r * 0.82);
      s.rotation.set(i * 0.7, i * 1.3, i * 0.4);
      group.add(s);
    }
    // ash bed + charred logs
    const ash = cast(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.78, 0.07, 14), charMat));
    ash.position.y = 0.035;
    group.add(ash);
    for (let i = 0; i < 4; i++) {
      const log = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, r * 1.15, 7), logMat));
      const a = (i / 4) * Math.PI * 2 + 0.5;
      log.position.set(Math.cos(a) * 0.16, 0.16 + (i % 2) * 0.06, Math.sin(a) * 0.16);
      log.rotation.z = Math.PI / 2 - 0.35;
      log.rotation.y = a + 0.4;
      group.add(log);
    }
    // ember bed
    const embers = cast(new THREE.Mesh(new THREE.SphereGeometry(r * 0.52, 10, 6), emberMat));
    embers.scale.set(1, 0.3, 1);
    embers.position.y = 0.12;
    group.add(embers);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 1.1;
      const chunk = cast(new THREE.Mesh(new THREE.DodecahedronGeometry(0.075 + (i % 2) * 0.02, 0), i % 2 === 0 ? emberHotMat : emberMat));
      chunk.position.set(Math.cos(a) * r * 0.34, 0.16, Math.sin(a) * r * 0.34);
      group.add(chunk);
    }
    // layered flames: outer cones + inner hot cones
    const flameSpecs: Array<[number, number, number, number, number, number]> = [
      [0, 0.52, 0, 0.3, 0.72, 0],
      [0.16, 0.42, 0.1, 0.22, 0.56, 0.4],
      [-0.15, 0.44, 0.08, 0.21, 0.6, -0.3],
      [0.03, 0.4, -0.16, 0.2, 0.52, 0.2],
      [-0.05, 0.36, 0.17, 0.18, 0.46, -0.2],
    ];
    for (const [fx, fy, fz, fr, fh, tilt] of flameSpecs) {
      const outer = new THREE.Mesh(new THREE.ConeGeometry(fr, fh, 7), flameOuter);
      outer.position.set(fx, fy, fz);
      outer.rotation.z = tilt;
      group.add(outer);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(fr * 0.5, fh * 0.62, 6), flameInner);
      inner.position.set(fx, fy - fh * 0.1, fz);
      inner.rotation.z = tilt;
      group.add(inner);
    }
    // a couple of rising embers / sparks (static)
    for (let i = 0; i < 4; i++) {
      const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), emberHotMat);
      spark.position.set(Math.sin(i * 2.1) * 0.28, 0.95 + i * 0.09, Math.cos(i * 1.7) * 0.22);
      group.add(spark);
    }
    return group;
  }

  // camera_tripod: three splayed legs, centre column, camera body + lens + red REC LED
  {
    const metalMat = new THREE.MeshStandardMaterial({ color: '#262b33', roughness: 0.45, metalness: 0.55 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.9 });
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#1e232b', roughness: 0.5, metalness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#38bdf8', emissiveIntensity: 0.9, roughness: 0.12, metalness: 0.4 });
    const screenMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#67e8f9', emissiveIntensity: 1.1, roughness: 0.2 });
    const recMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 2.2, roughness: 0.3 });
    const h = Math.max(1.2, heightMeters);
    const hub = h * 0.72;
    const spread = Math.max(0.32, radiusMeters * 0.9);
    // legs
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const footX = Math.cos(a) * spread;
      const footZ = Math.sin(a) * spread;
      const legLen = Math.hypot(hub, spread);
      const leg = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, legLen, 6), metalMat));
      leg.position.set(footX * 0.5, hub * 0.5, footZ * 0.5);
      leg.rotation.z = Math.atan2(footX, hub) * -1;
      leg.rotation.x = Math.atan2(footZ, hub);
      group.add(leg);
      const foot = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.04, 8), rubberMat));
      foot.position.set(footX, 0.02, footZ);
      group.add(foot);
    }
    // hub + centre column
    const hubMesh = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.1, 10), metalMat));
    hubMesh.position.y = hub;
    group.add(hubMesh);
    const column = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, h - hub, 8), metalMat));
    column.position.y = hub + (h - hub) / 2;
    group.add(column);
    // camera body
    const camY = h - 0.06;
    const bodyMesh = cast(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.21, 0.19), bodyMat));
    bodyMesh.position.set(0.03, camY, 0);
    group.add(bodyMesh);
    const lens = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.2, 12), bodyMat));
    lens.rotation.z = Math.PI / 2;
    lens.position.set(0.29, camY, 0);
    group.add(lens);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.02, 12), glassMat);
    glass.rotation.z = Math.PI / 2;
    glass.position.set(0.4, camY, 0);
    group.add(glass);
    // flip screen (angled out the back) + viewfinder
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.15, 0.2), screenMat);
    screen.position.set(-0.13, camY + 0.01, -0.13);
    screen.rotation.y = -0.6;
    group.add(screen);
    const screenBack = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.17, 0.22), bodyMat);
    screenBack.position.set(-0.14, camY + 0.01, -0.14);
    screenBack.rotation.y = -0.6;
    group.add(screenBack);
    const vf = cast(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.08), bodyMat));
    vf.position.set(-0.06, camY + 0.145, 0);
    group.add(vf);
    // top handle + antenna + red REC LED
    const handle = cast(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.06), metalMat));
    handle.position.set(0.02, camY + 0.19, 0);
    group.add(handle);
    const antenna = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 5), metalMat));
    antenna.position.set(-0.08, camY + 0.3, 0.05);
    antenna.rotation.z = 0.22;
    group.add(antenna);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 6), recMat);
    led.position.set(0.17, camY + 0.14, 0.07);
    group.add(led);
    const led2 = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), recMat);
    led2.position.set(0.17, camY + 0.14, -0.07);
    group.add(led2);
    return group;
  }
}
