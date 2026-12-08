import {
  AcousticRipple,
  BroodEgg,
  CaveEntrance,
  Enemy,
  FloatingText,
  Hatchling,
  NestPreview,
  Particle,
  PickupItem,
  PlayerNest,
  PlayerState,
  Projectile,
  ScorchDecal,
  SlashEffect,
  WeatherKind,
  WeatherParticle,
  WorldChunk,
  WorldLayer,
  WorldProp,
} from './types';
import {
  CHUNK_SIZE,
  getWeatherModifiers,
  THERMAL_HALF_ANGLE,
} from './rules';
import { SkyChunkData } from './sky';
import {
  CharacterAppearance,
  computeMatriarchStats,
  EvolutionState,
  resolveEvolvedForm,
} from './evolution';

export interface RenderSceneData {
  time: number;
  cameraX: number;
  cameraY: number;
  cameraZoom: number;
  shakeX: number;
  shakeY: number;
  viewW: number;
  viewH: number;
  chunks: WorldChunk[];
  nest: PlayerNest | null;
  nestPreview: NestPreview | null;
  acousticRipples: AcousticRipple[];
  player: PlayerState;
  enemies: Enemy[];
  eggs: BroodEgg[];
  hatchlings: Hatchling[];
  projectiles: Projectile[];
  scorchDecals: ScorchDecal[];
  slashEffects: SlashEffect[];
  particles: Particle[];
  weatherParticles: WeatherParticle[];
  weatherKind: WeatherKind;
  weatherIntensity: number;
  floatingTexts: FloatingText[];
  aimWorldX: number;
  aimWorldY: number;
  showReticle: boolean;
  evolution: EvolutionState;
  appearance: CharacterAppearance;
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

const SHADOW_DX = 0.42;
const SHADOW_DY = 0.52;

export function renderGameScene(ctx: CanvasRenderingContext2D, scene: RenderSceneData): void {
  const { viewW, viewH, cameraX, cameraY, cameraZoom, shakeX, shakeY, time } = scene;
  const zoom = Math.max(0.8, cameraZoom || 1);
  const effW = viewW / zoom;
  const effH = viewH / zoom;
  const camLeft = cameraX - effW * 0.5 + shakeX;
  const camTop = cameraY - effH * 0.5 + shakeY;

  // 1. Base Jungle Floor
  ctx.fillStyle = '#13281e';
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-camLeft, -camTop);

  // Subtle biome floor grid / moss texture lines
  drawFloorGrid(ctx, camLeft, camTop, effW, effH);

  // 2. Ground Patches & Scorch/Acid Decals
  for (let c = 0; c < scene.chunks.length; c++) {
    const chunk = scene.chunks[c];
    for (let i = 0; i < chunk.patches.length; i++) {
      const p = chunk.patches[i];
      if (!isVisible(p.x, p.y, p.rx + 20, camLeft, camTop, effW, effH)) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 2b. Player-Placed Burrow Nest Floor & Interior Fixtures
  if (
    scene.nest &&
    isVisible(
      scene.nest.x,
      scene.nest.y,
      scene.nest.radius + 120,
      camLeft,
      camTop,
      effW,
      effH
    )
  ) {
    drawPlayerNestFloor(ctx, scene.nest, time);
  }

  // 2b2. Live Nest Scouting Placement Preview Ring
  if (scene.nestPreview && scene.nestPreview.active) {
    drawNestPreview(ctx, scene.nestPreview, scene.player, time);
  }

  for (let i = 0; i < scene.scorchDecals.length; i++) {
    const d = scene.scorchDecals[i];
    if (!isVisible(d.x, d.y, d.radius + 10, camLeft, camTop, effW, effH)) continue;
    const fade = Math.min(1, d.life / 1.2);
    ctx.save();
    ctx.globalAlpha = 0.45 * fade;
    ctx.fillStyle = d.kind === 'thermal' ? '#4d7c0f' : '#3f6212';
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.65 * fade;
    ctx.fillStyle = d.kind === 'thermal' ? '#ea580c' : '#a3e635';
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.radius * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2c. Expanding Acoustic Ripples (sound waves detected by Eyeless Drones)
  for (let i = 0; i < scene.acousticRipples.length; i++) {
    const rp = scene.acousticRipples[i];
    if (!isVisible(rp.x, rp.y, rp.maxRadius + 20, camLeft, camTop, effW, effH)) continue;
    const t = Math.max(0, rp.life / rp.maxLife);
    ctx.save();
    ctx.globalAlpha = (rp.isRoar ? 0.62 : 0.34) * t;
    ctx.strokeStyle = rp.color;
    ctx.lineWidth = rp.isRoar ? 4.2 * t + 1 : 1.8;
    ctx.beginPath();
    if (rp.isRoar && rp.dirAngle !== undefined) {
      ctx.arc(rp.x, rp.y, rp.radius, rp.dirAngle - 0.72, rp.dirAngle + 0.72);
    } else {
      ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 3. Collect visible props & sort for 2.5D painter's order (by y)
  const visibleProps: WorldProp[] = [];
  const visiblePickups: PickupItem[] = [];
  for (let c = 0; c < scene.chunks.length; c++) {
    const ch = scene.chunks[c];
    for (let i = 0; i < ch.props.length; i++) {
      const p = ch.props[i];
      if (isVisible(p.x, p.y, p.radius + 110, camLeft, camTop, effW, effH)) {
        visibleProps.push(p);
      }
    }
    for (let i = 0; i < ch.pickups.length; i++) {
      const pk = ch.pickups[i];
      if (isVisible(pk.x, pk.y, 40, camLeft, camTop, effW, effH)) {
        visiblePickups.push(pk);
      }
    }
  }

  // 4. Cast Ground Shadows (Top-Left Directional Light)
  ctx.save();
  ctx.fillStyle = 'rgba(5, 11, 9, 0.38)';
  for (let i = 0; i < visibleProps.length; i++) {
    const p = visibleProps[i];
    if (p.kind === 'ice_patch' || p.kind === 'acid_pool' || p.isStump) continue;
    const sx = p.x + p.height * SHADOW_DX;
    const sy = p.y + p.height * SHADOW_DY;
    ctx.beginPath();
    ctx.ellipse(sx, sy, p.radius * 1.18, p.radius * 0.84, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < scene.eggs.length; i++) {
    const e = scene.eggs[i];
    ctx.beginPath();
    ctx.ellipse(e.x + 8, e.y + 10, e.radius * 1.1, e.radius * 0.78, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < scene.hatchlings.length; i++) {
    const h = scene.hatchlings[i];
    ctx.beginPath();
    ctx.ellipse(h.x + 7, h.y + 9, h.radius * 1.1, h.radius * 0.75, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < scene.enemies.length; i++) {
    const en = scene.enemies[i];
    if (!isVisible(en.x, en.y, 80, camLeft, camTop, effW, effH)) continue;
    ctx.beginPath();
    ctx.ellipse(en.x + 12, en.y + 15, en.radius * 1.15, en.radius * 0.82, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  const matStats = computeMatriarchStats(scene.evolution, scene.appearance);
  const leapShadowScale = scene.player.isLeaping ? 1.25 : 1;
  ctx.beginPath();
  ctx.ellipse(
    scene.player.x + 15 * matStats.scaleMultiplier * leapShadowScale,
    scene.player.y + 19 * matStats.scaleMultiplier * leapShadowScale,
    scene.player.radius * 1.28 * matStats.scaleMultiplier,
    scene.player.radius * 0.88 * matStats.scaleMultiplier,
    0.3,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();

  // 5. Ferns, Ice Patches, & Acid Pools (ground surface props)
  for (let i = 0; i < visibleProps.length; i++) {
    const p = visibleProps[i];
    if (p.kind === 'ice_patch') {
      drawIcePatch(ctx, p, time);
    } else if (p.kind === 'acid_pool') {
      drawAcidPool(ctx, p, time);
    } else if (p.kind === 'fern') {
      drawFern(ctx, p, time);
    }
  }

  // 6. Pickups / Foraging Items
  for (let i = 0; i < visiblePickups.length; i++) {
    drawPickup(ctx, visiblePickups[i], time);
  }

  // 7. Brood Eggs
  for (let i = 0; i < scene.eggs.length; i++) {
    drawBroodEgg(ctx, scene.eggs[i], time);
  }

  // 8. Enemy Searchlights & Attack Telegraphs
  for (let i = 0; i < scene.enemies.length; i++) {
    const en = scene.enemies[i];
    if (en.kind === 'hunter' && en.aiState !== 'ko') {
      drawHunterSearchlight(ctx, en);
    }
    if (en.aiState === 'windup' || en.aiState === 'barrage') {
      drawEnemyTelegraph(ctx, en);
    }
  }

  // 9. Depth-sorted Mid-layer
  type DrawItem = { y: number; draw: () => void };
  const midItems: DrawItem[] = [];

  for (let i = 0; i < visibleProps.length; i++) {
    const p = visibleProps[i];
    if (p.kind === 'fern' || p.kind === 'ice_patch' || p.kind === 'acid_pool') continue;
    midItems.push({
      y: p.y,
      draw: () => {
        if (p.kind === 'tree') drawTreeTrunk(ctx, p);
        else if (p.kind === 'boulder') drawBoulder(ctx, p);
        else if (p.kind === 'crate') drawCrate(ctx, p);
        else if (p.kind === 'barricade') drawBarricade(ctx, p);
        else if (p.kind === 'outpost') drawOutpost(ctx, p);
        else if (p.kind === 'altar') drawAltar(ctx, p, time);
      },
    });
  }

  // Player Nest Perimeter Walls (Defense rocks & Wood reinforcements)
  if (
    scene.nest &&
    scene.nest.walls.length > 0 &&
    isVisible(
      scene.nest.x,
      scene.nest.y,
      scene.nest.radius + 120,
      camLeft,
      camTop,
      effW,
      effH
    )
  ) {
    for (let i = 0; i < scene.nest.walls.length; i++) {
      const w = scene.nest.walls[i];
      midItems.push({
        y: w.y,
        draw: () =>
          w.kind === 'wood'
            ? drawNestWoodStake(ctx, w.x, w.y, w.radius, i)
            : drawSanctuaryRidgeRock(ctx, w.x, w.y, w.radius, i),
      });
    }
  }

  for (let i = 0; i < scene.hatchlings.length; i++) {
    const h = scene.hatchlings[i];
    midItems.push({
      y: h.y,
      draw: () => drawHatchling(ctx, h, time, scene.evolution, scene.appearance),
    });
  }

  for (let i = 0; i < scene.enemies.length; i++) {
    const en = scene.enemies[i];
    if (!isVisible(en.x, en.y, 110, camLeft, camTop, effW, effH)) continue;
    midItems.push({
      y: en.y,
      draw: () => drawEnemy(ctx, en, time),
    });
  }

  midItems.push({
    y: scene.player.y + (scene.player.isLeaping ? 60 : 0),
    draw: () => drawPlayerMatriarch(ctx, scene.player, time, scene.evolution, scene.appearance),
  });

  midItems.sort((a, b) => a.y - b.y);
  for (let i = 0; i < midItems.length; i++) {
    midItems[i].draw();
  }

  // 10. Thermal Breath Cone & Claw Slash Arcs
  if (scene.player.isBreathing) {
    drawThermalCone(ctx, scene.player, time, scene.evolution, scene.appearance);
  }

  for (let i = 0; i < scene.slashEffects.length; i++) {
    drawSlashArc(ctx, scene.slashEffects[i]);
  }

  // 11. Projectiles
  for (let i = 0; i < scene.projectiles.length; i++) {
    drawProjectile(ctx, scene.projectiles[i], time);
  }

  // 12. Particles
  for (let i = 0; i < scene.particles.length; i++) {
    const pt = scene.particles[i];
    if (!pt.active) continue;
    drawParticle(ctx, pt);
  }

  // 13. Tree Canopies & Stealth Nest Cover (overhead 2.5D layer)
  for (let i = 0; i < visibleProps.length; i++) {
    const p = visibleProps[i];
    if (p.kind === 'tree' && !p.isStump) {
      drawTreeCanopy(ctx, p, scene.player, time);
    }
  }

  if (
    scene.nest &&
    scene.nest.suitability === 'stealth' &&
    scene.nest.canopyAlpha > 0.04 &&
    isVisible(
      scene.nest.x,
      scene.nest.y,
      scene.nest.radius + 120,
      camLeft,
      camTop,
      effW,
      effH
    )
  ) {
    drawStealthNestCover(ctx, scene.nest);
  }

  // 14. Floating Damage & Heal Numbers
  for (let i = 0; i < scene.floatingTexts.length; i++) {
    const ft = scene.floatingTexts[i];
    if (!ft.active) continue;
    const progress = 1 - ft.life / ft.maxLife;
    const popScale = progress < 0.16 ? 1 + (0.16 - progress) * 2.2 : 1;
    const alpha = Math.min(1, ft.life / (ft.maxLife * 0.4));
    const label = ft.icon ? `${ft.icon} ${ft.text}` : ft.text;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `800 ${Math.round(14 * ft.scale * popScale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.8;
    ctx.strokeStyle = '#07110d';
    ctx.strokeText(label, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(label, ft.x, ft.y);
    ctx.restore();
  }

  // 15. Aim Reticle in World Space
  if (scene.showReticle) {
    drawAimReticle(ctx, scene.aimWorldX, scene.aimWorldY, scene.player);
  }

  ctx.restore();

  // 16. Weather System
  drawWeatherOverlay(
    ctx,
    viewW,
    viewH,
    scene.weatherKind,
    scene.weatherIntensity,
    scene.weatherParticles
  );

  // 17. Subtle Atmospheric Canopy Vignette + Low HP Edge Pulse
  drawAtmosphereOverlay(ctx, viewW, viewH, scene.player, time);
}

function isVisible(
  x: number,
  y: number,
  pad: number,
  camLeft: number,
  camTop: number,
  viewW: number,
  viewH: number
): boolean {
  return (
    x + pad >= camLeft &&
    x - pad <= camLeft + viewW &&
    y + pad >= camTop &&
    y - pad <= camTop + viewH
  );
}

function drawFloorGrid(
  ctx: CanvasRenderingContext2D,
  camLeft: number,
  camTop: number,
  viewW: number,
  viewH: number
): void {
  const step = 120;
  const startX = Math.floor(camLeft / step) * step;
  const startY = Math.floor(camTop / step) * step;

  ctx.save();
  ctx.strokeStyle = 'rgba(134, 239, 172, 0.04)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = startX; x < camLeft + viewW + step; x += step) {
    ctx.moveTo(x, camTop);
    ctx.lineTo(x, camTop + viewH);
  }
  for (let y = startY; y < camTop + viewH + step; y += step) {
    ctx.moveTo(camLeft, y);
    ctx.lineTo(camLeft + viewW, y);
  }
  ctx.stroke();

  // Deterministic tiny grass blades
  const bladeStep = 90;
  const bx0 = Math.floor(camLeft / bladeStep) * bladeStep;
  const by0 = Math.floor(camTop / bladeStep) * bladeStep;
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.14)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = bx0; x < camLeft + viewW + bladeStep; x += bladeStep) {
    for (let y = by0; y < camTop + viewH + bladeStep; y += bladeStep) {
      const h = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;
      if (h > 0.45) continue;
      const gx = x + h * 65;
      const gy = y + ((h * 17) % 1) * 65;
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3, gy - 8);
      ctx.moveTo(gx + 2, gy);
      ctx.lineTo(gx + 5, gy - 7);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawFern(ctx: CanvasRenderingContext2D, p: WorldProp, time: number): void {
  const sway = Math.sin(time * 2.1 + p.swayPhase) * 0.06;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation + sway);
  const fronds = 6;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? '#1f643e' : '#287a4a';
    ctx.strokeStyle = '#091b12';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(p.radius * 0.55, -p.radius * 0.34, p.radius * 1.05, 0);
    ctx.quadraticCurveTo(p.radius * 0.55, p.radius * 0.34, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBoulder(ctx: CanvasRenderingContext2D, p: WorldProp): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  const r = p.radius;
  // Base body
  ctx.fillStyle = '#384644';
  ctx.strokeStyle = '#091310';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-r * 0.9, r * 0.25);
  ctx.lineTo(-r * 0.72, -r * 0.75);
  ctx.lineTo(r * 0.15, -r * 0.95);
  ctx.lineTo(r * 0.92, -r * 0.35);
  ctx.lineTo(r * 0.8, r * 0.65);
  ctx.lineTo(-r * 0.2, r * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Top-left sunlit facet
  ctx.fillStyle = '#5a6e69';
  ctx.beginPath();
  ctx.moveTo(-r * 0.75, -r * 0.6);
  ctx.lineTo(r * 0.12, -r * 0.85);
  ctx.lineTo(r * 0.25, -r * 0.1);
  ctx.lineTo(-r * 0.55, r * 0.1);
  ctx.closePath();
  ctx.fill();

  // Moss cap
  ctx.fillStyle = '#2d7047';
  ctx.beginPath();
  ctx.ellipse(-r * 0.2, -r * 0.55, r * 0.42, r * 0.2, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCrate(ctx: CanvasRenderingContext2D, p: WorldProp): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation * 0.18);
  const s = p.radius * 1.45;
  const hs = s * 0.5;
  const depth = 11;

  // Front extruded face (2.5D)
  ctx.fillStyle = p.hitFlash > 0 ? '#fde68a' : '#5c3c22';
  ctx.strokeStyle = '#120b06';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.rect(-hs, -hs + depth * 0.4, s, s);
  ctx.fill();
  ctx.stroke();

  // Top sunlit lid
  ctx.fillStyle = p.hitFlash > 0 ? '#fef3c7' : '#8b5e34';
  ctx.beginPath();
  ctx.rect(-hs, -hs - depth * 0.4, s, s);
  ctx.fill();
  ctx.stroke();

  // Cross brace & iron corners
  ctx.strokeStyle = '#3b2412';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-hs + 4, -hs - depth * 0.4 + 4);
  ctx.lineTo(hs - 4, hs - depth * 0.4 - 4);
  ctx.stroke();

  if (p.hp < p.maxHp) {
    drawPropHpBar(ctx, p, -hs - 14);
  }
  ctx.restore();
}

function drawBarricade(ctx: CanvasRenderingContext2D, p: WorldProp): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  const r = p.radius;

  // Sharpened wooden stakes
  ctx.strokeStyle = '#140c06';
  ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i++) {
    ctx.fillStyle = p.hitFlash > 0 ? '#fde68a' : '#784f2c';
    ctx.beginPath();
    ctx.moveTo(i * 11 - 5, 10);
    ctx.lineTo(i * 11, -r * 0.95);
    ctx.lineTo(i * 11 + 5, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Crossbeam
  ctx.fillStyle = p.hitFlash > 0 ? '#fef3c7' : '#58381d';
  ctx.fillRect(-r * 0.9, -4, r * 1.8, 10);
  ctx.strokeRect(-r * 0.9, -4, r * 1.8, 10);

  if (p.hp < p.maxHp) {
    ctx.rotate(-p.rotation);
    drawPropHpBar(ctx, p, -r - 8);
  }
  ctx.restore();
}

function drawPropHpBar(ctx: CanvasRenderingContext2D, p: WorldProp, yOff: number): void {
  const w = 34;
  const ratio = Math.max(0, p.hp / p.maxHp);
  ctx.fillStyle = 'rgba(10, 18, 14, 0.85)';
  ctx.fillRect(-w * 0.5, yOff, w, 5);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-w * 0.5 + 1, yOff + 1, (w - 2) * ratio, 3);
}

function drawPlayerNestFloor(
  ctx: CanvasRenderingContext2D,
  nest: PlayerNest,
  time: number
): void {
  ctx.save();
  ctx.translate(nest.x, nest.y);

  const ringColor =
    nest.suitability === 'defense'
      ? '#38bdf8'
      : nest.suitability === 'stealth'
        ? '#4ade80'
        : '#fbbf24';

  // Outer burrow apron
  ctx.fillStyle =
    nest.suitability === 'defense'
      ? '#0b181c'
      : nest.suitability === 'stealth'
        ? '#0b1b12'
        : '#1e1b10';
  ctx.beginPath();
  ctx.arc(0, 0, nest.radius + 14, 0, Math.PI * 2);
  ctx.fill();

  const floorGrad = ctx.createRadialGradient(0, -10, 18, 0, 0, nest.radius);
  floorGrad.addColorStop(
    0,
    nest.suitability === 'defense' ? '#173038' : nest.suitability === 'stealth' ? '#153220' : '#2a2617'
  );
  floorGrad.addColorStop(1, '#0d1a16');
  ctx.fillStyle = floorGrad;
  ctx.beginPath();
  ctx.arc(0, 0, nest.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ringColor;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, nest.radius - 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // 1. Brood Mound
  const mx = nest.mound.x - nest.x;
  const my = nest.mound.y - nest.y;
  const moundPulse = 1 + Math.sin(time * 3.2) * 0.05;
  ctx.save();
  ctx.translate(mx, my);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.beginPath();
  ctx.arc(0, 0, nest.mound.radius * 1.25 * moundPulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#193b47';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, nest.mound.radius * 0.88, nest.mound.radius * 0.72, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#67e8f9';
  ctx.beginPath();
  ctx.arc(-7, -3, 4.5, 0, Math.PI * 2);
  ctx.arc(8, 3, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(186, 230, 253, 0.88)';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`MOUND (${nest.hatchMultiplier.toFixed(1)}x)`, 0, nest.mound.radius + 13);
  ctx.restore();

  // 2. Food Larder
  const lx = nest.larder.x - nest.x;
  const ly = nest.larder.y - nest.y;
  const fillRatio = Math.min(1, nest.larder.foodBank / Math.max(1, nest.larder.maxFood));
  ctx.save();
  ctx.translate(lx, ly);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.beginPath();
  ctx.arc(0, 0, nest.larder.radius * 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#163529';
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, nest.larder.radius * 0.76, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (fillRatio > 0) {
    ctx.strokeStyle = '#6ee7b7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, nest.larder.radius * 0.96, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fillRatio);
    ctx.stroke();
  }
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(-5, 3, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.arc(5, -3, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(167, 243, 208, 0.9)';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`LARDER ${Math.round(nest.larder.foodBank)}/${nest.larder.maxFood}`, 0, nest.larder.radius + 14);
  ctx.restore();

  // 3. Thermal Vent
  const vx = nest.vent.x - nest.x;
  const vy = nest.vent.y - nest.y;
  const ventGlow = 0.65 + Math.sin(time * 5.2) * 0.25;
  ctx.save();
  ctx.translate(vx, vy);
  ctx.fillStyle = `rgba(249, 115, 22, ${0.22 * ventGlow})`;
  ctx.beginPath();
  ctx.arc(0, 0, nest.vent.radius * 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#291a16';
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, nest.vent.radius * 0.76, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(0, 0, nest.vent.radius * 0.36 * ventGlow, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(254, 215, 170, 0.9)';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('THERMAL VENT', 0, nest.vent.radius + 14);
  ctx.restore();

  ctx.restore();
}

function drawNestPreview(
  ctx: CanvasRenderingContext2D,
  preview: NestPreview,
  player: PlayerState,
  time: number
): void {
  const pulse = 1 + Math.sin(time * 5) * 0.03;
  const color = !preview.valid
    ? '#ef4444'
    : preview.suitability === 'defense'
      ? '#38bdf8'
      : preview.suitability === 'stealth'
        ? '#4ade80'
        : '#fbbf24';

  ctx.save();
  // Tether line from player to preview spot
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1.8;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(preview.x, preview.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ground preview ring
  ctx.translate(preview.x, preview.y);
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, preview.radius * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.88;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, preview.radius * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Inner mound footprint preview
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.stroke();

  // Terrain evaluation label
  ctx.globalAlpha = 1;
  ctx.font = '800 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#07110d';
  ctx.strokeText(preview.label, 0, -preview.radius - 18);
  ctx.fillStyle = color;
  ctx.fillText(preview.label, 0, -preview.radius - 18);

  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.strokeText(preview.detail, 0, -preview.radius - 2);
  ctx.fillStyle = '#e2f5ea';
  ctx.fillText(preview.detail, 0, -preview.radius - 2);
  ctx.restore();
}

function drawNestWoodStake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  idx: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((idx * 0.85) % (Math.PI * 2));
  ctx.fillStyle = '#6b4222';
  ctx.strokeStyle = '#140c06';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a16207';
  ctx.beginPath();
  ctx.moveTo(-4, -radius * 0.9);
  ctx.lineTo(5, 0);
  ctx.lineTo(-4, radius * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawStealthNestCover(ctx: CanvasRenderingContext2D, nest: PlayerNest): void {
  ctx.save();
  ctx.globalAlpha = nest.canopyAlpha;
  ctx.translate(nest.x, nest.y);
  const r = nest.radius + 10;
  ctx.fillStyle = '#103b24';
  ctx.strokeStyle = '#07170e';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rad = r * (i % 2 === 0 ? 1.02 : 0.88);
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(74, 222, 128, 0.85)';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('STEALTH CANOPY NEST', 0, 4);
  ctx.restore();
}

function drawSanctuaryRidgeRock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  idx: number
): void {
  ctx.save();
  ctx.translate(x, y);
  const rot = (idx * 1.17) % (Math.PI * 2);
  ctx.rotate(rot);
  ctx.fillStyle = '#2b3a3f';
  ctx.strokeStyle = '#071113';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.92, radius * 0.35);
  ctx.lineTo(-radius * 0.7, -radius * 0.82);
  ctx.lineTo(radius * 0.2, -radius * 0.96);
  ctx.lineTo(radius * 0.94, -radius * 0.3);
  ctx.lineTo(radius * 0.76, radius * 0.72);
  ctx.lineTo(-radius * 0.25, radius * 0.88);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#476168';
  ctx.beginPath();
  ctx.moveTo(-radius * 0.72, -radius * 0.72);
  ctx.lineTo(radius * 0.18, -radius * 0.86);
  ctx.lineTo(radius * 0.3, -radius * 0.1);
  ctx.lineTo(-radius * 0.45, radius * 0.1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(165, 243, 252, 0.35)';
  ctx.beginPath();
  ctx.ellipse(-radius * 0.18, -radius * 0.5, radius * 0.4, radius * 0.16, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawIcePatch(ctx: CanvasRenderingContext2D, p: WorldProp, time: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  const shimmer = 0.22 + Math.sin(time * 2.2 + p.swayPhase) * 0.06;

  ctx.fillStyle = 'rgba(125, 211, 252, 0.34)';
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, p.radius, p.radius * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = `rgba(224, 242, 254, ${shimmer.toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(-p.radius * 0.22, -p.radius * 0.16, p.radius * 0.56, p.radius * 0.28, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAcidPool(ctx: CanvasRenderingContext2D, p: WorldProp, time: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);

  ctx.fillStyle = 'rgba(77, 124, 15, 0.45)';
  ctx.strokeStyle = 'rgba(163, 230, 53, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, p.radius, p.radius * 0.76, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(163, 230, 53, 0.52)';
  ctx.beginPath();
  ctx.ellipse(0, 0, p.radius * 0.65, p.radius * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  const b1 = ((time * 1.4 + p.swayPhase) % 1) * 5;
  ctx.fillStyle = '#ecfccb';
  ctx.beginPath();
  ctx.arc(-p.radius * 0.28, 4 - b1, 3.2, 0, Math.PI * 2);
  ctx.arc(p.radius * 0.24, -6 + b1 * 0.7, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawOutpost(ctx: CanvasRenderingContext2D, p: WorldProp): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation * 0.12);
  const s = p.radius * 1.48;
  const hs = s * 0.5;

  // Base timber shelter
  ctx.fillStyle = p.hitFlash > 0 ? '#fde68a' : '#4a321d';
  ctx.strokeStyle = '#120b06';
  ctx.lineWidth = 2.4;
  ctx.fillRect(-hs, -hs + 6, s, s - 4);
  ctx.strokeRect(-hs, -hs + 6, s, s - 4);

  // Corrugated / planked roof
  ctx.fillStyle = p.hitFlash > 0 ? '#fef3c7' : '#7c512b';
  ctx.fillRect(-hs - 3, -hs - 5, s + 6, s * 0.74);
  ctx.strokeRect(-hs - 3, -hs - 5, s + 6, s * 0.74);

  // Amber expedition lantern & cross brace
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  if (p.hp < p.maxHp) {
    drawPropHpBar(ctx, p, -hs - 16);
  }
  ctx.restore();
}

function drawAltar(ctx: CanvasRenderingContext2D, p: WorldProp, time: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  const pulse = 0.75 + Math.sin(time * 3.8 + p.swayPhase) * 0.25;

  ctx.fillStyle = `rgba(34, 211, 238, ${0.18 * pulse})`;
  ctx.beginPath();
  ctx.arc(0, 0, p.radius * 1.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2d3b38';
  ctx.strokeStyle = '#091310';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + p.rotation;
    const rx = Math.cos(a) * p.radius;
    const ry = Math.sin(a) * p.radius * 0.88;
    if (i === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing thermal glyph ring
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, p.radius * 0.56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#a5f3fc';
  ctx.beginPath();
  ctx.arc(0, 0, 5 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHunterSearchlight(ctx: CanvasRenderingContext2D, en: Enemy): void {
  const angle = en.spotlightAngle ?? en.angle;
  ctx.save();
  ctx.translate(en.x, en.y);
  ctx.rotate(angle);
  const grad = ctx.createRadialGradient(14, 0, 6, 14, 0, 210);
  grad.addColorStop(0, 'rgba(251, 191, 36, 0.32)');
  grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.arc(10, 0, 210, -0.34, 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTreeTrunk(ctx: CanvasRenderingContext2D, p: WorldProp): void {
  const shakeX = (p.shakeTimer ?? 0) > 0 ? Math.sin((p.shakeTimer ?? 0) * 65) * 4.5 : 0;
  ctx.save();
  ctx.translate(p.x + shakeX, p.y);

  if (p.isStump) {
    // Cut or charred tree stump
    ctx.fillStyle = p.charred ? '#1f1918' : '#4a301f';
    ctx.strokeStyle = '#090706';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + p.rotation;
      const r = i % 2 === 0 ? p.radius * 0.62 : p.radius * 0.42;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.charred ? '#36211c' : '#855836';
    ctx.beginPath();
    ctx.arc(0, -2, p.radius * 0.34, 0, Math.PI * 2);
    ctx.fill();
    if (p.charred) {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.6)';
      ctx.beginPath();
      ctx.arc(-2, -2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Flared roots
  ctx.fillStyle = p.hitFlash > 0 ? '#fde68a' : p.charred ? '#2b201c' : '#3b281c';
  ctx.strokeStyle = '#0c0907';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + p.rotation;
    const rx = Math.cos(a) * p.radius * 1.12;
    const ry = Math.sin(a) * p.radius * 1.05;
    if (i === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
    const ma = a + Math.PI / 5;
    ctx.lineTo(Math.cos(ma) * p.radius * 0.72, Math.sin(ma) * p.radius * 0.72);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rising trunk cylinder offset slightly up-left (2.5D angle)
  ctx.fillStyle = p.hitFlash > 0 ? '#fef3c7' : (p.burningTimer ?? 0) > 0 ? '#7c2d12' : '#523725';
  ctx.beginPath();
  ctx.arc(-3, -12, p.radius * 0.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (p.hp < p.maxHp) {
    drawPropHpBar(ctx, p, -p.radius - 16);
  }
  ctx.restore();
}

function drawTreeCanopy(
  ctx: CanvasRenderingContext2D,
  p: WorldProp,
  player: PlayerState,
  time: number
): void {
  const shakeX = (p.shakeTimer ?? 0) > 0 ? Math.sin((p.shakeTimer ?? 0) * 65) * 6 : 0;
  const swayX = Math.sin(time * 1.3 + p.swayPhase) * 3.5 + shakeX;
  const swayY = Math.cos(time * 1.1 + p.swayPhase) * 2.5;
  const cx = p.x - 6 + swayX;
  const cy = p.y - 34 + swayY;
  const canopyR = p.radius * 2.15;
  const isBurning = (p.burningTimer ?? 0) > 0;

  // Fade canopy slightly when player walks underneath
  const distToPlayer = Math.hypot(player.x - cx, player.y - cy);
  const alpha = distToPlayer < canopyR + 18 ? 0.56 : 0.94;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);

  // Dark leaf base layer
  ctx.fillStyle = isBurning ? '#431407' : p.variant === 1 ? '#114229' : '#144d30';
  ctx.strokeStyle = '#081a10';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + p.rotation;
    const r = canopyR * (i % 2 === 0 ? 1.0 : 0.82);
    const lx = Math.cos(a) * r;
    const ly = Math.sin(a) * r * 0.88;
    if (i === 0) ctx.moveTo(lx, ly);
    else ctx.lineTo(lx, ly);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Top-left sunlit or blazing foliage cluster
  ctx.fillStyle = isBurning ? '#ea580c' : p.variant === 2 ? '#23824f' : '#1f7447';
  ctx.beginPath();
  ctx.arc(-canopyR * 0.22, -canopyR * 0.22, canopyR * 0.62, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isBurning ? '#fde047' : '#38a169';
  ctx.beginPath();
  ctx.arc(-canopyR * 0.34, -canopyR * 0.32, canopyR * (isBurning ? 0.42 : 0.34), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawPickup(ctx: CanvasRenderingContext2D, pk: PickupItem, time: number): void {
  const bob = Math.sin(time * 3.8 + pk.bobPhase) * 3;
  ctx.save();
  ctx.translate(pk.x, pk.y + bob);

  // Soft glowing aura
  const glowColor =
    pk.kind === 'berry'
      ? 'rgba(244, 63, 94, 0.26)'
      : pk.kind === 'tuber'
        ? 'rgba(45, 212, 191, 0.28)'
        : pk.kind === 'fruit'
          ? 'rgba(251, 191, 36, 0.3)'
          : pk.kind === 'wood'
            ? 'rgba(217, 119, 6, 0.28)'
            : pk.kind === 'grub'
              ? 'rgba(163, 230, 53, 0.34)'
              : 'rgba(251, 113, 133, 0.34)';
  ctx.fillStyle = glowColor;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#07140d';
  ctx.lineWidth = 2;

  if (pk.kind === 'wood') {
    // Bundled tree branches / timber logs
    ctx.rotate(-0.35);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-10, -4, 20, 6);
    ctx.strokeRect(-10, -4, 20, 6);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-8, 1, 18, 5);
    ctx.strokeRect(-8, 1, 18, 5);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(-2, -5, 4, 12);
    ctx.strokeRect(-2, -5, 4, 12);
  } else if (pk.kind === 'grub') {
    // Plump canopy grub
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.ellipse(-3, 0, 6, 5, 0.2, 0, Math.PI * 2);
    ctx.ellipse(3, 1, 5.5, 4.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(6, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (pk.kind === 'berry') {
    // Leaf base + 3 crimson berries
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.ellipse(0, 4, 11, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const offsets = [
      [-4, 0],
      [4, 1],
      [0, -4],
    ];
    for (const [bx, by] of offsets) {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe4e6';
      ctx.beginPath();
      ctx.arc(bx - 1.5, by - 1.5, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pk.kind === 'tuber') {
    // Bioluminescent jungle mushroom
    ctx.fillStyle = '#d1fae5';
    ctx.fillRect(-3.5, 0, 7, 9);
    ctx.strokeRect(-3.5, 0, 7, 9);

    ctx.fillStyle = '#14b8a6';
    ctx.beginPath();
    ctx.arc(0, 0, 10, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#99f6e4';
    ctx.beginPath();
    ctx.arc(-3.5, -4, 2.1, 0, Math.PI * 2);
    ctx.arc(3, -3, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (pk.kind === 'fruit') {
    // Golden canopy fruit pod
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.ellipse(0, 1, 9, 11, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.ellipse(-3, -3, 3, 4.5, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(-2, -9);
    ctx.lineTo(3, -15);
    ctx.lineTo(6, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Nutrient meat/trophy core
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 7, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fecdd3';
    ctx.beginPath();
    ctx.arc(-2, -1, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawBroodEgg(ctx: CanvasRenderingContext2D, egg: BroodEgg, time: number): void {
  const progress = Math.min(1, egg.age / egg.hatchTime);
  const dropSquash =
    egg.age < 0.42 ? Math.exp((-egg.age / 0.42) * 5.5) * Math.sin((egg.age / 0.42) * Math.PI * 2.5) * 0.22 : 0;
  const wobble =
    progress > 0.55
      ? Math.sin(time * (14 + progress * 22) + egg.pulsePhase) * (0.06 + (progress - 0.55) * 0.35)
      : Math.sin(time * 4 + egg.pulsePhase) * 0.04;
  const pulse = 1 + Math.sin(time * (5 + progress * 8) + egg.pulsePhase) * (0.05 + progress * 0.05);
  const isDrone = egg.variant === 'drone';
  const isSpitter = egg.variant === 'spitter';

  ctx.save();
  ctx.translate(egg.x, egg.y);

  // Incubation progress ring
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 2, egg.radius + 7, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = isDrone ? '#a5f3fc' : isSpitter ? '#a3e635' : '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 2, egg.radius + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
  ctx.stroke();

  // Egg shell with landing bounce & pre-hatch wobble
  ctx.rotate(wobble);
  ctx.scale(pulse + dropSquash * 0.6, 2 - pulse - dropSquash);
  ctx.fillStyle = isDrone ? '#273a42' : isSpitter ? '#1e3a28' : '#1e3a4c';
  ctx.strokeStyle = '#071117';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, egg.radius * 0.85, egg.radius * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glowing inner core + cracking fissures when approaching hatch
  if (progress > 0.5) {
    const crackAlpha = Math.min(0.95, (progress - 0.5) * 1.9);
    ctx.strokeStyle = isDrone
      ? `rgba(207, 250, 254, ${crackAlpha})`
      : isSpitter
        ? `rgba(190, 242, 100, ${crackAlpha})`
        : `rgba(103, 232, 249, ${crackAlpha})`;
    ctx.lineWidth = 1.6 + crackAlpha * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -egg.radius * 0.95);
    ctx.lineTo(-4, -3);
    ctx.lineTo(3, 4);
    ctx.lineTo(-2, egg.radius * 0.8);
    ctx.moveTo(-4, -3);
    ctx.lineTo(-8, 2);
    ctx.moveTo(3, 4);
    ctx.lineTo(8, -1);
    ctx.stroke();
  }

  // Glowing veins / acoustic crest lines
  ctx.strokeStyle = isDrone
    ? '#cffafe'
    : isSpitter
      ? '#bef264'
      : progress > 0.75
        ? '#a3e635'
        : '#67e8f9';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (isDrone) {
    ctx.arc(0, -2, 6, Math.PI * 1.15, Math.PI * 1.85);
    ctx.moveTo(0, -10);
    ctx.arc(0, 0, 10, Math.PI * 1.2, Math.PI * 1.8);
  } else {
    ctx.moveTo(-4, -8);
    ctx.lineTo(1, -2);
    ctx.lineTo(-3, 5);
    ctx.moveTo(1, -2);
    ctx.lineTo(6, 3);
  }
  ctx.stroke();

  ctx.restore();
}

function drawHatchling(
  ctx: CanvasRenderingContext2D,
  h: Hatchling,
  time: number,
  evolution: EvolutionState,
  appearance: CharacterAppearance
): void {
  const isDrone = h.variant === 'drone';
  const isSpitter = h.variant === 'spitter';
  const matureScale = isDrone && h.matured ? 1.24 : 1.0;
  const dpsScale = (1 + evolution.broodDps * 0.08) * matureScale;

  ctx.save();
  ctx.translate(h.x, h.y);

  // Subtle acoustic alert halo above drone when rushing a sound source
  if (isDrone && h.soundTargetTimer > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 17 + Math.sin(time * 16) * 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.rotate(h.angle);
  ctx.scale(dpsScale, dpsScale);

  const legSwing = Math.sin(h.gaitPhase) * 4;
  ctx.strokeStyle = '#06120e';
  ctx.lineWidth = 1.8;

  // Tail
  const tailWag = Math.sin(time * (12 + evolution.broodSpeed * 2) + h.id) * 4;
  ctx.fillStyle = isDrone ? '#cbd5e1' : shadeHex(appearance.carapaceColor, 0.85);
  ctx.beginPath();
  ctx.moveTo(-8, -3);
  ctx.quadraticCurveTo(-16, tailWag, -22 - evolution.broodSpeed * 1.5, tailWag * 0.6);
  ctx.lineTo(-8, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Speed fins when Brood Reflexes upgraded
  if (evolution.broodSpeed >= 2) {
    ctx.fillStyle = appearance.glowColor;
    ctx.beginPath();
    ctx.moveTo(-1, -7);
    ctx.lineTo(-10, -13);
    ctx.lineTo(-7, -5);
    ctx.closePath();
    ctx.moveTo(-1, 7);
    ctx.lineTo(-10, 13);
    ctx.lineTo(-7, 5);
    ctx.closePath();
    ctx.fill();
  }

  // Digitigrade hind legs (extra chitinous pair if matured acoustic drone)
  ctx.fillStyle = isDrone ? '#64748b' : shadeHex(appearance.carapaceColor, 1.05);
  ctx.beginPath();
  ctx.ellipse(-4 + legSwing, -8, 4.5, 2.5, 0.3, 0, Math.PI * 2);
  ctx.ellipse(-4 - legSwing, 8, 4.5, 2.5, -0.3, 0, Math.PI * 2);
  if (isDrone) {
    ctx.ellipse(2 - legSwing * 0.7, -8.5, 3.8, 2.1, -0.2, 0, Math.PI * 2);
    ctx.ellipse(2 + legSwing * 0.7, 8.5, 3.8, 2.1, 0.2, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  // Armored body
  ctx.fillStyle = h.hitFlash > 0
    ? '#ffffff'
    : isDrone
      ? '#475569'
      : isSpitter
        ? '#166534'
        : shadeHex(appearance.carapaceColor, 1.35);
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Spitter acid glands
  if (isSpitter) {
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.arc(-2, -4.5, 2.8, 0, Math.PI * 2);
    ctx.arc(-2, 4.5, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Evolved venom fangs when Brood DPS >= 2 or mature drone pincers
  if (evolution.broodDps >= 2 || (isDrone && h.matured)) {
    ctx.fillStyle = isDrone ? '#e2e8f0' : '#fef08a';
    ctx.beginPath();
    ctx.moveTo(10, -3.5);
    ctx.lineTo(18, -5.8);
    ctx.lineTo(13, -1.5);
    ctx.closePath();
    ctx.moveTo(10, 3.5);
    ctx.lineTo(18, 5.8);
    ctx.lineTo(13, 1.5);
    ctx.closePath();
    ctx.fill();
  }

  if (isDrone) {
    // Eyeless Acoustic Hunter Drone head dome + twitching acoustic ear crests (ZERO eyes)
    const earTwitch = Math.sin(time * 18 + h.id * 3) * 0.18;
    ctx.fillStyle = '#38bdf8';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(2, side * 6);
      ctx.rotate(side * (0.45 + earTwitch));
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-5, side * 7, -11, side * 9);
      ctx.quadraticCurveTo(-3, side * 2, 2, -side * 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Smooth pale eyeless cranial carapace plate
    ctx.fillStyle = h.hitFlash > 0 ? '#ffffff' : '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(3, -5.5);
    ctx.quadraticCurveTo(14, -4, 15, 0);
    ctx.quadraticCurveTo(14, 4, 3, 5.5);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle acoustic seam slit instead of eyes
    ctx.strokeStyle = '#082f49';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(12, 0);
    ctx.stroke();
  } else {
    // Spiked head crest
    ctx.fillStyle = appearance.accentColor;
    ctx.beginPath();
    ctx.moveTo(4, -5);
    ctx.lineTo(14, 0);
    ctx.lineTo(4, 5);
    ctx.lineTo(1, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fierce eyes for standard/spitter brood
    ctx.fillStyle = isSpitter ? '#bef264' : appearance.glowColor;
    ctx.beginPath();
    ctx.arc(8, -2.2, 1.7, 0, Math.PI * 2);
    ctx.arc(8, 2.2, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPlayerMatriarch(
  ctx: CanvasRenderingContext2D,
  p: PlayerState,
  time: number,
  evolution: EvolutionState,
  appearance: CharacterAppearance
): void {
  const matStats = computeMatriarchStats(evolution, appearance);
  const evolvedForm = resolveEvolvedForm(evolution);
  const leapScaleBoost = p.isLeaping ? 1.24 : 1.0;
  const totalScale = 1.18 * matStats.scaleMultiplier * leapScaleBoost;
  const flash = p.hitFlash > 0;

  // Tier 3 Apex form tints
  const carapaceBase =
    evolvedForm === 'stalker_arachnid'
      ? '#151821'
      : evolvedForm === 'pyre_maw'
        ? '#3b1e1c'
        : appearance.carapaceColor;
  const carapacePlate = shadeHex(carapaceBase, 1.52);
  const limbColor = shadeHex(carapaceBase, 1.28);
  const limbDark = shadeHex(carapaceBase, 0.92);
  const accent =
    evolvedForm === 'pyre_maw'
      ? '#fb923c'
      : evolvedForm === 'stalker_arachnid'
        ? '#818cf8'
        : appearance.accentColor;
  const glow =
    evolvedForm === 'pyre_maw'
      ? '#fde047'
      : evolvedForm === 'brood_matriarch'
        ? '#38bdf8'
        : appearance.glowColor;

  const torsoLen = appearance.torsoLength;
  const posture = appearance.abdomenPosture;
  const hasDorsalSpines =
    appearance.features.dorsalSpines ||
    evolution.bodyGrowth >= 1 ||
    evolvedForm === 'brood_matriarch';
  const hasThermalSac = appearance.features.thermalSac || evolvedForm === 'pyre_maw';
  const hasChitinPlates =
    appearance.features.chitinPlates || evolvedForm === 'brood_matriarch';
  const hasShoulderPlates = appearance.features.shoulderPlates || evolution.bodyGrowth >= 1;
  const hasWingFins = appearance.features.wingFins;
  const hasTailBarb = appearance.features.tailBarb || evolution.bodyGrowth >= 2;
  const hasMandibles = appearance.features.mandibles || evolution.bodyGrowth >= 3;

  ctx.save();
  ctx.translate(p.x, p.y - (p.isLeaping ? 14 : 0));

  if (p.isLeaping) {
    ctx.fillStyle = 'rgba(103, 232, 249, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, 32 * matStats.scaleMultiplier, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.scale(p.squashX * totalScale, p.squashY * totalScale);

  // Body & tail orientation follows bodyAngle; head tracks aim angle
  ctx.save();
  ctx.rotate(p.bodyAngle);

  const stride = Math.sin(p.gaitPhase);
  const strideCos = Math.cos(p.gaitPhase);
  const tailSway = Math.sin(p.tailPhase) * (6 - posture * 4);
  const tailLen = 38 * appearance.tailScale;
  const rearShift = -14 * torsoLen;
  const frontShift = 8 * torsoLen;
  const stanceWidth = 1 + posture * 0.22;

  ctx.strokeStyle = '#060d0b';
  ctx.lineWidth = 2.4;

  // Optional Thermal Glider Wing Fins
  if (hasWingFins) {
    const flap = Math.sin(time * 5 + p.gaitPhase * 0.4) * 2.5;
    ctx.fillStyle = flash ? '#ffffff' : shadeHex(carapaceBase, 1.18);
    ctx.beginPath();
    ctx.moveTo(6, -12);
    ctx.quadraticCurveTo(-8, -28 - flap, -22, -23 - flap);
    ctx.lineTo(-10, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(6, 12);
    ctx.quadraticCurveTo(-8, 28 + flap, -22, 23 + flap);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(-17, -21 - flap);
    ctx.moveTo(0, 13);
    ctx.lineTo(-17, 21 + flap);
    ctx.stroke();
    ctx.strokeStyle = '#060d0b';
    ctx.lineWidth = 2.4;
  }

  // 1. Multi-segment articulated spiked tail (shifts cleanly with torsoLen & posture)
  const tailBaseX = rearShift - 4;
  ctx.fillStyle = flash ? '#ffffff' : limbDark;
  ctx.beginPath();
  ctx.moveTo(tailBaseX, -8);
  ctx.quadraticCurveTo(
    tailBaseX - tailLen * 0.48,
    tailSway * 0.7 - 5,
    tailBaseX - tailLen,
    tailSway
  );
  ctx.quadraticCurveTo(
    tailBaseX - tailLen * 0.48,
    tailSway * 0.7 + 5,
    tailBaseX,
    8
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (hasTailBarb) {
    const tipX = tailBaseX - tailLen;
    const tipY = tailSway;
    ctx.fillStyle = flash ? '#ffffff' : accent;
    ctx.beginPath();
    ctx.moveTo(tipX + 6, tipY - 5.5);
    ctx.lineTo(tipX - 12, tipY);
    ctx.lineTo(tipX + 6, tipY + 5.5);
    ctx.lineTo(tipX + 2, tipY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = accent;
  const tailSpineCount = 3 + Math.min(2, evolution.bodyGrowth);
  for (let i = 1; i <= tailSpineCount; i++) {
    const frac = i / (tailSpineCount + 0.5);
    const tx = tailBaseX - tailLen * frac;
    const ty = tailSway * frac;
    ctx.beginPath();
    ctx.moveTo(tx + 3, ty - 2.3);
    ctx.lineTo(tx - 4.5, ty);
    ctx.lineTo(tx + 3, ty + 2.3);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Rear Brood Sac / Abdomen (scales with posture & Brood Matriarch form)
  const matriarchBoost = evolvedForm === 'brood_matriarch' ? 1.28 : 1.0;
  const broodPulse =
    (1 + Math.sin(time * 4) * 0.05 + evolution.broodCap * 0.04) *
    matriarchBoost *
    (1 - posture * 0.14);
  ctx.fillStyle = flash ? '#ffffff' : shadeHex(carapaceBase, 1.15);
  ctx.beginPath();
  ctx.ellipse(rearShift, 0, 11.5 * broodPulse, 10.5 * broodPulse, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (hasThermalSac) {
    ctx.fillStyle = p.isBreathing ? '#fb923c' : glow;
    ctx.beginPath();
    ctx.arc(rearShift - 1, 0, 4.6 + evolution.broodCap * 0.45, 0, Math.PI * 2);
    ctx.fill();
    if (evolvedForm === 'brood_matriarch') {
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(rearShift + 2, -4, 2.2, 0, Math.PI * 2);
      ctx.arc(rearShift + 2, 4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Digitigrade Hind Legs + Dynamic Extra Leg Pairs (Torso Length & Stalker-Arachnid)
  const drawLegPair = (xPos: number, spreadY: number, phaseOffset: number, lenScale: number) => {
    for (const side of [-1, 1] as const) {
      const ph = side === -1 ? phaseOffset : -phaseOffset;
      ctx.save();
      ctx.translate(xPos, side * spreadY * stanceWidth);
      ctx.rotate(side * 0.28 + ph * 0.38);
      ctx.fillStyle = flash ? '#ffffff' : limbColor;
      ctx.beginPath();
      ctx.ellipse(2, side * 3 * lenScale, 8.5 * lenScale, 4.6, side * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = carapacePlate;
      ctx.beginPath();
      ctx.moveTo(4, side * 4.5 * lenScale);
      ctx.lineTo(13 * lenScale, side * 8 * lenScale);
      ctx.lineTo(17.5 * lenScale, side * 4 * lenScale);
      ctx.lineTo(9.5, side * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  };

  drawLegPair(rearShift + 5, 13.5, stride, 1.0);
  if (torsoLen > 1.15 || evolvedForm === 'stalker_arachnid') {
    drawLegPair(0, 14.5, -stride * 0.9, evolvedForm === 'stalker_arachnid' ? 1.12 : 0.85);
  }
  if (torsoLen > 1.38 || evolvedForm === 'stalker_arachnid') {
    drawLegPair(frontShift - 2, 14, stride * 0.85, evolvedForm === 'stalker_arachnid' ? 1.05 : 0.78);
  }

  // 4. Segmented Armored Thoracic Torso (scales with torsoLen)
  ctx.fillStyle = flash ? '#ffffff' : carapaceBase;
  ctx.beginPath();
  ctx.ellipse(2, 0, 20 * torsoLen, 14.5 * (1 - posture * 0.08), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Overlapping Dorsal Carapace Plates / Heavy Chitin Plates
  ctx.fillStyle = flash ? '#ffffff' : carapacePlate;
  ctx.beginPath();
  ctx.moveTo(-10 * torsoLen, -10);
  ctx.lineTo(12 * torsoLen, -12);
  ctx.lineTo(17 * torsoLen, 0);
  ctx.lineTo(12 * torsoLen, 12);
  ctx.lineTo(-10 * torsoLen, 10);
  ctx.lineTo(-4 * torsoLen, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (hasChitinPlates) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    for (const seg of [-0.45, 0, 0.45]) {
      const sx = seg * 16 * torsoLen;
      ctx.beginPath();
      ctx.moveTo(sx, -10.5);
      ctx.lineTo(sx + 4, 0);
      ctx.lineTo(sx, 10.5);
      ctx.stroke();
    }
    ctx.strokeStyle = '#060d0b';
    ctx.lineWidth = 2.4;
  }

  if (hasShoulderPlates) {
    ctx.fillStyle = flash ? '#ffffff' : accent;
    ctx.beginPath();
    ctx.ellipse(frontShift + 2, -13, 6.5, 4.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(frontShift + 2, 13, 6.5, 4.2, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (hasDorsalSpines) {
    ctx.fillStyle = flash ? '#ffffff' : accent;
    const spineOffsets =
      evolution.bodyGrowth >= 2 || evolvedForm === 'brood_matriarch'
        ? [-9 * torsoLen, -2, 6 * torsoLen, 11 * torsoLen]
        : [-5 * torsoLen, 4 * torsoLen];
    for (const sx of spineOffsets) {
      ctx.beginPath();
      ctx.moveTo(sx + 4.5, 0);
      ctx.lineTo(sx - 3.5, -3.6);
      ctx.lineTo(sx - 1, 0);
      ctx.lineTo(sx - 3.5, 3.6);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Core thermal gill vents
  ctx.fillStyle = p.isBreathing || evolvedForm === 'pyre_maw' ? '#fb923c' : glow;
  ctx.beginPath();
  ctx.ellipse(1, -9.5, 5 * torsoLen, 2.1, -0.2, 0, Math.PI * 2);
  ctx.ellipse(1, 9.5, 5 * torsoLen, 2.1, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // 5. Clawed Front Limbs
  const slashProg = p.slashTimer > 0 ? p.slashTimer / 0.18 : 0;
  const drawFrontArm = (side: -1 | 1) => {
    const isActiveClaw = slashProg > 0 && p.slashDir === side;
    const swingAngle = isActiveClaw
      ? -side * (1.2 - slashProg * 2.1)
      : side * (0.35 + strideCos * 0.18);
    ctx.save();
    ctx.translate(frontShift + 4, side * 13 * stanceWidth);
    ctx.rotate(swingAngle);

    ctx.fillStyle = flash ? '#ffffff' : limbColor;
    ctx.beginPath();
    ctx.ellipse(7, 0, 9.5, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = shadeHex(accent, 1.15);
    if (appearance.clawStyle === 'scythe') {
      ctx.beginPath();
      ctx.moveTo(12, -2.5 * side);
      ctx.quadraticCurveTo(25, -4 * side, 30, 5 * side);
      ctx.quadraticCurveTo(21, 2 * side, 12, 2.2 * side);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (appearance.clawStyle === 'crusher') {
      ctx.beginPath();
      ctx.moveTo(12, -4.5);
      ctx.lineTo(23, -5.5);
      ctx.lineTo(25, -1);
      ctx.lineTo(13, -1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, 4.5);
      ctx.lineTo(23, 5.5);
      ctx.lineTo(25, 1);
      ctx.lineTo(13, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      for (let c = -1; c <= 1; c++) {
        ctx.beginPath();
        ctx.moveTo(13, c * 2.8 - 1.2);
        ctx.lineTo(24, c * 4.2);
        ctx.lineTo(13, c * 2.8 + 1.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  };
  drawFrontArm(-1);
  drawFrontArm(1);

  ctx.restore(); // end bodyAngle

  // 6. Spiked / Crested Predator Head (aimed toward mouse)
  ctx.save();
  ctx.rotate(p.angle);
  ctx.translate(14 * torsoLen, 0);
  ctx.strokeStyle = '#060d0b';
  ctx.lineWidth = 2.3;

  const crestScale = evolvedForm === 'pyre_maw' ? 1.28 : 1.0;
  ctx.fillStyle = flash ? '#ffffff' : accent;
  ctx.save();
  ctx.scale(crestScale, crestScale);
  if (appearance.crestStyle === 'crown') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-5, side * 6);
      ctx.lineTo(-16, side * 17);
      ctx.lineTo(-10, side * 10);
      ctx.lineTo(-22, side * 12);
      ctx.lineTo(-9, side * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (appearance.crestStyle === 'razor') {
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-12, -9);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-12, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (appearance.crestStyle === 'spire') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-4, side * 6);
      ctx.lineTo(-20, side * 18);
      ctx.lineTo(-9, side * 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, side * 7);
      ctx.lineTo(-10, side * 15);
      ctx.lineTo(-4, side * 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-6, side * 7);
      ctx.lineTo(-19, side * 15);
      ctx.lineTo(-9, side * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();

  if (hasMandibles) {
    ctx.fillStyle = flash ? '#ffffff' : shadeHex(accent, 0.9);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(12, side * 4);
      ctx.quadraticCurveTo(22, side * 9, 25, side * 2.5);
      ctx.lineTo(15, side * 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  const jawOpen = p.isBreathing ? 4.5 : p.slashTimer > 0 ? 3 : 0.8;
  ctx.fillStyle = flash ? '#ffffff' : limbColor;
  ctx.beginPath();
  ctx.moveTo(-4, -9 - jawOpen * 0.3);
  ctx.lineTo(18, -3 - jawOpen * 0.4);
  ctx.lineTo(20, 0);
  ctx.lineTo(18, 3 + jawOpen * 0.4);
  ctx.lineTo(-4, 9 + jawOpen * 0.3);
  ctx.lineTo(-8, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = shadeHex(accent, 1.15);
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(12, -2);
  ctx.lineTo(16, 0);
  ctx.lineTo(12, 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = p.isBreathing || evolvedForm === 'pyre_maw' ? '#fb923c' : glow;
  ctx.beginPath();
  ctx.ellipse(6, -4.6, 3.1, 1.7, -0.25, 0, Math.PI * 2);
  ctx.ellipse(6, 4.6, 3.1, 1.7, 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

function drawEnemyTelegraph(ctx: CanvasRenderingContext2D, en: Enemy): void {
  ctx.save();
  if (en.kind === 'brute' || en.kind === 'boss') {
    const slamRadius = en.kind === 'boss' ? 88 : 56;
    ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
    ctx.lineWidth = en.kind === 'boss' ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.arc(en.telegraphX, en.telegraphY, slamRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (en.kind === 'stalker') {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(en.x, en.y);
    ctx.lineTo(en.telegraphX, en.telegraphY);
    ctx.stroke();
  } else if (en.kind === 'spitter' || en.kind === 'hunter') {
    ctx.strokeStyle =
      en.kind === 'hunter' ? 'rgba(251, 191, 36, 0.78)' : 'rgba(163, 230, 53, 0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(en.x, en.y);
    ctx.lineTo(en.telegraphX, en.telegraphY);
    ctx.stroke();
  } else if (en.kind === 'vine') {
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.8)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(en.x, en.y, 44, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEnemy(ctx: CanvasRenderingContext2D, en: Enemy, time: number): void {
  ctx.save();
  ctx.translate(en.x, en.y);

  // KO topple/dissolve
  if (en.aiState === 'ko') {
    const t = Math.max(0, en.koTimer / en.koDuration);
    ctx.globalAlpha = t;
    ctx.rotate(en.angle + (1 - t) * 1.4);
    ctx.scale(1 + (1 - t) * 0.25, 1 - (1 - t) * 0.35);
  } else {
    ctx.rotate(en.angle);
  }

  const flash = en.hitFlash > 0;
  ctx.strokeStyle = '#090f0c';
  ctx.lineWidth = 2.2;

  if (en.kind === 'stalker') {
    const stride = Math.sin(en.gaitPhase) * 5;
    ctx.fillStyle = flash ? '#ffffff' : '#b45309';
    ctx.beginPath();
    ctx.moveTo(-10, -3);
    ctx.lineTo(-27, Math.sin(time * 9 + en.id) * 4);
    ctx.lineTo(-10, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(4 + stride, -11, 3.5, 0, Math.PI * 2);
    ctx.arc(4 - stride, 11, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = flash ? '#ffffff' : en.aiState === 'windup' ? '#fbbf24' : '#d97706';
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(8, -6);
    ctx.lineTo(19, 0);
    ctx.lineTo(8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(11, -2.5, 1.8, 0, Math.PI * 2);
    ctx.arc(11, 2.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (en.kind === 'brute') {
    const wobble = Math.sin(en.gaitPhase) * 2.5;
    ctx.fillStyle = flash ? '#ffffff' : en.armor > 0.15 ? '#475569' : '#78350f';
    ctx.beginPath();
    ctx.ellipse(0, wobble * 0.4, 23, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = flash ? '#ffffff' : en.armor > 0.15 ? '#94a3b8' : '#b45309';
    ctx.beginPath();
    ctx.ellipse(4, -17, 10, 7, 0.3, 0, Math.PI * 2);
    ctx.ellipse(4, 17, 10, 7, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const windupRaise = en.aiState === 'windup' ? -0.7 : 0;
    ctx.save();
    ctx.translate(15, 12);
    ctx.rotate(windupRaise);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-4, -5, 18, 10);
    ctx.strokeRect(-4, -5, 18, 10);
    ctx.restore();

    ctx.fillStyle = '#ef4444';
    ctx.fillRect(10, -7, 5, 14);
  } else if (en.kind === 'spitter') {
    const pulse = 1 + Math.sin(time * 6 + en.id) * 0.08;
    ctx.fillStyle = flash ? '#ffffff' : '#6b21a8';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 16 * pulse, 13 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = en.aiState === 'windup' ? '#d9f99d' : '#a3e635';
    ctx.beginPath();
    ctx.arc(-5, -6, 5, 0, Math.PI * 2);
    ctx.arc(-5, 6, 5, 0, Math.PI * 2);
    ctx.arc(10, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (en.kind === 'hunter') {
    // Expedition Hunter in tactical rig with dart/net launcher
    const stride = Math.sin(en.gaitPhase) * 3;
    ctx.fillStyle = flash ? '#ffffff' : '#334155';
    ctx.beginPath();
    ctx.ellipse(0, stride * 0.3, 14, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tactical chest rig & flare canister
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-6, -11, 10, 22);
    ctx.strokeRect(-6, -11, 10, 22);

    // Launcher barrel
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(6, 3, 18, 5);
    ctx.strokeRect(6, 3, 18, 5);

    // Helmet & glowing amber visor
    ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
    ctx.beginPath();
    ctx.arc(4, 0, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(8, -5, 4, 10);
  } else if (en.kind === 'boss') {
    // Colossal Apex Dreadgorgon
    const stride = Math.sin(en.gaitPhase) * 4;
    ctx.fillStyle = flash ? '#ffffff' : '#271722';
    ctx.beginPath();
    ctx.ellipse(-4, 0, 42, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Armored dorsal horn plates
    ctx.fillStyle = flash ? '#ffffff' : '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(-8, -26 + stride * 0.4, 16, 10, 0.35, 0, Math.PI * 2);
    ctx.ellipse(-8, 26 - stride * 0.4, 16, 10, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing magma chest fissures
    ctx.fillStyle = en.aiState === 'barrage' ? '#fde047' : '#f97316';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();

    // Massive curved horns & armored jaw
    ctx.fillStyle = flash ? '#ffffff' : '#fca5a5';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(18, side * 12);
      ctx.lineTo(38, side * 26);
      ctx.lineTo(26, side * 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(24, -7, 3.6, 0, Math.PI * 2);
    ctx.arc(24, 7, 3.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Hazard vine cluster
    ctx.fillStyle = flash ? '#ffffff' : '#166534';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + time * 0.4;
      const r = i % 2 === 0 ? 22 : 12;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Burn indicator
  if (en.burnTimer > 0 && en.aiState !== 'ko') {
    ctx.fillStyle = 'rgba(251, 146, 60, 0.72)';
    ctx.beginPath();
    ctx.arc(Math.sin(time * 20) * 6, -8, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Frost stun indicator
  if (en.stunTimer > 0 && en.aiState !== 'ko') {
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, en.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  // Health bar & aggro/returning indicator above enemy (world-aligned, not rotated)
  if (en.aiState !== 'ko') {
    if (en.aggroState === 'combat') {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(en.x, en.y - en.radius - 21, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (en.aggroState === 'returning') {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LEASH', en.x, en.y - en.radius - 18);
    }

    if (en.hp < en.maxHp) {
      const bw = en.kind === 'boss' ? 76 : en.kind === 'brute' ? 46 : 34;
      const bx = en.x - bw * 0.5;
      const by = en.y - en.radius - 14;
      ctx.fillStyle = 'rgba(8, 14, 11, 0.85)';
      ctx.fillRect(bx, by, bw, 5.5);
      ctx.fillStyle = en.burnTimer > 0 ? '#fb923c' : '#ef4444';
      ctx.fillRect(bx + 1, by + 1, (bw - 2) * Math.max(0, en.hp / en.maxHp), 3.5);
    }
  }
}

function drawThermalCone(
  ctx: CanvasRenderingContext2D,
  p: PlayerState,
  time: number,
  evolution: EvolutionState,
  appearance: CharacterAppearance
): void {
  const stats = computeMatriarchStats(evolution, appearance);
  const ox = p.x + Math.cos(p.angle) * 26;
  const oy = p.y + Math.sin(p.angle) * 26;
  const flicker = 0.94 + Math.sin(time * 42) * 0.06;
  const range = stats.thermalRangeTotal * flicker;
  const halfAngle = THERMAL_HALF_ANGLE * stats.thermalConeMultiplier;
  const isPyre = stats.evolvedForm === 'pyre_maw';

  ctx.save();
  ctx.translate(ox, oy);
  ctx.rotate(p.angle);

  ctx.fillStyle = isPyre ? 'rgba(239, 68, 68, 0.36)' : 'rgba(132, 204, 22, 0.34)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, range, -halfAngle, halfAngle);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = isPyre ? 'rgba(249, 115, 22, 0.68)' : 'rgba(249, 115, 22, 0.56)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, range * 0.82, -halfAngle * 0.72, halfAngle * 0.72);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, range * 0.52, -halfAngle * 0.42, halfAngle * 0.42);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawSlashArc(ctx: CanvasRenderingContext2D, s: SlashEffect): void {
  const t = s.life / s.maxLife;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  ctx.scale(1, s.flip);
  ctx.globalAlpha = t;

  // Sweeping frost-claw crescent
  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 10 * t;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, s.radius * 0.78, -1.15, 1.15);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4 * t;
  ctx.beginPath();
  ctx.arc(0, 0, s.radius * 0.84, -0.95, 1.05);
  ctx.stroke();

  ctx.restore();
}

function drawProjectile(ctx: CanvasRenderingContext2D, pr: Projectile, time: number): void {
  ctx.save();
  ctx.translate(pr.x, pr.y);
  if (pr.kind === 'spore' || pr.kind === 'hatchling_acid') {
    ctx.fillStyle = pr.kind === 'hatchling_acid' ? '#38bdf8' : '#a3e635';
    ctx.strokeStyle = '#1a2e05';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, pr.radius + Math.sin(time * 24) * 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (pr.kind === 'mortar') {
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, pr.radius + Math.sin(time * 20) * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (pr.kind === 'net') {
    ctx.rotate(time * 7);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, pr.radius, 0, Math.PI * 2);
    ctx.moveTo(-pr.radius, 0);
    ctx.lineTo(pr.radius, 0);
    ctx.moveTo(0, -pr.radius);
    ctx.lineTo(0, pr.radius);
    ctx.stroke();
  } else if (pr.kind === 'dart') {
    ctx.rotate(Math.atan2(pr.vy, pr.vx));
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#1f070e';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-7, -2, 14, 4);
    ctx.strokeRect(-7, -2, 14, 4);
  } else {
    ctx.rotate(Math.atan2(pr.vy, pr.vx));
    ctx.fillStyle = '#f43f5e';
    ctx.strokeStyle = '#1f070e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -4);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-6, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticle(ctx: CanvasRenderingContext2D, pt: Particle): void {
  const t = Math.max(0, pt.life / pt.maxLife);
  ctx.save();
  ctx.globalAlpha = pt.alpha * t;
  ctx.translate(pt.x, pt.y - pt.z);
  if (pt.kind === 'circle') {
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(0, 0, pt.size * (0.4 + 0.6 * t), 0, Math.PI * 2);
    ctx.fill();
  } else if (pt.kind === 'spark') {
    ctx.rotate(Math.atan2(pt.vy, pt.vx));
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.size, -1.3, pt.size * 2, 2.6);
  } else if (pt.kind === 'splinter' || pt.kind === 'leaf') {
    ctx.rotate(pt.rot);
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.size, -pt.size * 0.35, pt.size * 2, pt.size * 0.7);
  } else if (pt.kind === 'ring') {
    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 2.5 * t;
    ctx.beginPath();
    ctx.arc(0, 0, pt.size * (1.8 - t), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAimReticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  player: PlayerState
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = player.isBreathing ? 'rgba(251, 146, 60, 0.9)' : 'rgba(165, 243, 252, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.moveTo(-15, 0);
  ctx.lineTo(-6, 0);
  ctx.moveTo(6, 0);
  ctx.lineTo(15, 0);
  ctx.moveTo(0, -15);
  ctx.lineTo(0, -6);
  ctx.moveTo(0, 6);
  ctx.lineTo(0, 15);
  ctx.stroke();
  ctx.restore();
}

let cachedVignette: HTMLCanvasElement | null = null;
let cachedVW = 0;
let cachedVH = 0;

let cachedFogMask: HTMLCanvasElement | null = null;
let cachedFogW = 0;
let cachedFogH = 0;

function drawWeatherOverlay(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  weatherKind: WeatherKind,
  weatherIntensity: number,
  weatherParticles: WeatherParticle[]
): void {
  if (weatherKind === 'clear' || weatherIntensity <= 0.01) return;

  const mods = getWeatherModifiers(weatherKind, weatherIntensity);

  // Acid Rain ambient wash
  if (mods.rainTintAlpha > 0) {
    ctx.fillStyle = `rgba(132, 204, 22, ${mods.rainTintAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // Dense Fog cached radial visibility veil (half-res offscreen for fast soft compositing)
  if (weatherKind === 'dense_fog' && mods.visibilityFogAlpha > 0) {
    const fw = Math.max(160, Math.floor(viewW * 0.5));
    const fh = Math.max(120, Math.floor(viewH * 0.5));
    if (!cachedFogMask || cachedFogW !== fw || cachedFogH !== fh) {
      cachedFogW = fw;
      cachedFogH = fh;
      cachedFogMask = document.createElement('canvas');
      cachedFogMask.width = fw;
      cachedFogMask.height = fh;
      const fctx = cachedFogMask.getContext('2d');
      if (fctx) {
        const innerR = Math.min(fw, fh) * 0.22;
        const outerR = Math.max(fw, fh) * 0.56;
        const grad = fctx.createRadialGradient(
          fw * 0.5,
          fh * 0.5,
          innerR,
          fw * 0.5,
          fh * 0.5,
          outerR
        );
        grad.addColorStop(0, 'rgba(20, 38, 31, 0.08)');
        grad.addColorStop(0.55, 'rgba(28, 52, 43, 0.68)');
        grad.addColorStop(1, 'rgba(18, 34, 28, 0.94)');
        fctx.fillStyle = grad;
        fctx.fillRect(0, 0, fw, fh);
      }
    }
    ctx.save();
    ctx.globalAlpha = mods.visibilityFogAlpha;
    ctx.drawImage(cachedFogMask, 0, 0, viewW, viewH);
    ctx.restore();
  }

  // Pooled screen-space weather particles
  ctx.save();
  for (let i = 0; i < weatherParticles.length; i++) {
    const wp = weatherParticles[i];
    if (!wp.active) continue;
    const fade = Math.min(1, wp.life / Math.max(0.01, wp.maxLife * 0.3));
    if (wp.kind === 'drop') {
      ctx.globalAlpha = wp.alpha * weatherIntensity * fade;
      ctx.strokeStyle = '#bef264';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(wp.x, wp.y);
      ctx.lineTo(wp.x + wp.vx * 0.032, wp.y + wp.vy * 0.032);
      ctx.stroke();
    } else if (wp.kind === 'splash') {
      const expand = 1 - wp.life / wp.maxLife;
      ctx.globalAlpha = wp.alpha * weatherIntensity * (1 - expand);
      ctx.strokeStyle = '#a3e635';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(wp.x, wp.y, wp.size * (0.4 + expand), wp.size * 0.45 * (0.4 + expand), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Drifting Dense Fog puff
      const lifeRatio = wp.life / wp.maxLife;
      const bell = Math.sin(lifeRatio * Math.PI);
      ctx.globalAlpha = wp.alpha * weatherIntensity * bell;
      ctx.fillStyle = '#a7d7c5';
      ctx.beginPath();
      ctx.ellipse(wp.x, wp.y, wp.size, wp.size * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawAtmosphereOverlay(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  player: PlayerState,
  time: number
): void {
  if (!cachedVignette || cachedVW !== viewW || cachedVH !== viewH) {
    cachedVW = viewW;
    cachedVH = viewH;
    cachedVignette = document.createElement('canvas');
    cachedVignette.width = viewW;
    cachedVignette.height = viewH;
    const vctx = cachedVignette.getContext('2d');
    if (vctx) {
      const grad = vctx.createRadialGradient(
        viewW * 0.5,
        viewH * 0.5,
        Math.min(viewW, viewH) * 0.36,
        viewW * 0.5,
        viewH * 0.5,
        Math.max(viewW, viewH) * 0.72
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(5, 12, 9, 0.42)');
      vctx.fillStyle = grad;
      vctx.fillRect(0, 0, viewW, viewH);
    }
  }

  ctx.drawImage(cachedVignette, 0, 0);

  if (player.hp < player.maxHp * 0.3) {
    const pulse = 0.28 + Math.sin(time * 7) * 0.14;
    ctx.save();
    ctx.strokeStyle = `rgba(220, 38, 38, ${pulse})`;
    ctx.lineWidth = 28;
    ctx.strokeRect(0, 0, viewW, viewH);
    ctx.restore();
  }
}

export function renderMinimap(
  ctx: CanvasRenderingContext2D,
  size: number,
  player: PlayerState,
  chunks: Array<{ props: WorldProp[]; pickups: PickupItem[] }>,
  enemies: Enemy[],
  eggs: BroodEgg[],
  hatchlings: Hatchling[],
  nest?: PlayerNest | null,
  layer: WorldLayer = 'surface',
  caveEntrances: readonly CaveEntrance[] = [],
  echoPulseActive = false,
  skyChunks: readonly SkyChunkData[] = [],
  altitudeMeters = 0,
  skyZone: 'surface' | 'high_canopy' | 'sky_ledges' = 'surface'
): void {
  const half = size * 0.5;
  const scale = size / (CHUNK_SIZE * 2.1);

  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.arc(half, half, half - 2, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle =
    layer === 'cavern' ? '#060b14' : skyZone === 'sky_ledges' ? '#0b1826' : '#091510';
  ctx.fillRect(0, 0, size, size);

  // Subtle radar rings
  ctx.strokeStyle =
    layer === 'cavern'
      ? echoPulseActive
        ? 'rgba(34, 211, 238, 0.34)'
        : 'rgba(34, 211, 238, 0.14)'
      : skyZone !== 'surface'
        ? 'rgba(125, 211, 252, 0.24)'
        : 'rgba(134, 239, 172, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  const toMapX = (wx: number) => half + (wx - player.x) * scale;
  const toMapY = (wy: number) => half + (wy - player.y) * scale;

  // High-altitude plateaus, bridges & thermal updrafts on surface layer
  if (layer === 'surface' && skyChunks.length > 0) {
    for (let s = 0; s < skyChunks.length; s++) {
      const sc = skyChunks[s];
      for (let i = 0; i < sc.platforms.length; i++) {
        const plat = sc.platforms[i];
        const mx = toMapX(plat.x);
        const my = toMapY(plat.y);
        const mr = Math.max(4, plat.radius * scale);
        if (mx + mr < 0 || mx - mr > size || my + mr < 0 || my - mr > size) continue;
        ctx.fillStyle =
          plat.kind === 'sky_ledge'
            ? 'rgba(125, 211, 252, 0.22)'
            : 'rgba(52, 211, 153, 0.2)';
        ctx.strokeStyle =
          plat.kind === 'sky_ledge'
            ? 'rgba(125, 211, 252, 0.72)'
            : 'rgba(56, 189, 248, 0.58)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      for (let i = 0; i < sc.bridges.length; i++) {
        const br = sc.bridges[i];
        ctx.strokeStyle =
          br.kind === 'rock_span'
            ? 'rgba(186, 230, 253, 0.65)'
            : 'rgba(110, 231, 183, 0.58)';
        ctx.lineWidth = Math.max(1.5, br.halfWidth * scale * 1.4);
        ctx.beginPath();
        ctx.moveTo(toMapX(br.ax), toMapY(br.ay));
        ctx.lineTo(toMapX(br.bx), toMapY(br.by));
        ctx.stroke();
      }
      for (let i = 0; i < sc.updrafts.length; i++) {
        const u = sc.updrafts[i];
        const mx = toMapX(u.x);
        const my = toMapY(u.y);
        if (mx < -6 || mx > size + 6 || my < -6 || my > size + 6) continue;
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(mx, my, Math.max(3, u.radius * scale * 0.9), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(mx, my, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Player-placed Nest marker (layer-filtered)
  if (nest && (nest.layer ?? 'surface') === layer) {
    const sx = toMapX(nest.x);
    const sy = toMapY(nest.y);
    ctx.fillStyle = nest.sheltered
      ? 'rgba(45, 212, 191, 0.28)'
      : nest.highVantage
        ? 'rgba(125, 211, 252, 0.3)'
        : nest.suitability === 'defense'
          ? 'rgba(56, 189, 248, 0.26)'
          : nest.suitability === 'stealth'
            ? 'rgba(74, 222, 128, 0.26)'
            : 'rgba(251, 191, 36, 0.26)';
    ctx.strokeStyle = nest.sheltered
      ? '#2dd4bf'
      : nest.highVantage
        ? '#7dd3fc'
        : nest.suitability === 'defense'
          ? '#38bdf8'
          : nest.suitability === 'stealth'
            ? '#4ade80'
            : '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(5, nest.radius * scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Obstacles, thermal vents, crystal clusters & pickups
  for (let c = 0; c < chunks.length; c++) {
    const ch = chunks[c];
    for (let i = 0; i < ch.props.length; i++) {
      const p = ch.props[i];
      const showSpecialCavern =
        p.kind === 'geothermal_vent' || p.kind === 'crystal_cluster' || p.kind === 'fungal_cluster';
      if (!p.solid && !showSpecialCavern) continue;
      const mx = toMapX(p.x);
      const my = toMapY(p.y);
      if (mx < -4 || mx > size + 4 || my < -4 || my > size + 4) continue;
      if (p.kind === 'geothermal_vent') {
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(mx, my, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'crystal_cluster') {
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
      } else if (p.kind === 'fungal_cluster') {
        ctx.fillStyle = '#2dd4bf';
        ctx.fillRect(mx - 1.1, my - 1.1, 2.2, 2.2);
      } else {
        ctx.fillStyle = p.destructible
          ? '#b45309'
          : p.kind === 'altar'
            ? '#22d3ee'
            : layer === 'cavern'
              ? '#1e293b'
              : '#1e4631';
        ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
      }
      if ((p.echoHighlightTimer ?? 0) > 0) {
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.78)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    for (let i = 0; i < ch.pickups.length; i++) {
      const pk = ch.pickups[i];
      const mx = toMapX(pk.x);
      const my = toMapY(pk.y);
      if (mx < 0 || mx > size || my < 0 || my > size) continue;
      ctx.fillStyle =
        pk.kind === 'crystal_shard'
          ? '#22d3ee'
          : pk.kind === 'root_bulb'
            ? '#a3e635'
            : pk.kind === 'grub'
              ? '#5eead4'
              : pk.kind === 'sky_berry'
                ? '#7dd3fc'
                : pk.kind === 'nesting_pod'
                  ? '#fde047'
                  : '#34d399';
      ctx.fillRect(mx - 1.2, my - 1.2, 2.4, 2.4);
      if (echoPulseActive || (pk.echoHighlightTimer ?? 0) > 0) {
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx, my, 3.8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // Sky-layer pickups & overhangs on surface radar
  if (layer === 'surface' && skyChunks.length > 0) {
    for (let s = 0; s < skyChunks.length; s++) {
      const sc = skyChunks[s];
      for (let i = 0; i < sc.pickups.length; i++) {
        const pk = sc.pickups[i];
        const mx = toMapX(pk.x);
        const my = toMapY(pk.y);
        if (mx < 0 || mx > size || my < 0 || my > size) continue;
        ctx.fillStyle = pk.kind === 'nesting_pod' ? '#fde047' : '#7dd3fc';
        ctx.fillRect(mx - 1.3, my - 1.3, 2.6, 2.6);
      }
    }
  }

  // Cave sinkholes (surface) & exit shafts (cavern), clamped to rim when distant
  for (let i = 0; i < caveEntrances.length; i++) {
    const ent = caveEntrances[i];
    const ex = layer === 'surface' ? ent.surfaceX : ent.cavernX;
    const ey = layer === 'surface' ? ent.surfaceY : ent.cavernY;
    let mx = toMapX(ex);
    let my = toMapY(ey);
    const dx = mx - half;
    const dy = my - half;
    const dist = Math.hypot(dx, dy);
    const maxRim = half - 8;
    const clamped = dist > maxRim;
    if (clamped && dist > 1e-4) {
      mx = half + (dx / dist) * maxRim;
      my = half + (dy / dist) * maxRim;
    }

    ctx.save();
    ctx.translate(mx, my);
    if (echoPulseActive) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.88)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = layer === 'surface' ? '#0f172a' : '#22d3ee';
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.4;
    const r = clamped ? 3.4 : 4.2;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Eggs & hatchlings / drones (layer-filtered)
  ctx.fillStyle = '#38bdf8';
  for (const e of eggs) {
    if ((e.layer ?? 'surface') !== layer) continue;
    ctx.beginPath();
    ctx.arc(toMapX(e.x), toMapY(e.y), 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const h of hatchlings) {
    if ((h.layer ?? 'surface') !== layer) continue;
    ctx.fillStyle = h.variant === 'drone' ? '#e2e8f0' : '#67e8f9';
    ctx.beginPath();
    ctx.arc(toMapX(h.x), toMapY(h.y), 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Enemies (layer-filtered)
  for (const en of enemies) {
    if (en.aiState === 'ko') continue;
    if ((en.layer ?? 'surface') !== layer) continue;
    const mx = toMapX(en.x);
    const my = toMapY(en.y);
    const isSkyFoe = en.kind === 'sky_skimmer' || en.kind === 'crag_raptor';
    ctx.fillStyle =
      en.kind === 'boss'
        ? '#f97316'
        : en.kind === 'hunter'
          ? '#fbbf24'
          : en.kind === 'cave_stalker'
            ? '#c084fc'
            : en.kind === 'crystal_beetle'
              ? '#38bdf8'
              : en.kind === 'sky_skimmer'
                ? '#7dd3fc'
                : en.kind === 'crag_raptor'
                  ? '#fbbf24'
                  : '#f87171';
    ctx.beginPath();
    ctx.arc(mx, my, en.kind === 'boss' ? 4.8 : en.kind === 'brute' ? 3.5 : 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (isSkyFoe) {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.8)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (echoPulseActive || (en.echoHighlightTimer ?? 0) > 0) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.9)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(mx, my, 4.8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Player heading arrow at center
  ctx.save();
  ctx.translate(half, half);
  ctx.rotate(player.angle);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Altitude badge inside bottom of minimap when elevated above surface
  if (layer === 'surface' && altitudeMeters >= 2) {
    ctx.fillStyle = 'rgba(8, 22, 34, 0.85)';
    ctx.fillRect(half - 20, size - 16, 40, 12);
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText(`+${altitudeMeters}m`, half, size - 10);
  }

  ctx.restore();

  // Outer ring border
  ctx.strokeStyle =
    layer === 'cavern'
      ? 'rgba(34, 211, 238, 0.45)'
      : skyZone !== 'surface'
        ? 'rgba(125, 211, 252, 0.55)'
        : 'rgba(134, 239, 172, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(half, half, half - 1.5, 0, Math.PI * 2);
  ctx.stroke();
}

export function renderCharacterPreview(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  evolution: EvolutionState,
  appearance: CharacterAppearance
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#09140f';
  ctx.fillRect(0, 0, width, height);

  // Subtle habitat grid rings
  const cx = width * 0.5;
  const cy = height * 0.54;
  ctx.strokeStyle = 'rgba(134, 239, 172, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.arc(cx, cy, 92, 0, Math.PI * 2);
  ctx.stroke();

  const bodyAngle = -0.35 + Math.sin(time * 0.55) * 0.14;
  const previewPlayer: PlayerState = {
    x: cx + 10,
    y: cy,
    vx: 0,
    vy: 0,
    angle: bodyAngle + Math.sin(time * 1.1) * 0.22,
    bodyAngle,
    radius: 21,
    hp: 100,
    maxHp: 100,
    ghostHp: 100,
    hunger: 100,
    maxHunger: 100,
    thermal: 100,
    maxThermal: 100,
    gaitPhase: time * 2.4,
    tailPhase: time * 2.8,
    hitFlash: 0,
    invulnTimer: 0,
    slashCooldown: 0,
    slashTimer: 0,
    slashDir: 1,
    slashAngle: 0,
    isBreathing: false,
    breathTickTimer: 0,
    eggCooldown: 0,
    roarCooldown: 0,
    squashX: 1,
    squashY: 1,
    hurtShake: 0,
    isLeaping: false,
    leapTimer: 0,
    leapCooldown: 0,
    inNest: false,
    inAltar: false,
    inAcid: false,
    netSlowTimer: 0,
    elev: 0,
    velZ: 0,
    pitch: 0,
    onGround: true,
    isSprinting: false,
    isClimbing: false,
    eggLayTimer: 0,
    eggLayDuration: 1.2,
    eggLayMode: null,
    eggLaySpawned: false,
    acidSpitCooldown: 0,
    acidSpitTimer: 0,
  };

  const matStats = computeMatriarchStats(evolution, appearance);
  ctx.fillStyle = 'rgba(4, 9, 7, 0.55)';
  ctx.beginPath();
  ctx.ellipse(
    previewPlayer.x + 12 * matStats.scaleMultiplier,
    previewPlayer.y + 16 * matStats.scaleMultiplier,
    27 * matStats.scaleMultiplier,
    18 * matStats.scaleMultiplier,
    0.3,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1.32, 1.32);
  ctx.translate(-cx, -cy);
  drawPlayerMatriarch(ctx, previewPlayer, time, evolution, appearance);

  // Orbiting Eyeless Acoustic Drone preview
  const hatchOrbit = time * 1.1;
  const previewDrone: Hatchling = {
    id: 1,
    x: cx - 56 + Math.cos(hatchOrbit) * 8,
    y: cy + 44 + Math.sin(hatchOrbit) * 6,
    vx: 0,
    vy: 0,
    angle: bodyAngle,
    radius: 11,
    hp: 36,
    maxHp: 36,
    gaitPhase: time * 6,
    attackCooldown: 0,
    biteAnim: 0,
    hitFlash: 0,
    life: 45,
    maxLife: 45,
    variant: 'drone',
    spitCooldown: 0,
    matured: true,
    matureAge: 5,
    soundTargetX: null,
    soundTargetY: null,
    soundTargetTimer: 0,
  };
  drawHatchling(ctx, previewDrone, time, evolution, appearance);
  ctx.restore();
}
