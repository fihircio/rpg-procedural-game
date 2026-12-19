import React from 'react';
import { BestiaryEntry } from '../game/bestiary';
import { getEvolvedFormName } from '../game/evolution';
import {
  getLifeStageDef,
  LIFE_STAGE_ORDER,
  LifeStage,
  stageCanUse,
  StageAbility,
} from '../game/lifecycle';
import { QUEST_CATEGORY_LABELS, QuestView } from '../game/quests';
import {
  DRONE_EGG_HUNGER_COST,
  EGG_HUNGER_COST,
  getBiomeDisplayName,
  getNestSuitabilityName,
  NEST_REINFORCE_WOOD_COST,
  THIRD_PERSON_ZOOM_DEFAULT,
  THIRD_PERSON_ZOOM_MAX,
  THIRD_PERSON_ZOOM_MIN,
} from '../game/rules';
import { AcousticCue, BiomeId, HudSnapshot, ProjectedFloatText } from '../game/types';

/** All nine biome ids in discovery-strip order (mirrors the engine's BIOME_IDS). */
const HUD_BIOME_IDS: BiomeId[] = [
  'canopy',
  'fernglade',
  'ruins',
  'caldera',
  'glacier',
  'high_canopy',
  'sky_ledges',
  'cavern',
  'thermal_abyss',
];

/** Short chain tags for the compact quest tracker rows. */
const QUEST_CATEGORY_SHORT: Record<QuestView['category'], string> = {
  exploration: 'EXP',
  hunt: 'HUNT',
  evolution: 'EVO',
};

const QUEST_CATEGORY_ACCENT: Record<QuestView['category'], string> = {
  exploration: '#67e8f9',
  hunt: '#fb923c',
  evolution: '#a3e635',
};

/**
 * The three lineage affinities, in display order, with the game's existing palette.
 * `bright` is the lifted tint used once a run commits to that lineage at the nymph.
 */
const AFFINITY_META: {
  key: 'thermal' | 'mobility' | 'brood';
  short: string;
  color: string;
  bright: string;
  label: string;
}[] = [
  { key: 'thermal', short: 'T', color: '#fb923c', bright: '#fdba74', label: 'Thermal' },
  { key: 'mobility', short: 'M', color: '#67e8f9', bright: '#a5f3fc', label: 'Mobility' },
  { key: 'brood', short: 'B', color: '#a78bfa', bright: '#d8b4fe', label: 'Brood' },
];

/**
 * Growth-bar ramp for the lifecycle: pale shell → amber hatchling → teal juvenile →
 * green matriarch → gold apex.
 */
const STAGE_ACCENT: Record<LifeStage, { bar: string; text: string; border: string }> = {
  egg: { bar: '#f5f3e7', text: '#f5f3e7', border: 'rgba(245,243,231,0.38)' },
  facehugger: { bar: '#d6b48c', text: '#e7cba9', border: 'rgba(214,180,140,0.42)' },
  cocoon: { bar: '#c4b5fd', text: '#ddd6fe', border: 'rgba(196,181,253,0.42)' },
  nymph: { bar: '#a3e635', text: '#bef264', border: 'rgba(163,230,53,0.45)' },
  juvenile: { bar: '#2dd4bf', text: '#5eead4', border: 'rgba(45,212,191,0.42)' },
  matriarch: { bar: '#4ade80', text: '#86efac', border: 'rgba(74,222,128,0.45)' },
  apex: { bar: '#fde047', text: '#fef08a', border: 'rgba(253,224,71,0.5)' },
};

/** Safe 0..100 bar width from an optional 0..1 ratio. */
const ratioPct = (value: number): number =>
  Math.max(0, Math.min(100, (Number.isFinite(value) ? value : 0) * 100));

interface GameHudProps {
  hud: HudSnapshot;
  floatingTexts: ProjectedFloatText[];
  acousticCues: AcousticCue[];
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  recentUnlock: BestiaryEntry | null;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onOpenBestiary: () => void;
  onOpenEvolution: () => void;
  onToggleViewMode: () => void;
  onZoomThirdPerson: (delta: number) => void;
  onResetThirdPersonZoom: () => void;
  onAcidSpit: () => void;
  onLayBroodEgg: () => void;
  onLayDroneEgg: () => void;
  onRoar: () => void;
  onLeap: () => void;
  onDepositLarder: () => void;
  onBuildNest: () => void;
  onReinforceNest: () => void;
  onEnterTunnel: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  floatingTexts,
  acousticCues,
  minimapRef,
  recentUnlock,
  onToggleMute,
  onTogglePause,
  onRestart,
  onOpenBestiary,
  onOpenEvolution,
  onToggleViewMode,
  onZoomThirdPerson,
  onResetThirdPersonZoom,
  onAcidSpit,
  onLayBroodEgg,
  onLayDroneEgg,
  onRoar,
  onLeap,
  onDepositLarder,
  onBuildNest,
  onReinforceNest,
  onEnterTunnel,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / hud.maxHp) * 100));
  const hungerPct = Math.max(0, Math.min(100, (hud.hunger / hud.maxHunger) * 100));
  const thermalPct = Math.max(0, Math.min(100, (hud.thermal / hud.maxThermal) * 100));

  const leapUnlocked = hud.evolution.glacierLeap > 0 || hud.evolution.mobilityBranch >= 2;
  const formName = getEvolvedFormName(hud.evolvedForm);
  const bossPct = hud.boss
    ? Math.max(0, Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100))
    : 0;

  const [questsOpen, setQuestsOpen] = React.useState(true);
  const discoveredBiomes: BiomeId[] = hud.biomesDiscovered ?? [];
  const broodOccupied = hud.hatchlingCount + hud.eggCount;
  const atBroodCap = hud.maxBrood > 0 && broodOccupied >= hud.maxBrood;
  // The lineage the run committed to at the nymph, if any: its readout gets the
  // bright tint, a ◆ marker and a COMMITTED badge so the path is obvious at a glance.
  const lineageMeta = hud.lineage
    ? AFFINITY_META.find((affinity) => affinity.key === hud.lineage) ?? null
    : null;

  // --- Lifecycle: which stage this run has grown into, and what it can still do ---
  const stageDef = getLifeStageDef(hud.lifeStage);
  const stageAccent = STAGE_ACCENT[hud.lifeStage];
  const isEgg = hud.lifeStage === 'egg';
  const eggPct = ratioPct(hud.eggHatchRatio);
  const stagePct = isEgg ? eggPct : ratioPct(hud.stageRatio);
  const stageCaption = isEgg
    ? 'Hatch'
    : hud.stageNextAt === null
      ? hud.lifeStage === 'apex'
        ? 'Apex · lifecycle complete'
        : 'Full-grown'
      : 'Lifetime biomass';
  const stageValue = isEgg
    ? `${Math.round(eggPct)}%`
    : hud.stageNextAt === null
      ? `${Math.round(hud.stageProgress)} Bio`
      : `${Math.round(hud.stageProgress)} / ${hud.stageNextAt} Bio`;

  /**
   * Null when the current stage can use the ability, otherwise the lock tooltip:
   * the stage that unlocks it (or a plain "not available" for the egg's no-op stage).
   */
  const stageLockTitle = (ability: StageAbility): string | null => {
    if (stageCanUse(hud.lifeStage, ability)) return null;
    const unlockStage = LIFE_STAGE_ORDER.find((stage) => stageCanUse(stage, ability));
    return unlockStage
      ? `Unlocks at ${getLifeStageDef(unlockStage).name}`
      : `Not available to the ${stageDef.name}`;
  };
  const acidLock = stageLockTitle('acid');
  const roarLock = stageLockTitle('roar');
  const leapLock = stageLockTitle('leap');
  const layEggsLock = stageLockTitle('layEggs');
  const buildNestLock = stageLockTitle('buildNest');

  return (
    <div className="fixed inset-0 z-10 pointer-events-none p-4 md:p-5 flex flex-col justify-between overflow-hidden">
      {/* Screen-Edge Acoustic Sense Directional Indicators (360° sound radar including behind player) */}
      <div className="fixed inset-0 pointer-events-none" aria-hidden="true">
        {acousticCues.map((cue) => {
          const sinA = Math.sin(cue.angleOffsetRad);
          const cosA = Math.cos(cue.angleOffsetRad);
          const edgeX = 50 + sinA * 46;
          const edgeY = 50 - cosA * 44;
          const deg = (cue.angleOffsetRad * 180) / Math.PI;
          const stroke =
            cue.kind === 'roar'
              ? '#38bdf8'
              : cue.kind === 'combat'
                ? '#f87171'
                : cue.kind === 'tree'
                  ? '#4ade80'
                  : '#94a3b8';
          return (
            <div
              key={cue.id}
              style={{
                left: `${edgeX}%`,
                top: `${edgeY}%`,
                opacity: cue.intensity,
                transform: `translate(-50%, -50%) rotate(${deg}deg)`,
              }}
              className="fixed w-8 h-8 flex items-center justify-center"
            >
              <svg viewBox="0 0 32 32" className="w-7 h-7 drop-shadow-[0_0_6px_rgba(0,0,0,0.85)]">
                <path
                  d="M6 20 Q16 6 26 20"
                  fill="none"
                  stroke={stroke}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <path
                  d="M11 24 Q16 14 21 24"
                  fill="none"
                  stroke={stroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  opacity="0.7"
                />
              </svg>
            </div>
          );
        })}
      </div>

      {/* Projected 3D Floating Damage Numbers & Combat Callouts */}
      <div className="fixed inset-0 pointer-events-none" aria-hidden="true">
        {floatingTexts.map((ft) => (
          <div
            key={ft.id}
            style={{
              left: `${ft.xPct}%`,
              top: `${ft.yPct}%`,
              color: ft.color,
              opacity: ft.alpha,
              transform: `translate(-50%, -50%) scale(${ft.scale})`,
              textShadow: '0 2px 6px rgba(0,0,0,0.92), 0 0 2px rgba(0,0,0,0.95)',
            }}
            className="fixed font-display font-extrabold text-base tracking-tight whitespace-nowrap select-none"
          >
            {ft.icon ? `${ft.icon} ` : ''}
            {ft.text}
          </div>
        ))}
      </div>

      {/* First-Person Crosshair & Pointer Lock Hint */}
      {hud.viewMode === 'first' && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative w-6 h-6 flex items-center justify-center">
            <span className="w-1.5 h-1.5 rounded-full bg-[#67e8f9]/90 shadow-[0_0_6px_#22d3ee]" />
            <span className="absolute top-0 w-0.5 h-1.5 bg-[#e2f5ea]/65" />
            <span className="absolute bottom-0 w-0.5 h-1.5 bg-[#e2f5ea]/65" />
            <span className="absolute left-0 h-0.5 w-1.5 bg-[#e2f5ea]/65" />
            <span className="absolute right-0 h-0.5 w-1.5 bg-[#e2f5ea]/65" />
          </div>
        </div>
      )}

      {!hud.pointerLocked && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-md bg-[#09120e]/92 border border-[#67e8f9]/35 text-xs text-[#bae6fd] pointer-events-none whitespace-nowrap">
          Click view to lock mouse look · Press V for 1st/3rd Person
        </div>
      )}

      {/* Egg Hatch Prompt: the first beat of a run, a moment rather than a warning */}
      {!isEgg && (hud.latched || hud.latchPrompt) && (
        <div
          data-testid="hud-latch-prompt"
          role="status"
          className="fixed left-1/2 top-[62%] -translate-x-1/2 pointer-events-none flex flex-col items-center"
        >
          <div
            className="px-4 py-2 rounded-lg bg-[#0c1712]/92 border text-center shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
            style={{
              borderColor: hud.latched ? 'rgba(163,230,53,0.55)' : 'rgba(167,139,250,0.45)',
              minWidth: '15rem',
            }}
          >
            <div
              className="font-display text-sm font-bold tracking-[0.22em]"
              style={{ color: hud.latched ? '#bef264' : '#c4b5fd' }}
            >
              {hud.latched
                ? hud.latchKind === 'enemy'
                  ? 'FACE-HUGGED'
                  : 'CLINGING'
                : 'HUG'}
            </div>
            <div className="text-[11px] text-[#a6cab4] mt-0.5">
              {hud.latched
                ? hud.latchKind === 'enemy'
                  ? 'The host is held — E or move to let go'
                  : 'E or move to let go'
                : hud.latchPrompt === 'enemy'
                  ? 'E — clamp onto its face'
                  : 'E — cling to cover'}
            </div>
            {hud.latched && hud.latchKind === 'enemy' && (
              <div className="mt-1.5">
                <div className="h-1 w-full overflow-hidden rounded-full bg-[#1b2b22]">
                  <div
                    className="h-full rounded-full transition-[width] duration-100"
                    style={{
                      width: `${Math.max(0, Math.min(100, hud.gestationRatio * 100))}%`,
                      backgroundColor: '#f87171',
                    }}
                  />
                </div>
                <div className="mt-0.5 text-[10px] text-[#fca5a5]">
                  PUPATING INSIDE HOST {Math.round(hud.gestationRatio * 100)}%
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {hud.lifeStage === 'cocoon' && (
        <div
          data-testid="hud-cocoon-prompt"
          role="status"
          className="fixed left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
        >
          <div
            className="px-6 py-3 rounded-xl bg-[#0c1712]/94 border text-center shadow-[0_14px_38px_rgba(0,0,0,0.65)]"
            style={{ borderColor: 'rgba(196,181,253,0.5)' }}
          >
            <div className="font-display text-lg font-extrabold tracking-[0.3em] text-[#ddd6fe]">
              PUPATING
            </div>
            <div className="mt-2 h-1.5 w-44 overflow-hidden rounded-full bg-[#1b2233]">
              <div
                className="h-full rounded-full transition-[width] duration-150"
                style={{
                  width: `${Math.max(0, Math.min(100, hud.cocoonRatio * 100))}%`,
                  backgroundColor: '#c4b5fd',
                }}
              />
            </div>
            <div className="mt-1.5 text-[11px] text-[#a6cab4]">
              {Math.round(hud.cocoonRatio * 100)}% · E to lay a brood clutch
            </div>
          </div>
        </div>
      )}

      {isEgg && (
        <div
          data-testid="hud-hatch-prompt"
          role="status"
          className="fixed left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
        >
          <style>{`@keyframes hud-hatch-breathe {
            0%, 100% { opacity: 0.78; transform: scale(0.985); }
            50% { opacity: 1; transform: scale(1); }
          }`}</style>
          <div
            className="flex flex-col items-center gap-2 px-8 py-4 rounded-xl bg-[#0c1712]/92 border shadow-[0_14px_38px_rgba(0,0,0,0.65)]"
            style={{
              borderColor: STAGE_ACCENT.egg.border,
              animation: 'hud-hatch-breathe 1900ms ease-in-out infinite',
            }}
          >
            <div className="flex items-baseline gap-3">
              <span className="font-display text-2xl font-extrabold tracking-[0.38em] text-[#f5f3e7]">
                HATCH
              </span>
              <span
                data-testid="hud-hatch-percent"
                className="font-mono-tabular text-sm font-bold text-[#fde68a]"
              >
                {Math.round(eggPct)}%
              </span>
            </div>
            <div className="h-1 w-44 rounded-full bg-[#23301f] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#f5f3e7] transition-[width] duration-200 ease-out"
                style={{ width: `${eggPct}%` }}
              />
            </div>
            <span className="text-[11px] text-[#b5d6c2]">
              press <span className="font-semibold text-[#f5f3e7]">E</span> / click to hatch
            </span>
          </div>
        </div>
      )}

      {/* Top Row: Vitality/Resources (Left) & Progression/Utilities (Right) */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        {/* Top-Left Cluster: HP, Hunger, Thermal, Active Form & Sanctuary Status */}
        <div className="w-[274px] flex flex-col gap-2">
          <div className="rounded-lg bg-[#09120e]/92 border border-[#86efac]/20 p-3 shadow-[0_8px_24px_rgba(0,0,0,0.45)] space-y-2.5">
            {/* Evolved Form Header */}
            <div className="flex items-center justify-between text-[11px] pb-1.5 border-b border-[#1f3b2d]">
              <span className="uppercase tracking-wider text-[#8bb59b] font-semibold">Form</span>
              <span
                data-testid="hud-evolved-form"
                className={`font-semibold ${
                  hud.evolvedForm === 'pyre_maw'
                    ? 'text-[#fb923c]'
                    : hud.evolvedForm === 'stalker_arachnid'
                      ? 'text-[#c084fc]'
                      : hud.evolvedForm === 'brood_matriarch'
                        ? 'text-[#a3e635]'
                        : 'text-[#67e8f9]'
                }`}
              >
                {formName}
              </span>
            </div>

            {/* Health */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="flex items-center gap-1.5 font-semibold text-[#e2f5ea]">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                    <path
                      d="M12 21s-7-4.5-9-9.2C1.6 8.3 3.7 5 7 5c2 0 3.5 1.1 5 2.9C13.5 6.1 15 5 17 5c3.3 0 5.4 3.3 4 6.8C19 16.5 12 21 12 21z"
                      fill="#ef4444"
                      stroke="#09120e"
                      strokeWidth="2"
                    />
                  </svg>
                  Vitality
                  {hud.regenPerSec > 0 && (
                    <span
                      className="ml-0.5 text-[10px] font-mono-tabular font-semibold text-[#86efac]"
                      data-testid="hud-regen"
                      title="Out-of-combat regeneration"
                    >
                      ↻ +{hud.regenPerSec.toFixed(1)}/s
                    </span>
                  )}
                </span>
                <span className="font-mono-tabular text-xs font-bold text-[#fecaca]" data-testid="hud-hp">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
              <div className="relative h-2.5 w-full rounded-sm bg-[#16271f] overflow-hidden border border-[#2a4537]">
                <div
                  className="absolute inset-y-0 left-0 bg-[#fca5a5]/70"
                  style={{ width: `${ghostPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-[#ef4444]"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            {/* Hunger */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="flex items-center gap-1.5 font-semibold text-[#e2f5ea]">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                    <path
                      d="M12 3c4.5 0 8 3.6 8 8.2 0 4.8-3.6 8.8-8 9.8-4.4-1-8-5-8-9.8C4 6.6 7.5 3 12 3z"
                      fill="#f59e0b"
                      stroke="#09120e"
                      strokeWidth="2"
                    />
                  </svg>
                  {hud.starving ? (
                    <span className="text-[#fca5a5] font-bold">STARVING</span>
                  ) : (
                    <span>Hunger</span>
                  )}
                </span>
                <span className="font-mono-tabular text-xs font-bold text-[#fde68a]" data-testid="hud-hunger">
                  {hud.hunger}/{hud.maxHunger}
                </span>
              </div>
              <div className="relative h-2 w-full rounded-sm bg-[#16271f] overflow-hidden border border-[#2a4537]">
                <div
                  className={`absolute inset-y-0 left-0 ${hud.hunger < 25 ? 'bg-[#f97316]' : 'bg-[#f59e0b]'}`}
                  style={{ width: `${hungerPct}%` }}
                />
              </div>
            </div>

            {/* Thermal Energy */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="flex items-center gap-1.5 font-semibold text-[#e2f5ea]">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                    <path
                      d="M13 2L5 14h6l-1 8 9-12h-6l0-8z"
                      fill="#38bdf8"
                      stroke="#09120e"
                      strokeWidth="1.8"
                    />
                  </svg>
                  Thermal Breath
                </span>
                <span className="font-mono-tabular text-xs font-bold text-[#bae6fd]" data-testid="hud-thermal">
                  {hud.thermal}/{hud.maxThermal}
                </span>
              </div>
              <div className="relative h-2 w-full rounded-sm bg-[#16271f] overflow-hidden border border-[#2a4537]">
                <div
                  className="absolute inset-y-0 left-0 bg-[#22d3ee]"
                  style={{ width: `${thermalPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Life Stage: the lifecycle the run is living through, plus growth to the next stage */}
          <div
            data-testid="hud-stage-chip"
            title={`${stageDef.name}${hud.lifeForm ? ` · ${hud.lifeForm}` : ''} · ${stageDef.blurb}`}
            className="rounded-lg bg-[#09120e]/92 border px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
            style={{ borderColor: stageAccent.border }}
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="uppercase tracking-wider text-[#8bb59b] font-semibold shrink-0">
                Life Stage
              </span>
              <span
                data-testid="hud-life-stage"
                className="font-semibold text-right"
                style={{ color: stageAccent.text }}
              >
                {hud.stageName}
                {hud.lifeForm ? ` · ${hud.lifeForm}` : ''}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-sm bg-[#16271f] overflow-hidden border border-[#2a4537]">
              <div
                data-testid="hud-stage-bar"
                className="h-full transition-[width] duration-500 ease-out"
                style={{ width: `${stagePct}%`, backgroundColor: stageAccent.bar }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[10px] font-mono-tabular">
              <span className="text-[#8bb59b]">{stageCaption}</span>
              <span data-testid="hud-stage-progress" style={{ color: stageAccent.text }}>
                {stageValue}
              </span>
            </div>
          </div>

          {/* Nest Scouting / Burrow / Environmental Status Card */}
          {hud.nestBuildMode ? (
            <div
              data-testid="hud-nest-scouting"
              className="rounded-lg bg-[#0d1f1c]/95 border border-[#5eead4]/55 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#5eead4]">Scouting Nest Site</span>
                <span className="font-mono-tabular text-[#fde68a]">
                  {hud.nestSuitability
                    ? getNestSuitabilityName(
                        hud.nestSuitability,
                        hud.layer === 'cavern',
                        hud.layer === 'surface' && hud.skyZone !== 'surface'
                      )
                    : 'Aim'}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[#b5d6c2]">
                {hud.layer === 'cavern'
                  ? 'Sheltered · Rain Immune · Click or [B] to build'
                  : hud.skyZone !== 'surface'
                    ? 'High Vantage · 2.1x Hatch · Click or [B] to build'
                    : 'Click or press [B] to build · [Esc] Cancel'}
              </div>
            </div>
          ) : hud.inNest ? (
            <div
              data-testid="hud-nest"
              className="rounded-lg bg-[#0b1b19]/92 border border-[#67e8f9]/40 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)] pointer-events-auto"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#67e8f9]">
                  {hud.nestSuitability
                    ? getNestSuitabilityName(
                        hud.nestSuitability,
                        hud.shelteredNest,
                        hud.highVantageNest
                      )
                    : 'Burrow'}{' '}
                  Nest
                  {hud.nestReinforcement > 0 ? ` Lv.${hud.nestReinforcement}` : ''}
                </span>
                <span className="font-mono-tabular text-[#6ee7b7]">
                  {hud.shelteredNest
                    ? '2.4x Hatch · Rain Immune'
                    : hud.highVantageNest
                      ? '2.1x Hatch · Cliff Defense'
                      : hud.nestSuitability === 'open'
                        ? '2.5x Hatch'
                        : '1.8x Hatch'}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#b5d6c2]">
                <span className="font-mono-tabular">
                  Larder {hud.larderFood}/{hud.larderMaxFood}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-larder-deposit"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onDepositLarder();
                    }}
                    className="px-2 py-0.5 rounded bg-[#14342d] hover:bg-[#1b473e] border border-[#34d399]/40 text-[#a7f3d0] font-semibold cursor-pointer transition-colors"
                  >
                    Store [N]
                  </button>
                  {hud.nestReinforcement < 3 && (
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="hud-nest-reinforce-inline"
                      disabled={buildNestLock !== null}
                      title={buildNestLock ?? undefined}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onReinforceNest();
                      }}
                      className={`px-2 py-0.5 rounded border font-semibold transition-colors ${
                        buildNestLock !== null
                          ? 'bg-[#141a10]/80 border-[#3a3524]/60 text-[#8b8055] opacity-35 cursor-not-allowed'
                          : 'bg-[#272010] hover:bg-[#382e17] border-[#fde68a]/40 text-[#fde68a] cursor-pointer'
                      }`}
                    >
                      {buildNestLock !== null ? 'Locked [H]' : `+${NEST_REINFORCE_WOOD_COST} Wood [H]`}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg bg-[#09120e]/88 border border-[#86efac]/18 px-3 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2 text-[#b5d6c2]">
              {hud.nestBuilt ? (
                <span className="text-[#5eead4] font-semibold">
                  Nest:{' '}
                  {hud.nestSuitability
                    ? getNestSuitabilityName(
                        hud.nestSuitability,
                        hud.shelteredNest,
                        hud.highVantageNest
                      )
                    : 'Active'}
                  {hud.shelteredNest ? ' · Rain Immune' : hud.highVantageNest ? ' · Cliff Vantage' : ''}
                </span>
              ) : (
                <span className="text-[#9ec2ad]">
                  {hud.layer === 'cavern'
                    ? 'Cavern Shelter · [B] Build Nest'
                    : hud.skyZone !== 'surface'
                      ? 'Sky Ledge · [B] Build Vantage Nest'
                      : 'No Nest · Press [B] to Scout'}
                </span>
              )}
              {hud.inAltar && (
                <span className="text-[#38bdf8] font-semibold">
                  {hud.layer === 'cavern' ? 'Thermal Vent · 2.4x Recharge' : 'Altar · 2x Thermal'}
                </span>
              )}
              {hud.inUpdraft && (
                <span className="text-[#7dd3fc] font-semibold">Updraft Lift · Rising</span>
              )}
              {hud.isGliding && (
                <span className="text-[#bae6fd] font-semibold">
                  {hud.hasWings ? 'Wing Glide' : 'Canopy Glide'}
                  {hud.hasWings && hud.wingFlapReady ? ' · Space to flap' : ''}
                </span>
              )}
              {hud.hasWings &&
                hud.airborne &&
                !hud.isGliding &&
                !hud.inUpdraft &&
                hud.wingFlapReady && (
                  <span className="text-[#bae6fd] font-semibold">Wing beat [Space]</span>
                )}
              {hud.inOverhang && (
                <span className="text-[#5eead4] font-semibold">Overhang Shelter</span>
              )}
              {hud.inAcid && <span className="text-[#a3e635] font-semibold">Acid Pool · +Regen</span>}
              {hud.larderFood > 0 && (
                <span className="font-mono-tabular text-[#6ee7b7]">
                  Larder {hud.larderFood}/{hud.larderMaxFood}
                </span>
              )}
              {hud.alertLevel > 15 && (
                <span className="font-mono-tabular text-[#fb923c]">
                  Alert {hud.alertLevel}%
                </span>
              )}
            </div>
          )}

          {hud.sacTransferStage !== 'idle' && (
            <div
              data-testid="hud-sac-transfer"
              className="rounded-lg bg-[#091c22]/94 border border-[#22d3ee]/55 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
            >
              <div className="flex items-center justify-between text-xs mb-1 gap-2">
                <span className="font-semibold text-[#67e8f9]">
                  {hud.sacTransferStage === 'transferring'
                    ? 'Canal → Birth Sac 2'
                    : hud.sacTransferProgress >= 0.65
                      ? hud.sacTransferMode === 'drone'
                        ? 'Dropping Live Drone Egg'
                        : 'Dropping Newborn Egg'
                      : hud.sacTransferMode === 'drone'
                        ? 'Sac 2 · Drone Gestation'
                        : 'Sac 2 · Egg Gestation'}
                </span>
                <span className="font-mono-tabular text-[#bae6fd]">
                  {hud.sacTransferDurationSec > 0
                    ? `${hud.sacTransferElapsedSec.toFixed(1)}s / ${Math.round(hud.sacTransferDurationSec)}s`
                    : `${Math.round(hud.sacTransferProgress * 100)}%`}
                </span>
              </div>
              <div className="relative h-1.5 w-full rounded-sm bg-[#10262d] overflow-hidden border border-[#1d4854]">
                <div
                  className={`absolute inset-y-0 left-0 ${
                    hud.sacTransferStage === 'birthing' ? 'bg-[#5eead4]' : 'bg-[#38bdf8]'
                  }`}
                  style={{
                    width: `${Math.max(
                      8,
                      Math.round(
                        (hud.sacTransferDurationSec > 0
                          ? hud.sacTransferElapsedSec / hud.sacTransferDurationSec
                          : hud.sacTransferProgress) * 100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Run Trials: quest chains, biome discovery strip & lineage affinity */}
          <div
            data-testid="hud-quest-tracker"
            className="rounded-lg bg-[#09120e]/92 border border-[#86efac]/20 shadow-[0_8px_24px_rgba(0,0,0,0.45)] overflow-hidden"
          >
            <button
              type="button"
              tabIndex={-1}
              aria-expanded={questsOpen}
              title={questsOpen ? 'Collapse Trials' : 'Expand Trials'}
              onClick={(e) => {
                e.currentTarget.blur();
                setQuestsOpen((open) => !open);
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-1.5 pointer-events-auto cursor-pointer hover:bg-[#11241b] transition-colors"
            >
              <span className="text-[11px] uppercase tracking-wider text-[#8bb59b] font-semibold">
                Trials
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="font-mono-tabular text-[10px] font-semibold text-[#8bb59b]"
                  data-testid="hud-archive-count"
                  title="Site-501 archive logs recovered"
                >
                  {`Logs ${hud.archiveRead.length}/${hud.archiveTotal}`}
                </span>
                <span className="text-[#4b755c] text-[10px]" aria-hidden="true">
                  ·
                </span>
                <span
                  className="font-mono-tabular text-[11px] font-bold text-[#fde68a]"
                  data-testid="hud-quest-count"
                >
                  {hud.questsCompleted}/{hud.questsTotal}
                </span>
                <svg
                  viewBox="0 0 24 24"
                  className={`w-3 h-3 text-[#8bb59b] transition-transform ${
                    questsOpen ? '' : '-rotate-90'
                  }`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  aria-hidden="true"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </span>
            </button>

            {/* Biome discovery strip: one pip per biome, names on hover */}
            <div
              className="px-3 pb-1.5 flex items-center gap-1.5"
              data-testid="hud-biome-strip"
              title={`${discoveredBiomes.length} of ${hud.biomeTotal} biomes discovered`}
            >
              <span className="text-[10px] font-mono-tabular text-[#8bb59b] shrink-0">
                Biomes {discoveredBiomes.length}/{hud.biomeTotal}
              </span>
              <div className="flex items-center gap-0.5">
                {HUD_BIOME_IDS.slice(0, hud.biomeTotal).map((biome) => {
                  const found = discoveredBiomes.includes(biome);
                  return (
                    <span
                      key={biome}
                      title={`${getBiomeDisplayName(biome)} · ${found ? 'discovered' : 'undiscovered'}`}
                      className={`h-1.5 w-3 rounded-[1px] border ${
                        found
                          ? 'bg-[#6ee7b7] border-[#34d399]'
                          : 'bg-[#16271f] border-[#2a4537]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {questsOpen && (
              <div className="px-3 pt-1.5 pb-2 space-y-1.5 border-t border-[#1f3b2d]">
                {hud.quests.map((quest) => {
                  const pct = Math.max(
                    0,
                    Math.min(100, (quest.progress / Math.max(1, quest.target)) * 100)
                  );
                  const accent = QUEST_CATEGORY_ACCENT[quest.category];
                  return (
                    <div
                      key={quest.id}
                      data-testid={`hud-quest-${quest.category}`}
                      title={`${QUEST_CATEGORY_LABELS[quest.category]} · ${quest.description}`}
                      className={quest.completed ? 'opacity-60' : undefined}
                    >
                      <div className="flex items-center justify-between gap-1.5 leading-tight">
                        <span className="flex items-center gap-1 min-w-0">
                          <span
                            className="shrink-0 px-1 rounded-[2px] text-[9px] font-bold tracking-wide"
                            style={{ color: accent, backgroundColor: `${accent}1f` }}
                          >
                            {QUEST_CATEGORY_SHORT[quest.category]}
                          </span>
                          <span
                            className={`truncate text-[11px] font-semibold ${
                              quest.completed ? 'line-through text-[#7ca68e]' : 'text-[#e2f5ea]'
                            }`}
                          >
                            {quest.title}
                          </span>
                        </span>
                        <span
                          className={`shrink-0 font-mono-tabular text-[10px] ${
                            quest.completed ? 'text-[#6ee7b7]' : 'text-[#fde68a]'
                          }`}
                        >
                          {quest.completed ? '✓ Done' : `+${quest.rewardBiomass} Bio`}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <div className="relative h-1 flex-1 rounded-sm bg-[#16271f] overflow-hidden border border-[#2a4537]">
                          <div
                            className="absolute inset-y-0 left-0 rounded-sm"
                            style={{
                              width: `${quest.completed ? 100 : pct}%`,
                              backgroundColor: accent,
                            }}
                          />
                        </div>
                        <span className="shrink-0 font-mono-tabular text-[10px] text-[#8bb59b]">
                          {Math.min(quest.progress, quest.target)}/{quest.target}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Lineage affinity readout: what gates the evolution tiers */}
            <div
              className="mx-3 mb-2 pt-1.5 border-t border-[#1f3b2d] flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 text-[11px]"
              data-testid="hud-affinity"
              title={
                lineageMeta
                  ? `Affinity earned this run · Committed to the ${lineageMeta.label} lineage`
                  : 'Affinity earned this run · gates the evolution upgrade tiers'
              }
            >
              <span className="flex items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wider text-[#8bb59b] font-semibold">
                  Affinity
                </span>
                {lineageMeta && (
                  <span
                    data-testid="hud-lineage"
                    className="inline-flex items-center rounded-full border px-1.5 py-px text-[8px] font-bold uppercase tracking-[0.1em] leading-none"
                    style={{
                      color: lineageMeta.bright,
                      borderColor: `${lineageMeta.bright}66`,
                      backgroundColor: `${lineageMeta.bright}14`,
                    }}
                    title={`Committed to the ${lineageMeta.label} lineage`}
                  >
                    COMMITTED
                  </span>
                )}
              </span>
              <span className="ml-auto flex items-center gap-1 font-mono-tabular">
                {AFFINITY_META.map((affinity, index) => {
                  const committed = hud.lineage === affinity.key;
                  return (
                    <React.Fragment key={affinity.key}>
                      {index > 0 && (
                        <span className="text-[#4b755c]" aria-hidden="true">
                          ·
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-0.5 ${
                          committed ? 'font-bold' : ''
                        }`}
                        title={
                          committed
                            ? `Committed to the ${affinity.label} lineage`
                            : `${affinity.label} affinity`
                        }
                      >
                        {committed && (
                          <span
                            aria-hidden="true"
                            className="text-[8px] leading-none"
                            style={{ color: affinity.bright }}
                          >
                            ◆
                          </span>
                        )}
                        <span
                          style={{
                            color: committed ? affinity.bright : affinity.color,
                            textShadow: committed ? `0 0 10px ${affinity.bright}66` : undefined,
                          }}
                          data-testid={`hud-affinity-${affinity.key}`}
                        >
                          {affinity.short} {hud.affinity[affinity.key]}
                        </span>
                      </span>
                    </React.Fragment>
                  );
                })}
              </span>
            </div>
          </div>
        </div>

        {/* Top-Right Cluster: Score, Biome, Day, Brood, Utility Controls */}
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-[#09120e]/92 border border-[#86efac]/20 px-4 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] text-right">
            <div className="flex items-baseline justify-end gap-3">
              <span className="text-[11px] uppercase tracking-wider text-[#8bb59b] font-semibold">
                Score
              </span>
              <span
                className="font-mono-tabular text-2xl font-bold text-[#f0fdf4] leading-none"
                data-testid="hud-score"
              >
                {hud.score}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-end gap-2 text-xs text-[#b5d6c2]">
              <span>Day {hud.day}</span>
              <span aria-hidden="true">·</span>
              <span
                data-testid="hud-biome"
                className={
                  hud.layer === 'cavern'
                    ? 'text-[#67e8f9] font-semibold'
                    : hud.skyZone !== 'surface'
                      ? 'text-[#7dd3fc] font-semibold'
                      : undefined
                }
              >
                {hud.biomeName}
              </span>
              {hud.layer === 'surface' && hud.altitudeMeters >= 2 && (
                <span
                  data-testid="hud-altitude"
                  className="font-mono-tabular text-[11px] font-semibold text-[#bae6fd]"
                >
                  +{hud.altitudeMeters}m
                </span>
              )}
              {(hud.weatherKind !== 'clear' || hud.layer === 'cavern' || hud.skyZone !== 'surface') && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    data-testid="hud-weather"
                    className={
                      hud.layer === 'cavern'
                        ? hud.biomeId === 'thermal_abyss'
                          ? 'text-[#fb923c] font-medium'
                          : 'text-[#67e8f9] font-medium'
                        : hud.inOverhang
                          ? 'text-[#5eead4] font-medium'
                          : hud.weatherKind === 'acid_rain'
                            ? 'text-[#bef264] font-medium'
                            : hud.skyZone !== 'surface'
                              ? 'text-[#bae6fd] font-medium'
                              : 'text-[#99f6e4] font-medium'
                    }
                  >
                    {hud.weatherLabel}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-[#fca5a5]">Threat {hud.threatLevel}</span>
            </div>
            <div className="mt-1 flex items-center justify-end gap-2 text-xs text-[#7dd3fc] font-mono-tabular">
              <span
                data-testid="hud-brood"
                title={atBroodCap ? 'Swarm at capacity' : 'Active brood / maximum swarm'}
              >
                Brood {hud.hatchlingCount}
                {hud.droneCount > 0 ? ` (${hud.droneCount} Flying Drone)` : ''}
                {hud.eggCount > 0 ? ` +${hud.eggCount} Egg` : ''}
                {hud.unlimitedBrood ? (
                  ' · ∞'
                ) : (
                  <>
                    {' / '}
                    <span
                      data-testid="hud-brood-cap"
                      className={atBroodCap ? 'text-[#fbbf24] font-bold' : undefined}
                    >
                      {hud.maxBrood}
                    </span>
                  </>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#a3e635]" data-testid="hud-biomass">
                Biomass {hud.biomass}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#fde68a]" data-testid="hud-wood">
                Wood {hud.wood}
              </span>
              <span aria-hidden="true">·</span>
              <span>Slain {hud.kills}</span>
              <span aria-hidden="true">·</span>
              <span data-testid="hud-bestiary">
                Bestiary {hud.bestiaryCount}/{hud.bestiaryTotal}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap justify-end items-center gap-2 pointer-events-auto">
              {hud.viewMode === 'third' && (
                <div
                  className="inline-flex items-center rounded-md bg-[#0b1b22] border border-[#38bdf8]/35 overflow-hidden"
                  title="3rd-Person Zoom: Mouse Scroll, [ / ] or - / + (0 to reset)"
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-zoom-out-btn"
                    aria-label="Zoom out 3rd-person camera"
                    disabled={hud.thirdPersonZoom >= THIRD_PERSON_ZOOM_MAX - 0.01}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onZoomThirdPerson(0.28);
                    }}
                    className="px-2 py-1 text-xs font-bold text-[#7dd3fc] hover:bg-[#163440] disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    &minus;
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-zoom-reset-btn"
                    title={`Reset zoom to ${Math.round(THIRD_PERSON_ZOOM_DEFAULT * 100)}% [0]`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onResetThirdPersonZoom();
                    }}
                    className="px-2 py-1 text-[11px] font-mono-tabular font-semibold text-[#bae6fd] hover:bg-[#163440] border-x border-[#38bdf8]/25 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {hud.thirdPersonZoom.toFixed(1)}x
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-zoom-in-btn"
                    aria-label="Zoom in 3rd-person camera"
                    disabled={hud.thirdPersonZoom <= THIRD_PERSON_ZOOM_MIN + 0.01}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onZoomThirdPerson(-0.28);
                    }}
                    className="px-2 py-1 text-xs font-bold text-[#7dd3fc] hover:bg-[#163440] disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    +
                  </button>
                </div>
              )}

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-view-toggle-btn"
                title="Toggle 1st / 3rd Person Camera [V] · Scroll or - / + to Zoom"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleViewMode();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#0f2229] hover:bg-[#163440] border border-[#38bdf8]/35 text-xs font-semibold text-[#bae6fd] transition-colors cursor-pointer whitespace-nowrap"
              >
                {hud.viewMode === 'first' ? '1st-Person [V]' : '3rd-Person [V]'}
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-evolution-btn"
                title="Evolution & Character Editor [Tab / C]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenEvolution();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#11261d] hover:bg-[#19382b] border border-[#86efac]/30 text-xs font-semibold text-[#d1fae5] transition-colors cursor-pointer whitespace-nowrap"
              >
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-[#a3e635]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 3v18M6 7c3 2 9 2 12 0M6 17c3-2 9-2 12 0M8 12h8" />
                </svg>
                Evolution [Tab]
              </button>
            </div>
          </div>

          {/* Utility Icon Buttons */}
          <div className="flex flex-col gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Open Bestiary"
              title="Bestiary [G]"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenBestiary();
              }}
              className="w-9 h-9 rounded-lg bg-[#09120e]/92 hover:bg-[#13261d] border border-[#86efac]/25 flex items-center justify-center text-[#d1fae5] cursor-pointer transition-colors"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              title={hud.muted ? 'Unmute [M]' : 'Mute [M]'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 rounded-lg bg-[#09120e]/92 hover:bg-[#13261d] border border-[#86efac]/25 flex items-center justify-center text-[#d1fae5] cursor-pointer transition-colors"
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  <path d="M18.5 5.5a9 9 0 0 1 0 13" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game"
              title="Pause [P / Esc]"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="w-9 h-9 rounded-lg bg-[#09120e]/92 hover:bg-[#13261d] border border-[#86efac]/25 flex items-center justify-center text-[#d1fae5] cursor-pointer transition-colors"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart run"
              title="Restart [Shift+R]"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-9 h-9 rounded-lg bg-[#09120e]/92 hover:bg-[#13261d] border border-[#86efac]/25 flex items-center justify-center text-[#d1fae5] cursor-pointer transition-colors"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Top-Center Alerts: Quest Completion Toast + Boss Health Bar + Bestiary Unlock Banner */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none">
        {hud.questBanner && (
          <>
            <style>{`@keyframes hud-quest-pop {
              0% { opacity: 0; transform: translateY(-12px) scale(0.92); }
              60% { opacity: 1; }
              100% { opacity: 1; transform: translateY(0) scale(1); }
            }`}</style>
            <div
              key={hud.questBanner.seq}
              data-testid="hud-quest-banner"
              role="status"
              className="px-5 py-2 rounded-lg bg-[#101d10]/96 border border-[#a3e635]/60 shadow-[0_10px_28px_rgba(0,0,0,0.7)] text-center whitespace-nowrap"
              style={{ animation: 'hud-quest-pop 340ms ease-out both' }}
            >
              <div className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#a3e635]">
                Quest Complete
              </div>
              <div className="font-display text-sm font-bold text-[#f0fdf4]">
                {hud.questBanner.title}
                <span className="ml-2 font-mono-tabular text-[#fde68a]">
                  +{hud.questBanner.rewardBiomass} Bio
                </span>
              </div>
            </div>
          </>
        )}

        {hud.boss && (
          <div
            data-testid="hud-boss-bar"
            className="w-[320px] sm:w-[380px] rounded-lg bg-[#190910]/94 border border-[#f43f5e]/55 px-4 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
          >
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-display font-bold uppercase tracking-wider text-[#fda4af]">
                {hud.boss.name}
              </span>
              <span className="font-mono-tabular text-[#fecdd3]">
                {hud.boss.hp}/{hud.boss.maxHp}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-sm bg-[#2c0d18] overflow-hidden border border-[#881337]">
              <div
                className="h-full bg-[#f43f5e]"
                style={{ width: `${bossPct}%` }}
              />
            </div>
          </div>
        )}

        {recentUnlock && (
          <div
            role="status"
            className="px-4 py-2 rounded-lg bg-[#0c1a14]/94 border border-[#67e8f9]/45 text-xs text-[#e2f5ea] shadow-[0_8px_24px_rgba(0,0,0,0.45)] whitespace-nowrap"
          >
            <span className="text-[#67e8f9] font-semibold">Bestiary Unlocked:</span>{' '}
            <span className="font-bold">{recentUnlock.name}</span>
            <span className="mx-2 text-[#4b755c]" aria-hidden="true">·</span>
            <span className="text-[#9ec2ad]">Press G to inspect</span>
          </div>
        )}

        {hud.liveStream && (
          <div
            data-testid="hud-livestream"
            className={`w-[320px] sm:w-[378px] rounded-lg border px-3 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.65)] ${
              hud.liveStream.status === 'live'
                ? 'bg-[#1a0a14]/95 border-[#f472b6]/70'
                : 'bg-[#120c10]/95 border-[#9ca3af]/45'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-[0.16em]">
                <span
                  aria-hidden="true"
                  className={`inline-block h-2 w-2 rounded-full ${
                    hud.liveStream.status === 'live'
                      ? 'bg-[#ef4444] animate-pulse'
                      : hud.liveStream.status === 'lost'
                        ? 'bg-[#fbbf24]'
                        : 'bg-[#9ca3af]'
                  }`}
                />
                <span className={hud.liveStream.status === 'live' ? 'text-[#fecdd3]' : 'text-[#d1d5db]'}>
                  {hud.liveStream.status === 'live'
                    ? 'LIVE · JUNGLE CAM'
                    : hud.liveStream.status === 'lost'
                      ? 'SIGNAL LOST'
                      : hud.liveStream.clipOut
                        ? 'STREAM ENDED · CLIP OUT'
                        : 'STREAM ENDED'}
                </span>
              </span>
              <span data-testid="hud-live-viewers" className="font-mono-tabular text-[11px] font-bold text-[#fda4af]">
                👁 {hud.liveStream.viewers.toLocaleString('en-US')}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-semibold text-[#f5d0fe]">{hud.liveStream.title}</span>
              <span className="shrink-0 font-mono-tabular text-[10px] text-[#f9a8d4]">
                {hud.liveStream.status === 'live'
                  ? `${hud.liveStream.cameras} CAM${hud.liveStream.cameras === 1 ? '' : 'S'}`
                  : hud.liveStream.status === 'lost'
                    ? 'NO CAMERA'
                    : `PEAK ${hud.liveStream.peak.toLocaleString('en-US')}`}
              </span>
            </div>
            {hud.liveStream.chat.length > 0 && (
              <div
                data-testid="hud-live-chat"
                className="mt-1.5 space-y-0.5 border-t border-[#3a1526] pt-1.5 font-mono-tabular text-[10px] leading-tight text-[#fbcfe8]"
              >
                {hud.liveStream.chat.slice(-3).map((line, i) => (
                  <div key={`${i}-${line}`} className="truncate">
                    <span className="text-[#f472b6]/80">chat ›</span> {line}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom-Center Sinkhole / Tunnel Traversal Prompt */}
      {hud.inTunnel ? (
        <div
          data-testid="hud-tunnel-transit"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-[#08151d]/94 border border-[#22d3ee]/60 text-xs text-[#bae6fd] shadow-[0_8px_24px_rgba(0,0,0,0.55)] pointer-events-none whitespace-nowrap"
        >
          Crawling Through Rocky Tunnel...
        </div>
      ) : (
        hud.nearbySinkholeName && (
          <div
            data-testid="hud-sinkhole-prompt"
            className="fixed bottom-24 left-1/2 -translate-x-1/2 flex items-center gap-3 px-3.5 py-2 rounded-lg bg-[#08151d]/94 border border-[#22d3ee]/55 shadow-[0_8px_24px_rgba(0,0,0,0.55)] pointer-events-auto whitespace-nowrap"
          >
            <div className="text-xs">
              <span className="font-semibold text-[#67e8f9]">{hud.nearbySinkholeName}</span>
              {hud.nearbySinkholeDist !== null && (
                <span className="ml-2 font-mono-tabular text-[#9ec2ad]">
                  {hud.nearbySinkholeDist}m
                </span>
              )}
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-tunnel-enter-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onEnterTunnel();
              }}
              className="px-2.5 py-1 rounded bg-[#0e3240] hover:bg-[#15485c] border border-[#22d3ee]/65 text-xs font-semibold text-[#e0f2fe] cursor-pointer transition-colors"
            >
              {hud.layer === 'surface' ? 'Crawl Down [U]' : 'Climb Up [U]'}
            </button>
          </div>
        )
      )}

      {/* Bottom-Center Site-501 Archive Terminal Prompt (above the ability bar, clear of centre prompts) */}
      {hud.nearbyLogId && (
        <div
          data-testid="hud-log-prompt"
          role="status"
          className="fixed bottom-36 left-1/2 -translate-x-1/2 pointer-events-none flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-[#0c1712]/94 border border-[#fbbf24]/45 shadow-[0_10px_28px_rgba(0,0,0,0.55)] whitespace-nowrap"
        >
          <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-[#fbbf24] text-[#1c1403] font-mono-tabular text-[11px] font-bold leading-none shadow-[0_0_10px_rgba(251,191,36,0.35)]">
            J
          </span>
          <span className="text-xs font-semibold text-[#f0fdf4]">
            <span className="font-display text-[11px] font-bold tracking-[0.2em] text-[#fbbf24]">
              READ LOG
            </span>
            {' · '}
            <span data-testid="hud-log-title">{hud.nearbyLogTitle ?? 'Lab Terminal'}</span>
          </span>
        </div>
      )}

      {/* Bottom Row: Ability Slots (Left) & Minimap Radar (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left Ability Slots */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#09120e]/92 border border-[#86efac]/20 p-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)] pointer-events-auto">
          <div className="px-2.5 py-1.5 rounded bg-[#11231b] border border-[#284a39]">
            <div className="text-[11px] font-mono-tabular text-[#67e8f9]">LMB</div>
            <div className="text-xs font-semibold text-[#eef5f0]">Claw Slash</div>
          </div>

          <div className="px-2.5 py-1.5 rounded bg-[#11231b] border border-[#284a39]">
            <div className="text-[11px] font-mono-tabular text-[#fb923c]">RMB / T</div>
            <div className="text-xs font-semibold text-[#eef5f0]">Thermal Cone</div>
          </div>

          <div className="px-2.5 py-1.5 rounded bg-[#11231b] border border-[#284a39]">
            <div className="text-[11px] font-mono-tabular text-[#a3e635]">Shift / Spc</div>
            <div className="text-xs font-semibold text-[#eef5f0]">Climb / Jump</div>
          </div>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-acid-spit-btn"
            disabled={acidLock !== null}
            title={acidLock ?? undefined}
            onClick={(e) => {
              e.currentTarget.blur();
              onAcidSpit();
            }}
            className={`text-left px-2.5 py-1.5 rounded border transition-colors ${
              acidLock !== null
                ? 'bg-[#0c1711]/85 border-[#24382c]/70 opacity-35 cursor-not-allowed'
                : hud.acidSpitReady
                  ? 'bg-[#1c2b10] hover:bg-[#273d16] border-[#a3e635]/60 cursor-pointer'
                  : 'bg-[#11231b]/70 border-[#284a39]/60 opacity-65 cursor-pointer'
            }`}
          >
            <div className="text-[11px] font-mono-tabular text-[#a3e635]">
              {acidLock !== null
                ? 'X · Locked'
                : hud.acidSpitReady
                  ? 'X · Mouth'
                  : `X · ${Math.round(hud.acidSpitCooldownRatio * 100)}%`}
            </div>
            <div className="text-xs font-semibold text-[#eef5f0]">Acid Spit</div>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-brood-egg-btn"
            disabled={layEggsLock !== null}
            title={layEggsLock ?? undefined}
            onClick={(e) => {
              e.currentTarget.blur();
              onLayBroodEgg();
            }}
            className={`text-left px-2.5 py-1.5 rounded border transition-colors ${
              layEggsLock !== null
                ? 'bg-[#0c1711]/85 border-[#24382c]/70 opacity-35 cursor-not-allowed'
                : hud.isLayingEgg
                  ? 'bg-[#123846] border-[#67e8f9] cursor-pointer'
                  : hud.eggReady
                    ? 'bg-[#0e2a36] hover:bg-[#143b4c] border-[#38bdf8]/50 cursor-pointer'
                    : 'bg-[#11231b]/70 border-[#284a39]/60 opacity-65 cursor-pointer'
            }`}
          >
            <div className="text-[11px] font-mono-tabular text-[#7dd3fc]">
              {layEggsLock !== null
                ? 'E · Locked'
                : hud.isLayingEgg
                  ? hud.sacTransferStage === 'birthing'
                    ? hud.sacTransferProgress >= 0.65
                      ? 'E · Dropping Egg...'
                      : 'E · Sac 2 (15s)...'
                    : hud.birthingSacEnabled
                      ? 'E · Canal (15s)...'
                      : 'E · Laying...'
                  : `E · -${EGG_HUNGER_COST} Food`}
            </div>
            <div className="text-xs font-semibold text-[#eef5f0]">
              {hud.birthingSacEnabled ? 'Sac Birth' : 'Brood Egg'}
            </div>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-drone-egg-btn"
            disabled={layEggsLock !== null}
            title={layEggsLock ?? undefined}
            onClick={(e) => {
              e.currentTarget.blur();
              onLayDroneEgg();
            }}
            className={`text-left px-2.5 py-1.5 rounded border transition-colors ${
              layEggsLock !== null
                ? 'bg-[#0c1711]/85 border-[#24382c]/70 opacity-35 cursor-not-allowed'
                : hud.isLayingEgg
                  ? 'bg-[#123846] border-[#67e8f9] cursor-pointer'
                  : hud.droneEggReady
                    ? 'bg-[#142e2a] hover:bg-[#1a3e38] border-[#5eead4]/55 cursor-pointer'
                    : 'bg-[#11231b]/70 border-[#284a39]/60 opacity-65 cursor-pointer'
            }`}
          >
            <div className="text-[11px] font-mono-tabular text-[#5eead4]">
              {layEggsLock !== null
                ? 'F · Locked'
                : hud.isLayingEgg
                  ? hud.sacTransferStage === 'birthing'
                    ? hud.sacTransferProgress >= 0.65
                      ? 'F · Dropping Egg...'
                      : 'F · Sac 2 (15s)...'
                    : hud.birthingSacEnabled
                      ? 'F · Canal (15s)...'
                      : 'F · Laying...'
                  : `F · -${DRONE_EGG_HUNGER_COST} Food`}
            </div>
            <div className="text-xs font-semibold text-[#eef5f0]">
              {hud.birthingSacEnabled ? 'Drone Birth' : 'Flying Drone'}
            </div>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-roar-btn"
            disabled={roarLock !== null}
            title={roarLock ?? undefined}
            onClick={(e) => {
              e.currentTarget.blur();
              onRoar();
            }}
            className={`text-left px-2.5 py-1.5 rounded border transition-colors ${
              roarLock !== null
                ? 'bg-[#0c1711]/85 border-[#24382c]/70 opacity-35 cursor-not-allowed'
                : hud.roarReady
                  ? 'bg-[#251f10] hover:bg-[#332a14] border-[#fde047]/55 cursor-pointer'
                  : 'bg-[#11231b]/70 border-[#284a39]/60 opacity-65 cursor-pointer'
            }`}
          >
            <div className="text-[11px] font-mono-tabular text-[#fde047]">
              {roarLock !== null
                ? 'R · Locked'
                : hud.roarReady
                  ? hud.layer === 'cavern'
                    ? 'R · Sonar'
                    : 'R · Acoustic'
                  : `R · ${Math.round(hud.roarCooldownRatio * 100)}%`}
            </div>
            <div className="text-xs font-semibold text-[#eef5f0]">
              {hud.layer === 'cavern' ? 'Echo Sonar' : 'Roar Call'}
            </div>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-build-nest-btn"
            disabled={buildNestLock !== null}
            title={buildNestLock ?? undefined}
            onClick={(e) => {
              e.currentTarget.blur();
              onBuildNest();
            }}
            className={`text-left px-2.5 py-1.5 rounded border transition-colors ${
              buildNestLock !== null
                ? 'bg-[#0c1711]/85 border-[#24382c]/70 opacity-35 cursor-not-allowed'
                : hud.nestBuildMode
                  ? 'bg-[#133b35] border-[#5eead4] cursor-pointer'
                  : 'bg-[#112622] hover:bg-[#17352f] border-[#5eead4]/45 cursor-pointer'
            }`}
          >
            <div className="text-[11px] font-mono-tabular text-[#5eead4]">
              {buildNestLock !== null
                ? 'B · Locked'
                : hud.nestBuildMode
                  ? 'B · Placing...'
                  : 'B · Scout'}
            </div>
            <div className="text-xs font-semibold text-[#eef5f0]">
              {hud.nestBuilt ? 'Move Nest' : 'Build Nest'}
            </div>
          </button>

          {hud.nestBuilt && hud.nestReinforcement < 3 && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-reinforce-nest-btn"
              disabled={buildNestLock !== null}
              title={buildNestLock ?? undefined}
              onClick={(e) => {
                e.currentTarget.blur();
                onReinforceNest();
              }}
              className={`text-left px-2.5 py-1.5 rounded border transition-colors ${
                buildNestLock !== null
                  ? 'bg-[#0c1711]/85 border-[#24382c]/70 opacity-35 cursor-not-allowed'
                  : hud.wood >= NEST_REINFORCE_WOOD_COST
                    ? 'bg-[#262011] hover:bg-[#352c16] border-[#fde68a]/55 cursor-pointer'
                    : 'bg-[#11231b]/70 border-[#284a39]/60 opacity-65 cursor-pointer'
              }`}
            >
              <div className="text-[11px] font-mono-tabular text-[#fde68a]">
                {buildNestLock !== null ? 'H · Locked' : `H · ${NEST_REINFORCE_WOOD_COST} Wood`}
              </div>
              <div className="text-xs font-semibold text-[#eef5f0]">Reinforce</div>
            </button>
          )}

          {leapUnlocked && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-leap-btn"
              disabled={leapLock !== null}
              title={leapLock ?? undefined}
              onClick={(e) => {
                e.currentTarget.blur();
                onLeap();
              }}
              className={`text-left px-2.5 py-1.5 rounded border transition-colors ${
                leapLock !== null
                  ? 'bg-[#0c1711]/85 border-[#24382c]/70 opacity-35 cursor-not-allowed'
                  : hud.leapReady
                    ? 'bg-[#15243b] hover:bg-[#1c3252] border-[#93c5fd]/55 cursor-pointer'
                    : 'bg-[#11231b]/70 border-[#284a39]/60 opacity-65 cursor-pointer'
              }`}
            >
              <div className="text-[11px] font-mono-tabular text-[#93c5fd]">
                {leapLock !== null
                  ? 'Q · Locked'
                  : hud.leapReady
                    ? 'Q · Pounce'
                    : `Q · ${Math.round(hud.leapCooldownRatio * 100)}%`}
              </div>
              <div className="text-xs font-semibold text-[#eef5f0]">Glacier Leap</div>
            </button>
          )}
        </div>

        {/* Bottom-Right Minimap Radar */}
        <div className="flex flex-col items-center gap-1 rounded-xl bg-[#09120e]/92 border border-[#86efac]/20 p-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
          <canvas
            ref={minimapRef}
            width={118}
            height={118}
            className="w-[118px] h-[118px] rounded-full block"
            aria-label="Jungle radar minimap"
          />
          <div className="text-[10px] text-[#8cb59d] font-mono-tabular">
            <span className="text-[#5eead4]">Nest</span>
            <span className="mx-1" aria-hidden="true">·</span>
            <span className="text-[#22d3ee]">Cave</span>
            <span className="mx-1" aria-hidden="true">·</span>
            <span className="text-[#7dd3fc]">Sky</span>
            <span className="mx-1" aria-hidden="true">·</span>
            <span>Food</span>
            <span className="mx-1" aria-hidden="true">·</span>
            <span className="text-[#bae6fd]">Brood</span>
            <span className="mx-1" aria-hidden="true">·</span>
            <span className="text-[#f87171]">Foe</span>
          </div>
        </div>
      </div>
    </div>
  );
};
