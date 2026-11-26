import {
  BroodEgg,
  Enemy,
  FloatingText,
  Hatchling,
  Particle,
  PickupItem,
  PlayerState,
  Projectile,
  ScorchDecal,
  SlashEffect,
  WeatherKind,
  WeatherParticle,
  WorldChunk,
  WorldProp,
} from './types';
import {
  CHUNK_SIZE,
  getWeatherModifiers,
  THERMAL_HALF_ANGLE,
  THERMAL_RANGE,
} from './rules';
import {
  CharacterAppearance,
  computeMatriarchStats,
  EvolutionState,
} from './evolution';

export interface RenderSceneData {
  time: number;
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  viewW: number;
  viewH: number;
  chunks: WorldChunk[];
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
  const { viewW, viewH, cameraX, cameraY, shakeX, shakeY, time } = scene;
  const camLeft = cameraX - viewW * 0.5 + shakeX;
  const camTop = cameraY - viewH * 0.5 + shakeY;

  // 1. Base Jungle Floor
  ctx.fillStyle = '#13281e';
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.save();
  ctx.translate(-camLeft, -camTop);

  // Subtle biome floor grid / moss texture lines
  drawFloorGrid(ctx, camLeft, camTop, viewW, viewH);

  // 2. Ground Patches & Scorch/Acid Decals
  for (let c = 0; c < scene.chunks.length; c++) {
    const chunk = scene.chunks[c];
    for (let i = 0; i < chunk.patches.length; i++) {
      const p = chunk.patches[i];
      if (!isVisible(p.x, p.y, p.rx + 20, camLeft, camTop, viewW, viewH)) continue;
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

  for (let i = 0; i < scene.scorchDecals.length; i++) {
    const d = scene.scorchDecals[i];
    if (!isVisible(d.x, d.y, d.radius + 10, camLeft, camTop, viewW, viewH)) continue;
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

  // 3. Collect visible props & sort for 2.5D painter's order (by y)
  const visibleProps: WorldProp[] = [];
  const visiblePickups: PickupItem[] = [];
  for (let c = 0; c < scene.chunks.length; c++) {
    const ch = scene.chunks[c];
    for (let i = 0; i < ch.props.length; i++) {
      const p = ch.props[i];
      if (isVisible(p.x, p.y, p.radius + 110, camLeft, camTop, viewW, viewH)) {
        visibleProps.push(p);
      }
    }
    for (let i = 0; i < ch.pickups.length; i++) {
      const pk = ch.pickups[i];
      if (isVisible(pk.x, pk.y, 40, camLeft, camTop, viewW, viewH)) {
        visiblePickups.push(pk);
      }
    }
  }

  // 4. Cast Ground Shadows (Top-Left Directional Light)
  ctx.save();
  ctx.fillStyle = 'rgba(5, 11, 9, 0.38)';
  for (let i = 0; i < visibleProps.length; i++) {
    const p = visibleProps[i];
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
    if (!isVisible(en.x, en.y, 60, camLeft, camTop, viewW, viewH)) continue;
    ctx.beginPath();
    ctx.ellipse(en.x + 12, en.y + 15, en.radius * 1.15, en.radius * 0.82, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  const matStats = computeMatriarchStats(scene.evolution, scene.appearance);
  ctx.beginPath();
  ctx.ellipse(
    scene.player.x + 15 * matStats.scaleMultiplier,
    scene.player.y + 19 * matStats.scaleMultiplier,
    scene.player.radius * 1.28 * matStats.scaleMultiplier,
    scene.player.radius * 0.88 * matStats.scaleMultiplier,
    0.3,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();

  // 5. Ferns & Ground Foliage (below actors)
  for (let i = 0; i < visibleProps.length; i++) {
    const p = visibleProps[i];
    if (p.kind === 'fern') {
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

  // 8. Enemy Attack Telegraphs (on ground, crisp & unmistakable)
  for (let i = 0; i < scene.enemies.length; i++) {
    const en = scene.enemies[i];
    if (en.aiState === 'windup') {
      drawEnemyTelegraph(ctx, en);
    }
  }

  // 9. Depth-sorted Mid-layer (Boulders, Crates, Barricades, Tree Trunks, Hatchlings, Enemies, Player)
  type DrawItem = { y: number; draw: () => void };
  const midItems: DrawItem[] = [];

  for (let i = 0; i < visibleProps.length; i++) {
    const p = visibleProps[i];
    if (p.kind === 'fern') continue;
    midItems.push({
      y: p.y,
      draw: () => {
        if (p.kind === 'tree') drawTreeTrunk(ctx, p);
        else if (p.kind === 'boulder') drawBoulder(ctx, p);
        else if (p.kind === 'crate') drawCrate(ctx, p);
        else if (p.kind === 'barricade') drawBarricade(ctx, p);
      },
    });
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
    if (!isVisible(en.x, en.y, 80, camLeft, camTop, viewW, viewH)) continue;
    midItems.push({
      y: en.y,
      draw: () => drawEnemy(ctx, en, time),
    });
  }

  midItems.push({
    y: scene.player.y,
    draw: () => drawPlayerMatriarch(ctx, scene.player, time, scene.evolution, scene.appearance),
  });

  midItems.sort((a, b) => a.y - b.y);
  for (let i = 0; i < midItems.length; i++) {
    midItems[i].draw();
  }

  // 10. Thermal Breath Cone & Claw Slash Arcs
  if (scene.player.isBreathing) {
    drawThermalCone(ctx, scene.player, time);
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

  // 13. Tree Canopies (overhead 2.5D layer with subtle transparency when player is near)
  for (let i = 0; i < visibleProps.length; i++) {
    const p = visibleProps[i];
    if (p.kind === 'tree') {
      drawTreeCanopy(ctx, p, scene.player, time);
    }
  }

  // 14. Floating Damage & Heal Numbers
  for (let i = 0; i < scene.floatingTexts.length; i++) {
    const ft = scene.floatingTexts[i];
    if (!ft.active) continue;
    const alpha = Math.min(1, ft.life / (ft.maxLife * 0.45));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `700 ${Math.round(14 * ft.scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#07110d';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  // 15. Aim Reticle in World Space
  if (scene.showReticle) {
    drawAimReticle(ctx, scene.aimWorldX, scene.aimWorldY, scene.player);
  }

  ctx.restore();

  // 16. Weather System (Acid Rain streaks/splashes or Dense Fog mist + visibility veil)
  drawWeatherOverlay(
    ctx,
    viewW,
    viewH,
    scene.weatherKind,
    scene.weatherIntensity,
    scene.weatherParticles
  );

  // 17. Subtle Atmospheric Dappled Canopy Vignette + Low HP Edge Pulse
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

function drawTreeTrunk(ctx: CanvasRenderingContext2D, p: WorldProp): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  // Flared roots
  ctx.fillStyle = '#3b281c';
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
  ctx.fillStyle = '#523725';
  ctx.beginPath();
  ctx.arc(-3, -12, p.radius * 0.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawTreeCanopy(
  ctx: CanvasRenderingContext2D,
  p: WorldProp,
  player: PlayerState,
  time: number
): void {
  const swayX = Math.sin(time * 1.3 + p.swayPhase) * 3.5;
  const swayY = Math.cos(time * 1.1 + p.swayPhase) * 2.5;
  const cx = p.x - 6 + swayX;
  const cy = p.y - 34 + swayY;
  const canopyR = p.radius * 2.15;

  // Fade canopy slightly when player walks underneath
  const distToPlayer = Math.hypot(player.x - cx, player.y - cy);
  const alpha = distToPlayer < canopyR + 18 ? 0.56 : 0.94;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);

  // Dark leaf base layer
  ctx.fillStyle = p.variant === 1 ? '#114229' : '#144d30';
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

  // Top-left sunlit foliage cluster
  ctx.fillStyle = p.variant === 2 ? '#23824f' : '#1f7447';
  ctx.beginPath();
  ctx.arc(-canopyR * 0.22, -canopyR * 0.22, canopyR * 0.62, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#38a169';
  ctx.beginPath();
  ctx.arc(-canopyR * 0.34, -canopyR * 0.32, canopyR * 0.34, 0, Math.PI * 2);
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
          : 'rgba(251, 113, 133, 0.34)';
  ctx.fillStyle = glowColor;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#07140d';
  ctx.lineWidth = 2;

  if (pk.kind === 'berry') {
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
  const wobble = progress > 0.7 ? Math.sin(time * 28) * 0.14 : Math.sin(time * 4 + egg.pulsePhase) * 0.04;
  const pulse = 1 + Math.sin(time * 5 + egg.pulsePhase) * 0.05;

  ctx.save();
  ctx.translate(egg.x, egg.y);

  // Incubation progress ring
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 2, egg.radius + 7, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 2, egg.radius + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
  ctx.stroke();

  // Egg shell
  ctx.rotate(wobble);
  ctx.scale(pulse, 2 - pulse);
  ctx.fillStyle = '#1e3a4c';
  ctx.strokeStyle = '#071117';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, egg.radius * 0.85, egg.radius * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glowing frost-bio veins
  ctx.strokeStyle = progress > 0.75 ? '#a3e635' : '#67e8f9';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(1, -2);
  ctx.lineTo(-3, 5);
  ctx.moveTo(1, -2);
  ctx.lineTo(6, 3);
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
  const dpsScale = 1 + evolution.broodDps * 0.08;
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(h.angle);
  ctx.scale(dpsScale, dpsScale);

  const legSwing = Math.sin(h.gaitPhase) * 4;
  ctx.strokeStyle = '#06120e';
  ctx.lineWidth = 1.8;

  // Tail
  const tailWag = Math.sin(time * (12 + evolution.broodSpeed * 2) + h.id) * 4;
  ctx.fillStyle = shadeHex(appearance.carapaceColor, 0.85);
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

  // Digitigrade hind legs
  ctx.fillStyle = shadeHex(appearance.carapaceColor, 1.05);
  ctx.beginPath();
  ctx.ellipse(-4 + legSwing, -8, 4.5, 2.5, 0.3, 0, Math.PI * 2);
  ctx.ellipse(-4 - legSwing, 8, 4.5, 2.5, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Armored body & crest
  ctx.fillStyle = h.hitFlash > 0 ? '#ffffff' : shadeHex(appearance.carapaceColor, 1.35);
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Evolved venom fangs when Brood DPS >= 2
  if (evolution.broodDps >= 2) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(10, -3.5);
    ctx.lineTo(17, -5.5);
    ctx.lineTo(13, -1.5);
    ctx.closePath();
    ctx.moveTo(10, 3.5);
    ctx.lineTo(17, 5.5);
    ctx.lineTo(13, 1.5);
    ctx.closePath();
    ctx.fill();
  }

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

  // Fierce eye
  ctx.fillStyle = appearance.glowColor;
  ctx.beginPath();
  ctx.arc(8, -2.2, 1.7, 0, Math.PI * 2);
  ctx.arc(8, 2.2, 1.7, 0, Math.PI * 2);
  ctx.fill();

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
  const totalScale = 1.18 * matStats.scaleMultiplier;
  const flash = p.hitFlash > 0;
  const carapaceBase = appearance.carapaceColor;
  const carapacePlate = shadeHex(carapaceBase, 1.52);
  const limbColor = shadeHex(carapaceBase, 1.28);
  const limbDark = shadeHex(carapaceBase, 0.92);
  const accent = appearance.accentColor;
  const glow = appearance.glowColor;

  const hasDorsalSpines = appearance.features.dorsalSpines || evolution.bodyGrowth >= 1;
  const hasShoulderPlates = appearance.features.shoulderPlates || evolution.bodyGrowth >= 1;
  const hasWingFins = appearance.features.wingFins;
  const hasTailBarb = appearance.features.tailBarb || evolution.bodyGrowth >= 2;
  const hasMandibles = appearance.features.mandibles || evolution.bodyGrowth >= 3;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.squashX * totalScale, p.squashY * totalScale);

  // Body & tail orientation follows bodyAngle; head tracks aim angle
  ctx.save();
  ctx.rotate(p.bodyAngle);

  const stride = Math.sin(p.gaitPhase);
  const strideCos = Math.cos(p.gaitPhase);
  const tailSway = Math.sin(p.tailPhase) * 6;
  const tailLen = 38 * appearance.tailScale;

  ctx.strokeStyle = '#060d0b';
  ctx.lineWidth = 2.4;

  // Optional Thermal Glider Wing Fins (spread along torso flanks)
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

    // Fin membrane rib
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

  // 1. Multi-segment articulated spiked tail
  ctx.fillStyle = flash ? '#ffffff' : limbDark;
  ctx.beginPath();
  ctx.moveTo(-16, -8);
  ctx.quadraticCurveTo(-16 - tailLen * 0.48, tailSway * 0.7 - 5, -16 - tailLen, tailSway);
  ctx.quadraticCurveTo(-16 - tailLen * 0.48, tailSway * 0.7 + 5, -16, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tail Stinger / Mace Barb
  if (hasTailBarb) {
    const tipX = -16 - tailLen;
    const tipY = tailSway;
    ctx.fillStyle = flash ? '#ffffff' : accent;
    ctx.beginPath();
    ctx.moveTo(tipX + 6, tipY - 5);
    ctx.lineTo(tipX - 11, tipY);
    ctx.lineTo(tipX + 6, tipY + 5);
    ctx.lineTo(tipX + 2, tipY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Dorsal tail spines
  ctx.fillStyle = accent;
  const tailSpineCount = 3 + Math.min(2, evolution.bodyGrowth);
  for (let i = 1; i <= tailSpineCount; i++) {
    const frac = i / (tailSpineCount + 0.5);
    const tx = -16 - tailLen * frac;
    const ty = tailSway * frac;
    ctx.beginPath();
    ctx.moveTo(tx + 3, ty - 2.3);
    ctx.lineTo(tx - 4.5, ty);
    ctx.lineTo(tx + 3, ty + 2.3);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Rear Brood Sac (pulses with energy)
  const broodPulse = 1 + Math.sin(time * 4) * 0.05 + evolution.broodCap * 0.04;
  ctx.fillStyle = flash ? '#ffffff' : shadeHex(carapaceBase, 1.15);
  ctx.beginPath();
  ctx.ellipse(-15, 0, 11 * broodPulse, 10 * broodPulse, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(-16, 0, 4.2 + evolution.broodCap * 0.5, 0, Math.PI * 2);
  ctx.fill();

  // 3. Strong Digitigrade Hind Legs
  const drawHindLeg = (side: -1 | 1, phase: number) => {
    ctx.save();
    ctx.translate(-9, side * 14);
    ctx.rotate(side * 0.28 + phase * 0.38);
    // Muscular thigh
    ctx.fillStyle = flash ? '#ffffff' : limbColor;
    ctx.beginPath();
    ctx.ellipse(2, side * 3, 9, 5.2, side * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Digitigrade shin & 3-toed claw foot
    ctx.fillStyle = carapacePlate;
    ctx.beginPath();
    ctx.moveTo(4, side * 5);
    ctx.lineTo(13, side * 8);
    ctx.lineTo(18, side * 4);
    ctx.lineTo(10, side * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  drawHindLeg(-1, stride);
  drawHindLeg(1, -stride);

  // 4. Armored Thoracic Torso
  ctx.fillStyle = flash ? '#ffffff' : carapaceBase;
  ctx.beginPath();
  ctx.ellipse(2, 0, 20, 14.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Overlapping Dorsal Carapace Plates
  ctx.fillStyle = flash ? '#ffffff' : carapacePlate;
  ctx.beginPath();
  ctx.moveTo(-10, -10);
  ctx.lineTo(12, -12);
  ctx.lineTo(17, 0);
  ctx.lineTo(12, 12);
  ctx.lineTo(-10, 10);
  ctx.lineTo(-4, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Optional Heavy Shoulder Pauldrons
  if (hasShoulderPlates) {
    ctx.fillStyle = flash ? '#ffffff' : accent;
    ctx.beginPath();
    ctx.ellipse(10, -13, 6.5, 4.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(10, 13, 6.5, 4.2, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Optional Dorsal Ridge Spines
  if (hasDorsalSpines) {
    ctx.fillStyle = flash ? '#ffffff' : accent;
    const spineOffsets = evolution.bodyGrowth >= 2 ? [-6, 1, 8] : [-4, 4];
    for (const sx of spineOffsets) {
      ctx.beginPath();
      ctx.moveTo(sx + 4, 0);
      ctx.lineTo(sx - 3, -3.2);
      ctx.lineTo(sx - 1, 0);
      ctx.lineTo(sx - 3, 3.2);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Core thermal gill vents
  ctx.fillStyle = p.isBreathing ? '#fb923c' : glow;
  ctx.beginPath();
  ctx.ellipse(1, -9.5, 5, 2.1, -0.2, 0, Math.PI * 2);
  ctx.ellipse(1, 9.5, 5, 2.1, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // 5. Clawed Front Limbs
  const slashProg = p.slashTimer > 0 ? p.slashTimer / 0.18 : 0;
  const drawFrontArm = (side: -1 | 1) => {
    const isActiveClaw = slashProg > 0 && p.slashDir === side;
    const swingAngle = isActiveClaw ? -side * (1.2 - slashProg * 2.1) : side * (0.35 + strideCos * 0.18);
    ctx.save();
    ctx.translate(12, side * 13);
    ctx.rotate(swingAngle);

    // Forearm
    ctx.fillStyle = flash ? '#ffffff' : limbColor;
    ctx.beginPath();
    ctx.ellipse(7, 0, 9.5, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = shadeHex(accent, 1.15);
    if (appearance.clawStyle === 'scythe') {
      // Single long curved mantis scythe blade
      ctx.beginPath();
      ctx.moveTo(12, -2.5 * side);
      ctx.quadraticCurveTo(25, -4 * side, 30, 5 * side);
      ctx.quadraticCurveTo(21, 2 * side, 12, 2.2 * side);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (appearance.clawStyle === 'crusher') {
      // Heavy twin armored crusher pincers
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
      // Triple wicked claws (default)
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
  ctx.translate(14, 0);
  ctx.strokeStyle = '#060d0b';
  ctx.lineWidth = 2.3;

  // Crest horns by style
  ctx.fillStyle = flash ? '#ffffff' : accent;
  if (appearance.crestStyle === 'crown') {
    // Branched crown antlers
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
    // Sleek central serrated razor fin
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-12, -9);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-12, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (appearance.crestStyle === 'spire') {
    // Quad apex spires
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
    // Swept-back glacial crest horns (default)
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

  // Twin Predator Mandibles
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

  // Jaw / snout (opens slightly during breath or slash)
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

  // Central dorsal head ridge
  ctx.fillStyle = shadeHex(accent, 1.15);
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(12, -2);
  ctx.lineTo(16, 0);
  ctx.lineTo(12, 2);
  ctx.closePath();
  ctx.fill();

  // Fierce glowing predator eyes
  ctx.fillStyle = p.isBreathing ? '#fb923c' : glow;
  ctx.beginPath();
  ctx.ellipse(6, -4.6, 3.1, 1.7, -0.25, 0, Math.PI * 2);
  ctx.ellipse(6, 4.6, 3.1, 1.7, 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

function drawEnemyTelegraph(ctx: CanvasRenderingContext2D, en: Enemy): void {
  ctx.save();
  if (en.kind === 'brute') {
    // Ground slam warning circle
    ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(en.telegraphX, en.telegraphY, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (en.kind === 'stalker') {
    // Pounce lunge lane
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(en.x, en.y);
    ctx.lineTo(en.telegraphX, en.telegraphY);
    ctx.stroke();
  } else if (en.kind === 'spitter') {
    // Aim sight line
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.65)';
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
    // Agile feline/raptor tail
    ctx.fillStyle = flash ? '#ffffff' : '#b45309';
    ctx.beginPath();
    ctx.moveTo(-10, -3);
    ctx.lineTo(-27, Math.sin(time * 9 + en.id) * 4);
    ctx.lineTo(-10, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Limbs
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(4 + stride, -11, 3.5, 0, Math.PI * 2);
    ctx.arc(4 - stride, 11, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sleek torso
    ctx.fillStyle = flash ? '#ffffff' : en.aiState === 'windup' ? '#fbbf24' : '#d97706';
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sharp snout & ears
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
    // Heavy armored juggernaut
    const wobble = Math.sin(en.gaitPhase) * 2.5;
    ctx.fillStyle = flash ? '#ffffff' : en.armor > 0.15 ? '#475569' : '#78350f';
    ctx.beginPath();
    ctx.ellipse(0, wobble * 0.4, 23, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Armored shoulder pauldrons
    ctx.fillStyle = flash ? '#ffffff' : en.armor > 0.15 ? '#94a3b8' : '#b45309';
    ctx.beginPath();
    ctx.ellipse(4, -17, 10, 7, 0.3, 0, Math.PI * 2);
    ctx.ellipse(4, 17, 10, 7, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Heavy maul / shield arm
    const windupRaise = en.aiState === 'windup' ? -0.7 : 0;
    ctx.save();
    ctx.translate(15, 12);
    ctx.rotate(windupRaise);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-4, -5, 18, 10);
    ctx.strokeRect(-4, -5, 18, 10);
    ctx.restore();

    // Visor slit
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(10, -7, 5, 14);
  } else if (en.kind === 'spitter') {
    // Bioluminescent spore weaver
    const pulse = 1 + Math.sin(time * 6 + en.id) * 0.08;
    ctx.fillStyle = flash ? '#ffffff' : '#6b21a8';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 16 * pulse, 13 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing acid sacs
    ctx.fillStyle = en.aiState === 'windup' ? '#d9f99d' : '#a3e635';
    ctx.beginPath();
    ctx.arc(-5, -6, 5, 0, Math.PI * 2);
    ctx.arc(-5, 6, 5, 0, Math.PI * 2);
    ctx.arc(10, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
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

  ctx.restore();

  // Health bar above damaged living enemy (world-aligned, not rotated)
  if (en.hp < en.maxHp && en.aiState !== 'ko') {
    const bw = en.kind === 'brute' ? 46 : 34;
    const bx = en.x - bw * 0.5;
    const by = en.y - en.radius - 14;
    ctx.fillStyle = 'rgba(8, 14, 11, 0.85)';
    ctx.fillRect(bx, by, bw, 5.5);
    ctx.fillStyle = en.burnTimer > 0 ? '#fb923c' : '#ef4444';
    ctx.fillRect(bx + 1, by + 1, (bw - 2) * Math.max(0, en.hp / en.maxHp), 3.5);
  }
}

function drawThermalCone(ctx: CanvasRenderingContext2D, p: PlayerState, time: number): void {
  const ox = p.x + Math.cos(p.angle) * 26;
  const oy = p.y + Math.sin(p.angle) * 26;
  const flicker = 0.94 + Math.sin(time * 42) * 0.06;
  const range = THERMAL_RANGE * flicker;

  ctx.save();
  ctx.translate(ox, oy);
  ctx.rotate(p.angle);

  // Outer toxic acid-lime plume
  ctx.fillStyle = 'rgba(132, 204, 22, 0.34)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, range, -THERMAL_HALF_ANGLE, THERMAL_HALF_ANGLE);
  ctx.closePath();
  ctx.fill();

  // Mid blazing orange-amber fire cone
  ctx.fillStyle = 'rgba(249, 115, 22, 0.56)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, range * 0.82, -THERMAL_HALF_ANGLE * 0.72, THERMAL_HALF_ANGLE * 0.72);
  ctx.closePath();
  ctx.fill();

  // Inner white-gold thermal core
  ctx.fillStyle = 'rgba(254, 240, 138, 0.88)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, range * 0.52, -THERMAL_HALF_ANGLE * 0.42, THERMAL_HALF_ANGLE * 0.42);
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
  if (pr.kind === 'spore') {
    ctx.fillStyle = '#a3e635';
    ctx.strokeStyle = '#1a2e05';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, pr.radius + Math.sin(time * 24) * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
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
  chunks: WorldChunk[],
  enemies: Enemy[],
  eggs: BroodEgg[],
  hatchlings: Hatchling[]
): void {
  const half = size * 0.5;
  const scale = size / (CHUNK_SIZE * 2.1);

  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.arc(half, half, half - 2, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#091510';
  ctx.fillRect(0, 0, size, size);

  // Subtle radar rings
  ctx.strokeStyle = 'rgba(134, 239, 172, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  const toMapX = (wx: number) => half + (wx - player.x) * scale;
  const toMapY = (wy: number) => half + (wy - player.y) * scale;

  // Obstacles & pickups
  for (let c = 0; c < chunks.length; c++) {
    const ch = chunks[c];
    for (let i = 0; i < ch.props.length; i++) {
      const p = ch.props[i];
      if (!p.solid) continue;
      const mx = toMapX(p.x);
      const my = toMapY(p.y);
      if (mx < -4 || mx > size + 4 || my < -4 || my > size + 4) continue;
      ctx.fillStyle = p.destructible ? '#b45309' : '#1e4631';
      ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
    }
    ctx.fillStyle = '#34d399';
    for (let i = 0; i < ch.pickups.length; i++) {
      const pk = ch.pickups[i];
      const mx = toMapX(pk.x);
      const my = toMapY(pk.y);
      if (mx < 0 || mx > size || my < 0 || my > size) continue;
      ctx.fillRect(mx - 1.2, my - 1.2, 2.4, 2.4);
    }
  }

  // Eggs & hatchlings
  ctx.fillStyle = '#38bdf8';
  for (const e of eggs) {
    ctx.beginPath();
    ctx.arc(toMapX(e.x), toMapY(e.y), 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#67e8f9';
  for (const h of hatchlings) {
    ctx.beginPath();
    ctx.arc(toMapX(h.x), toMapY(h.y), 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Enemies
  ctx.fillStyle = '#f87171';
  for (const en of enemies) {
    if (en.aiState === 'ko') continue;
    const mx = toMapX(en.x);
    const my = toMapY(en.y);
    ctx.beginPath();
    ctx.arc(mx, my, en.kind === 'brute' ? 3.5 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player heading arrow at center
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

  // Outer ring border
  ctx.strokeStyle = 'rgba(134, 239, 172, 0.35)';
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
    squashX: 1,
    squashY: 1,
    hurtShake: 0,
  };

  // Ground shadow under preview Matriarch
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
  ctx.scale(1.38, 1.38);
  ctx.translate(-cx, -cy);
  drawPlayerMatriarch(ctx, previewPlayer, time, evolution, appearance);

  // Orbiting mini hatchling ally preview
  const hatchOrbit = time * 1.1;
  const previewHatchling: Hatchling = {
    id: 1,
    x: cx - 54 + Math.cos(hatchOrbit) * 10,
    y: cy + 44 + Math.sin(hatchOrbit) * 8,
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
  };
  drawHatchling(ctx, previewHatchling, time, evolution, appearance);
  ctx.restore();
}
