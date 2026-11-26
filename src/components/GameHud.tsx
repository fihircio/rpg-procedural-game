import React from 'react';
import { BestiaryEntry } from '../game/bestiary';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  recentUnlock: BestiaryEntry | null;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onOpenBestiary: () => void;
  onOpenEvolution: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  minimapRef,
  recentUnlock,
  onToggleMute,
  onTogglePause,
  onRestart,
  onOpenBestiary,
  onOpenEvolution,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / hud.maxHp) * 100));
  const hungerPct = Math.max(0, Math.min(100, (hud.hunger / hud.maxHunger) * 100));
  const thermalPct = Math.max(0, Math.min(100, (hud.thermal / hud.maxThermal) * 100));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none p-4 md:p-5 flex flex-col justify-between">
      {/* Top Row: Vitality/Resources (Left) & Progression/Utilities (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Cluster: HP, Hunger, Thermal */}
        <div className="w-[260px] rounded-lg bg-[#09120e]/88 border border-[#86efac]/20 p-3 shadow-[0_8px_24px_rgba(0,0,0,0.45)] space-y-2.5">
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

        {/* Top-Right Cluster: Score, Biome, Day, Brood, Utility Controls */}
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-[#09120e]/88 border border-[#86efac]/20 px-4 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] text-right">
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
              <span>{hud.biomeName}</span>
              {hud.weatherKind !== 'clear' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    data-testid="hud-weather"
                    className={
                      hud.weatherKind === 'acid_rain'
                        ? 'text-[#bef264] font-medium'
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
              <span data-testid="hud-brood">
                Hatchlings {hud.hatchlingCount}
                {hud.eggCount > 0 ? ` (+${hud.eggCount} Egg)` : ''} / {hud.maxBrood}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#a3e635]" data-testid="hud-biomass">
                Biomass {hud.biomass}
              </span>
              <span aria-hidden="true">·</span>
              <span>Slain {hud.kills}</span>
              <span aria-hidden="true">·</span>
              <span data-testid="hud-bestiary">
                Bestiary {hud.bestiaryCount}/{hud.bestiaryTotal}
              </span>
            </div>
            <div className="mt-2 flex justify-end pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-evolution-btn"
                title="Evolution & Character Editor [V]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenEvolution();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#11261d] hover:bg-[#19382b] border border-[#86efac]/30 text-xs font-semibold text-[#d1fae5] transition-colors cursor-pointer whitespace-nowrap"
              >
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-[#a3e635]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 3v18M6 7c3 2 9 2 12 0M6 17c3-2 9-2 12 0M8 12h8" />
                </svg>
                Evolution
              </button>
            </div>
          </div>

          {/* Utility Icon Buttons */}
          <div className="flex flex-col gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Open Bestiary"
              title="Bestiary [B]"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenBestiary();
              }}
              className="w-9 h-9 rounded-lg bg-[#09120e]/88 hover:bg-[#13261d] border border-[#86efac]/25 flex items-center justify-center text-[#d1fae5] cursor-pointer transition-colors"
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
              className="w-9 h-9 rounded-lg bg-[#09120e]/88 hover:bg-[#13261d] border border-[#86efac]/25 flex items-center justify-center text-[#d1fae5] cursor-pointer transition-colors"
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
              className="w-9 h-9 rounded-lg bg-[#09120e]/88 hover:bg-[#13261d] border border-[#86efac]/25 flex items-center justify-center text-[#d1fae5] cursor-pointer transition-colors"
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
              title="Restart [R]"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-9 h-9 rounded-lg bg-[#09120e]/88 hover:bg-[#13261d] border border-[#86efac]/25 flex items-center justify-center text-[#d1fae5] cursor-pointer transition-colors"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {recentUnlock && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-[#0c1a14]/92 border border-[#67e8f9]/45 text-xs text-[#e2f5ea] shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
        >
          <span className="text-[#67e8f9] font-semibold">Bestiary Unlocked:</span>{' '}
          <span className="font-bold">{recentUnlock.name}</span>
          <span className="mx-2 text-[#4b755c]" aria-hidden="true">·</span>
          <span className="text-[#9ec2ad]">Press B to inspect</span>
        </div>
      )}

      {/* Bottom Row: Ability Slots (Left) & Minimap Radar (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left Ability Slots */}
        <div className="flex items-center gap-2 rounded-lg bg-[#09120e]/88 border border-[#86efac]/20 p-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
          <div className="px-2.5 py-1.5 rounded bg-[#11231b] border border-[#284a39]">
            <div className="text-[11px] font-mono-tabular text-[#67e8f9]">LMB / Space</div>
            <div className="text-xs font-semibold text-[#eef5f0]">Claw Slash</div>
          </div>

          <div className="px-2.5 py-1.5 rounded bg-[#11231b] border border-[#284a39]">
            <div className="text-[11px] font-mono-tabular text-[#fb923c]">RMB / Shift</div>
            <div className="text-xs font-semibold text-[#eef5f0]">Thermal Cone</div>
          </div>

          <div
            className={`px-2.5 py-1.5 rounded border ${
              hud.eggReady
                ? 'bg-[#0e2a36] border-[#38bdf8]/50'
                : 'bg-[#11231b]/70 border-[#284a39]/60 opacity-65'
            }`}
          >
            <div className="text-[11px] font-mono-tabular text-[#7dd3fc]">
              E / F · -22 Food
            </div>
            <div className="text-xs font-semibold text-[#eef5f0]">Lay Brood Egg</div>
          </div>
        </div>

        {/* Bottom-Right Minimap Radar */}
        <div className="flex flex-col items-center gap-1 rounded-xl bg-[#09120e]/88 border border-[#86efac]/20 p-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
          <canvas
            ref={minimapRef}
            width={118}
            height={118}
            className="w-[118px] h-[118px] rounded-full block"
            aria-label="Jungle radar minimap"
          />
          <div className="text-[10px] text-[#8cb59d] font-mono-tabular">
            <span>Food</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="text-[#7dd3fc]">Brood</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="text-[#f87171]">Foe</span>
          </div>
        </div>
      </div>
    </div>
  );
};
