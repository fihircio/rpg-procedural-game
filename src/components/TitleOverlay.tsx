import React from 'react';

interface TitleOverlayProps {
  seed: number;
  bestScore: number;
  onStart: () => void;
  onNewSeed: () => void;
  onOpenBestiary: () => void;
  onOpenCharacter: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  seed,
  bestScore,
  onStart,
  onNewSeed,
  onOpenBestiary,
  onOpenCharacter,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-12 pointer-events-none">
      {/* Calm dark canopy gradient scrim on left third for legibility */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(7, 15, 12, 0.88) 0%, rgba(7, 15, 12, 0.56) 44%, rgba(7, 15, 12, 0.08) 100%)',
        }}
      />

      {/* Left-third negative-space title lockup */}
      <div className="relative z-10 max-w-lg pt-6 md:pt-12 pointer-events-auto">
        <svg
          viewBox="0 0 420 118"
          className="w-full max-w-[400px] h-auto mb-5 drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
          role="img"
          aria-label="Xenogorgon: Glacial Matriarch"
        >
          {/* Bespoke spiked crest emblem */}
          <g transform="translate(8, 14)">
            <path
              d="M34 4 L12 22 L20 42 L6 52 L28 60 L34 80 L40 60 L62 52 L48 42 L56 22 Z"
              fill="#164e63"
              stroke="#67e8f9"
              strokeWidth="2.2"
            />
            <path d="M34 14 L25 38 L34 62 L43 38 Z" fill="#a5f3fc" />
            <circle cx="27" cy="36" r="2.6" fill="#facc15" />
            <circle cx="41" cy="36" r="2.6" fill="#facc15" />
          </g>

          <text
            x="84"
            y="58"
            fill="#f0fdf4"
            fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
            fontWeight="800"
            fontSize="44"
            letterSpacing="-1"
          >
            XENOGORGON
          </text>
          <line x1="86" y1="70" x2="395" y2="70" stroke="rgba(103, 232, 249, 0.42)" strokeWidth="1.5" />
          <text
            x="86"
            y="95"
            fill="#67e8f9"
            fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
            fontWeight="600"
            fontSize="18"
            letterSpacing="3.5"
          >
            GLACIAL MATRIARCH
          </text>
        </svg>

        <p className="text-[15px] leading-relaxed text-[#c6dfd0] max-w-md mb-7">
          Hunt across a procedural jungle canopy, sear armored foes with thermal breath, forage to
          sustain your hunger, and incubate brood hatchlings to swarm the wilds.
        </p>

        <div className="flex flex-wrap items-center gap-3 mb-5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="px-7 py-3 rounded-lg bg-[#22d3ee] hover:bg-[#67e8f9] text-[#051519] font-display font-bold text-base tracking-wide transition-colors cursor-pointer shadow-[0_6px_24px_rgba(34,211,238,0.28)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] whitespace-nowrap shrink-0"
          >
            Play
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onNewSeed();
            }}
            className="px-5 py-3 rounded-lg bg-[#11241c] hover:bg-[#193529] text-[#d9efe2] border border-[#2d5742] font-semibold text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] whitespace-nowrap shrink-0"
          >
            New Seed
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenBestiary();
            }}
            className="px-5 py-3 rounded-lg bg-[#11241c] hover:bg-[#193529] text-[#d9efe2] border border-[#2d5742] font-semibold text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] whitespace-nowrap shrink-0"
          >
            Bestiary
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCharacter();
            }}
            className="px-5 py-3 rounded-lg bg-[#11241c] hover:bg-[#193529] text-[#d9efe2] border border-[#2d5742] font-semibold text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] whitespace-nowrap shrink-0"
          >
            Character
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs text-[#8cb59d] font-mono-tabular">
          <span>World Seed {seed}</span>
          {bestScore > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>Best Score {bestScore}</span>
            </>
          )}
        </div>
      </div>

      {/* Flat borderless inline control hint along bottom safe margin */}
      <div className="relative z-10 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9ec2ad] tracking-wide">
        <span>WASD / Arrows Move</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>LMB / Space Claw Slash</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>RMB / Shift Thermal</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>E Brood / F Drone Egg</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>R Roar</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>Q Leap</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>B Build Nest</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>H Reinforce</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>N Larder</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>G Bestiary</span>
      </div>
    </div>
  );
};
