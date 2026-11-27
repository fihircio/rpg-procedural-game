import React, { useEffect, useRef, useState } from 'react';
import {
  APPEARANCE_PRESETS,
  CharacterAppearance,
  CharacterFeatures,
  ClawStyle,
  computeBroodStats,
  computeMatriarchStats,
  CrestStyle,
  EVOLUTION_UPGRADES,
  EvolutionState,
  EvolutionUpgradeId,
  getEvolvedFormName,
  getUpgradeCost,
  resolveEvolvedForm,
} from '../game/evolution';
import { renderCharacterPreview } from '../game/renderer';
import { EvolvedForm } from '../game/types';

export type EvolutionTab = 'upgrades' | 'editor';

interface EvolutionModalProps {
  evolution: EvolutionState;
  biomass: number;
  appearance: CharacterAppearance;
  initialTab?: EvolutionTab;
  inActiveRun: boolean;
  onUpgrade: (id: EvolutionUpgradeId) => void;
  onSelectForm: (form: EvolvedForm) => void;
  onChangeAppearance: (next: CharacterAppearance) => void;
  onResetAppearance: () => void;
  onClose: () => void;
}

const CREST_OPTIONS: { id: CrestStyle; label: string }[] = [
  { id: 'swept', label: 'Swept' },
  { id: 'crown', label: 'Crown' },
  { id: 'razor', label: 'Razor' },
  { id: 'spire', label: 'Spires' },
];

const CLAW_OPTIONS: { id: ClawStyle; label: string }[] = [
  { id: 'triple', label: 'Talons' },
  { id: 'scythe', label: 'Scythes' },
  { id: 'crusher', label: 'Crushers' },
];

const FEATURE_OPTIONS: { key: keyof CharacterFeatures; label: string }[] = [
  { key: 'dorsalSpines', label: 'Dorsal Spines' },
  { key: 'thermalSac', label: 'Glowing Thermal Sac' },
  { key: 'chitinPlates', label: 'Heavy Chitin Plates' },
  { key: 'tailBarb', label: 'Bladed Tail' },
  { key: 'shoulderPlates', label: 'Shoulder Plates' },
  { key: 'wingFins', label: 'Glider Wing Fins' },
  { key: 'mandibles', label: 'Twin Mandibles' },
];

const APEX_FORM_OPTIONS: {
  form: EvolvedForm;
  label: string;
  branchKey: 'thermalBranch' | 'mobilityBranch' | 'broodBranch';
  accent: string;
}[] = [
  { form: 'pyre_maw', label: 'Pyre-Maw Ravager', branchKey: 'thermalBranch', accent: '#fb923c' },
  { form: 'stalker_arachnid', label: 'Stalker-Arachnid', branchKey: 'mobilityBranch', accent: '#c084fc' },
  { form: 'brood_matriarch', label: 'Brood Matriarch', branchKey: 'broodBranch', accent: '#a3e635' },
];

export const EvolutionModal: React.FC<EvolutionModalProps> = ({
  evolution,
  biomass,
  appearance,
  initialTab = 'upgrades',
  inActiveRun,
  onUpgrade,
  onSelectForm,
  onChangeAppearance,
  onResetAppearance,
  onClose,
}) => {
  const [tab, setTab] = useState<EvolutionTab>(initialTab);
  const previewRef = useRef<HTMLCanvasElement | null>(null);

  const broodStats = computeBroodStats(evolution);
  const matStats = computeMatriarchStats(evolution, appearance);
  const activeForm = resolveEvolvedForm(evolution);
  const hasAnyApex =
    evolution.thermalBranch >= 3 ||
    evolution.mobilityBranch >= 3 ||
    evolution.broodBranch >= 3;

  const branchUpgrades = EVOLUTION_UPGRADES.filter((u) => u.isBranchCore);
  const mutationUpgrades = EVOLUTION_UPGRADES.filter((u) => !u.isBranchCore);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let stopped = false;
    let timerId: number | null = null;
    const startMs = performance.now();

    const drawFrame = () => {
      if (stopped) return;
      const elapsed = (performance.now() - startMs) / 1000;
      renderCharacterPreview(ctx, canvas.width, canvas.height, elapsed, evolution, appearance);
      timerId = window.setTimeout(drawFrame, 130);
    };

    drawFrame();
    return () => {
      stopped = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [evolution, appearance]);

  const toggleFeature = (key: keyof CharacterFeatures) => {
    onChangeAppearance({
      ...appearance,
      features: {
        ...appearance.features,
        [key]: !appearance.features[key],
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 md:p-8 bg-[#040a07]/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="evolution-heading"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#0c1813] border border-[#86efac]/25 p-6 md:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#223e30]">
          <div>
            <h2
              id="evolution-heading"
              className="font-display text-2xl md:text-3xl font-extrabold text-[#f0fdf4] tracking-tight"
            >
              Evolution & Morphology
            </h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#8bb59b] font-mono-tabular mt-0.5">
              <span className="text-[#a3e635] font-semibold" data-testid="evolution-biomass">
                Biomass {biomass}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#67e8f9]" data-testid="evolution-active-form">
                {getEvolvedFormName(activeForm)}
              </span>
              <span aria-hidden="true">·</span>
              <span>Drone {broodStats.droneDamage} Dmg</span>
              <span aria-hidden="true">·</span>
              <span>Press V or Esc to Close</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#09120e] border border-[#223e30]" role="tablist" aria-label="Evolution sections">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'upgrades'}
                onClick={() => setTab('upgrades')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'upgrades'
                    ? 'bg-[#163126] text-[#f0fdf4]'
                    : 'text-[#8bb59b] hover:text-[#e2f5ea]'
                }`}
              >
                3-Branch Evolution
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'editor'}
                onClick={() => setTab('editor')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'editor'
                    ? 'bg-[#163126] text-[#f0fdf4]'
                    : 'text-[#8bb59b] hover:text-[#e2f5ea]'
                }`}
              >
                Character Editor
              </button>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-[#142920] hover:bg-[#1d3a2d] text-[#e2f5ea] border border-[#2d5742] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>

        {/* 2-Column Body: Live Creature Preview (Left) + Upgrades or Character Editor (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-6 pt-5 items-start">
          {/* Left Column: Live Creature Specimen Preview */}
          <div className="rounded-lg bg-[#09140f] border border-[#223e30] p-4 flex flex-col gap-3">
            <canvas
              ref={previewRef}
              width={236}
              height={236}
              className="w-full aspect-square rounded-md block"
              aria-label="Live character and hatchling preview"
            />
            <div className="space-y-1.5 text-xs font-mono-tabular text-[#a6cab4] pt-1 border-t border-[#1e372b]">
              <div className="flex justify-between">
                <span className="text-[#7ca68e]">Active Form</span>
                <span className="text-[#f0fdf4]">{getEvolvedFormName(activeForm)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7ca68e]">Brood / Drone</span>
                <span>{broodStats.dps} DPS / {broodStats.droneDamage} Dmg</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7ca68e]">Max Swarm</span>
                <span>{broodStats.maxBrood} Allies</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7ca68e]">Claw / Thermal</span>
                <span>{matStats.slashRangeTotal} / {matStats.thermalRangeTotal} px</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7ca68e]">Move Noise</span>
                <span>{matStats.silentMovement ? 'Silent' : `${Math.round(matStats.noiseMultiplier * 100)}%`}</span>
              </div>
            </div>
          </div>

          {/* Right Column */}
          {tab === 'upgrades' ? (
            <div className="flex flex-col gap-5">
              {!inActiveRun && (
                <div className="rounded-lg bg-[#10221a] border border-[#2b4f3d] px-4 py-3 text-xs text-[#b5d6c2]">
                  Start a hunt to forage berries, shatter crates, and defeat fauna for Biomass to unlock Tier 3 Apex Evolutions.
                </div>
              )}

              {/* Apex Form Selector (appears once any branch hits Tier 3) */}
              {hasAnyApex && (
                <div className="rounded-lg bg-[#10221a] border border-[#67e8f9]/35 p-3.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#67e8f9] mb-2">
                    Unlocked Apex Forms
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {APEX_FORM_OPTIONS.map((opt) => {
                      const unlocked = evolution[opt.branchKey] >= 3;
                      const isActive = activeForm === opt.form;
                      return (
                        <button
                          key={opt.form}
                          type="button"
                          disabled={!unlocked}
                          data-testid={`select-form-${opt.form}`}
                          onClick={() => onSelectForm(opt.form)}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${
                            !unlocked
                              ? 'bg-[#0b1712] border-[#1f362a] text-[#537462] cursor-not-allowed'
                              : isActive
                                ? 'bg-[#17362b] border-[#fde047] text-[#f0fdf4] cursor-pointer'
                                : 'bg-[#0e2019] hover:bg-[#152e24] border-[#2d5742] text-[#d2e7da] cursor-pointer'
                          }`}
                        >
                          {opt.label}
                          {isActive ? ' (Active)' : !unlocked ? ' (Tier 3)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3-Branch Core Lineages */}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#8bb59b] mb-2.5">
                  3-Branch Apex Lineages
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {branchUpgrades.map((def) => {
                    const level = evolution[def.id];
                    const cost = getUpgradeCost(def.id, level);
                    const isMaxed = cost === null;
                    const affordable = inActiveRun && cost !== null && biomass >= cost;

                    return (
                      <div
                        key={def.id}
                        className="rounded-lg bg-[#10241c] border border-[#2d5742] p-3.5 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#67e8f9]">
                            {def.category}
                          </div>
                          <h3 className="font-display text-sm font-bold text-[#f0fdf4] mt-0.5">
                            {def.name}
                          </h3>
                          <div className="flex items-center gap-1.5 mt-2">
                            {[1, 2, 3].map((pip) => (
                              <span
                                key={pip}
                                className={`h-1.5 flex-1 rounded-sm ${
                                  level >= pip ? 'bg-[#22d3ee]' : 'bg-[#1c382b]'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-[#a3e635] mt-1.5">
                            {def.formatStat(level)}
                          </div>
                          <p className="text-xs text-[#b5d6c2] leading-relaxed mt-1.5">
                            {def.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1e372b]">
                          <span className="font-mono-tabular text-[11px] text-[#a3e635]">
                            {isMaxed ? 'Apex Ready' : `${cost} Bio`}
                          </span>
                          <button
                            type="button"
                            disabled={!affordable || isMaxed}
                            data-testid={`evolve-${def.id}`}
                            onClick={() => onUpgrade(def.id)}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                              isMaxed
                                ? 'bg-[#142920] text-[#6d917c] cursor-default'
                                : affordable
                                  ? 'bg-[#22d3ee] hover:bg-[#67e8f9] text-[#051519] cursor-pointer'
                                  : 'bg-[#13251d] text-[#628471] cursor-not-allowed'
                            }`}
                          >
                            {isMaxed ? 'Tier 3' : 'Evolve'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tactical Sub-Mutations */}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#8bb59b] mb-2.5">
                  Tactical Mutations
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {mutationUpgrades.map((def) => {
                    const level = evolution[def.id];
                    const cost = getUpgradeCost(def.id, level);
                    const isMaxed = cost === null;
                    const affordable = inActiveRun && cost !== null && biomass >= cost;

                    return (
                      <div
                        key={def.id}
                        className="rounded-lg bg-[#0f1f18] border border-[#223e30] p-4 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="font-display text-base font-bold text-[#f0fdf4]">
                              {def.name}
                            </h3>
                            <span className="font-mono-tabular text-xs text-[#67e8f9] shrink-0">
                              Tier {level}/{def.maxLevel}
                            </span>
                          </div>
                          <div className="text-xs text-[#7ca68e] mt-0.5">
                            {def.category} · {def.formatStat(level)}
                          </div>
                          <p className="text-xs text-[#b5d6c2] leading-relaxed mt-2">
                            {def.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1e372b]">
                          <span className="font-mono-tabular text-xs text-[#a3e635]">
                            {isMaxed ? 'Fully Evolved' : `Cost ${cost} Biomass`}
                          </span>
                          <button
                            type="button"
                            disabled={!affordable || isMaxed}
                            data-testid={`evolve-${def.id}`}
                            onClick={() => onUpgrade(def.id)}
                            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                              isMaxed
                                ? 'bg-[#142920] text-[#6d917c] cursor-default'
                                : affordable
                                  ? 'bg-[#22d3ee] hover:bg-[#67e8f9] text-[#051519] cursor-pointer'
                                  : 'bg-[#13251d] text-[#628471] cursor-not-allowed'
                            }`}
                          >
                            {isMaxed ? 'Maxed' : 'Evolve'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {/* Torso & Abdomen Proportions Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block rounded-lg bg-[#0f1f18] border border-[#223e30] p-3.5">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-semibold text-[#e2f5ea]">Torso Length</span>
                    <span className="font-mono-tabular text-[#67e8f9]" data-testid="editor-torso-value">
                      {appearance.torsoLength.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="editor-torso-slider"
                    min={0.75}
                    max={1.55}
                    step={0.05}
                    value={appearance.torsoLength}
                    onChange={(e) =>
                      onChangeAppearance({
                        ...appearance,
                        torsoLength: parseFloat(e.target.value),
                      })
                    }
                    className="w-full accent-[#22d3ee] cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-[#7ca68e] mt-1">
                    <span>Compact</span>
                    <span>Multi-Segmented</span>
                  </div>
                </label>

                <label className="block rounded-lg bg-[#0f1f18] border border-[#223e30] p-3.5">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-semibold text-[#e2f5ea]">Abdomen Posture / Angle</span>
                    <span className="font-mono-tabular text-[#67e8f9]" data-testid="editor-posture-value">
                      {appearance.abdomenPosture >= 0 ? '+' : ''}
                      {appearance.abdomenPosture.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="editor-posture-slider"
                    min={-0.35}
                    max={0.35}
                    step={0.05}
                    value={appearance.abdomenPosture}
                    onChange={(e) =>
                      onChangeAppearance({
                        ...appearance,
                        abdomenPosture: parseFloat(e.target.value),
                      })
                    }
                    className="w-full accent-[#22d3ee] cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-[#7ca68e] mt-1">
                    <span>Low Stealth Stance</span>
                    <span>High Combat Stance</span>
                  </div>
                </label>

                <label className="block rounded-lg bg-[#0f1f18] border border-[#223e30] p-3.5">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-semibold text-[#e2f5ea]">Body Scale</span>
                    <span className="font-mono-tabular text-[#67e8f9]">
                      {appearance.bodyScale.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.85}
                    max={1.45}
                    step={0.05}
                    value={appearance.bodyScale}
                    onChange={(e) =>
                      onChangeAppearance({
                        ...appearance,
                        bodyScale: parseFloat(e.target.value),
                      })
                    }
                    className="w-full accent-[#22d3ee] cursor-pointer"
                  />
                </label>

                <label className="block rounded-lg bg-[#0f1f18] border border-[#223e30] p-3.5">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-semibold text-[#e2f5ea]">Tail Length</span>
                    <span className="font-mono-tabular text-[#67e8f9]">
                      {appearance.tailScale.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={1.5}
                    step={0.05}
                    value={appearance.tailScale}
                    onChange={(e) =>
                      onChangeAppearance({
                        ...appearance,
                        tailScale: parseFloat(e.target.value),
                      })
                    }
                    className="w-full accent-[#22d3ee] cursor-pointer"
                  />
                </label>
              </div>

              {/* Crest & Claw Morphology */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-[#8bb59b] mb-2">Crest Style</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CREST_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeAppearance({ ...appearance, crestStyle: opt.id })}
                        className={`px-3 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          appearance.crestStyle === opt.id
                            ? 'bg-[#152e23] border-[#67e8f9]/65 text-[#f0fdf4]'
                            : 'bg-[#0f1f18] border-[#203c2e] text-[#9ec2ad] hover:text-[#e2f5ea]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#8bb59b] mb-2">Claw Morphology</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CLAW_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeAppearance({ ...appearance, clawStyle: opt.id })}
                        className={`px-2.5 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          appearance.clawStyle === opt.id
                            ? 'bg-[#152e23] border-[#67e8f9]/65 text-[#f0fdf4]'
                            : 'bg-[#0f1f18] border-[#203c2e] text-[#9ec2ad] hover:text-[#e2f5ea]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Abdomen & Torso Anatomical Features */}
              <div>
                <div className="text-xs font-semibold text-[#8bb59b] mb-2">Abdomen & Torso Features</div>
                <div className="flex flex-wrap gap-2">
                  {FEATURE_OPTIONS.map((feat) => {
                    const active = appearance.features[feat.key];
                    return (
                      <button
                        key={feat.key}
                        type="button"
                        data-testid={`editor-feature-${feat.key}`}
                        aria-pressed={active}
                        onClick={() => toggleFeature(feat.key)}
                        className={`px-3.5 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#152e23] border-[#a3e635]/65 text-[#f0fdf4]'
                            : 'bg-[#0f1f18] border-[#203c2e] text-[#8bb59b] hover:text-[#e2f5ea]'
                        }`}
                      >
                        {active ? `✓ ${feat.label}` : feat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pigment Presets & Color Pickers */}
              <div className="flex flex-col gap-3 pt-2 border-t border-[#223e30]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#8bb59b]">Pigment Presets</span>
                  <button
                    type="button"
                    onClick={onResetAppearance}
                    className="text-xs font-semibold text-[#8bb59b] hover:text-[#f0fdf4] transition-colors cursor-pointer"
                  >
                    Reset Default
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {APPEARANCE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onChangeAppearance({
                          ...appearance,
                          carapaceColor: preset.carapaceColor,
                          accentColor: preset.accentColor,
                          glowColor: preset.glowColor,
                        })
                      }
                      className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#0f1f18] hover:bg-[#152e23] border border-[#223e30] text-xs text-[#d2e7da] cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <span
                        className="w-3 h-3 rounded-sm border border-black/40 shrink-0"
                        style={{ backgroundColor: preset.accentColor }}
                        aria-hidden="true"
                      />
                      {preset.name}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-3 pt-1">
                  <label className="flex items-center justify-between gap-2 rounded-md bg-[#0f1f18] border border-[#223e30] px-3 py-2 text-xs text-[#d2e7da] cursor-pointer">
                    <span>Carapace</span>
                    <input
                      type="color"
                      value={appearance.carapaceColor}
                      onChange={(e) =>
                        onChangeAppearance({ ...appearance, carapaceColor: e.target.value })
                      }
                      className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 rounded-md bg-[#0f1f18] border border-[#223e30] px-3 py-2 text-xs text-[#d2e7da] cursor-pointer">
                    <span>Crest</span>
                    <input
                      type="color"
                      value={appearance.accentColor}
                      onChange={(e) =>
                        onChangeAppearance({ ...appearance, accentColor: e.target.value })
                      }
                      className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 rounded-md bg-[#0f1f18] border border-[#223e30] px-3 py-2 text-xs text-[#d2e7da] cursor-pointer">
                    <span>Eyes & Glow</span>
                    <input
                      type="color"
                      value={appearance.glowColor}
                      onChange={(e) =>
                        onChangeAppearance({ ...appearance, glowColor: e.target.value })
                      }
                      className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
