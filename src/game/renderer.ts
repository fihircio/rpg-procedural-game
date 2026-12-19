import {
  BroodEgg,
  CaveEntrance,
  Enemy,
  Hatchling,
  PickupItem,
  PlayerNest,
  PlayerState,
  WorldProp,
  WorldLayer,
} from './types';
import { CHUNK_SIZE } from './rules';
import { SkyChunkData } from './sky';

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
      en.kind === 'ultra'
        ? '#f43f5e'
        : en.kind === 'boss'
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
                  : en.kind === 'camper'
                    ? '#fde68a'
                    : en.kind === 'vlogger'
                      ? '#f472b6'
                      : en.kind === 'adventurer'
                        ? '#fb923c'
                        : en.kind === 'dodo'
                          ? '#fde047'
                    : en.kind === 'researcher'
                      ? '#e2e8f0'
                      : '#f87171';
    ctx.beginPath();
    ctx.arc(mx, my, en.kind === 'ultra' ? 6.6 : en.kind === 'boss' ? 4.8 : en.kind === 'adventurer' ? 3.4 : en.kind === 'brute' ? 3.5 : 2.6, 0, Math.PI * 2);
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
