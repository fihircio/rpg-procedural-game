import React from 'react';

interface TitleOverlayProps {
  seed: number;
  bestScore: number;
  archiveRead: number;
  archiveTotal: number;
  onStart: () => void;
  onNewSeed: () => void;
  onOpenBestiary: () => void;
  onOpenCharacter: () => void;
  onOpenPrologue: () => void;
  onOpenArchive: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  seed,
  bestScore,
  archiveRead,
  archiveTotal,
  onStart,
  onNewSeed,
  onOpenBestiary,
  onOpenCharacter,
  onOpenPrologue,
  onOpenArchive,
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
        <div className="font-mono-tabular text-[10px] md:text-[11px] font-semibold uppercase tracking-[0.24em] leading-relaxed text-[#fbbf24] mb-3">
          SITE-501 · PROJECT DODO — CONTAINMENT FAILED
        </div>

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
          They came to bring back a dodo. Something older came out of the tank instead — and her
          last egg is loose in the jungle. Hunt, grow a brood, and take the ruins back.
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

          <button
            type="button"
            data-testid="title-prologue-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPrologue();
            }}
            className="px-5 py-3 rounded-lg bg-[#11241c] hover:bg-[#193529] text-[#d9efe2] border border-[#2d5742] font-semibold text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] whitespace-nowrap shrink-0"
          >
            Prologue
          </button>

          <button
            type="button"
            data-testid="title-archive-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenArchive();
            }}
            className="px-5 py-3 rounded-lg bg-[#11241c] hover:bg-[#193529] text-[#d9efe2] border border-[#2d5742] font-semibold text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#67e8f9] whitespace-nowrap shrink-0"
          >
            Archive {archiveRead}/{archiveTotal}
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
        <span>Mouse Look</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>WASD Move</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>Shift Sprint / Climb</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>Space Jump / Leap</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>LMB Claw · RMB Thermal · X Acid Spit</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>E/F Unlimited Brood &amp; Flying Drones</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>V 1st / 3rd View</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>Tab / C Editor</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>B Nest · R Roar · G Bestiary</span>
        <span className="text-[#4b755c]" aria-hidden="true">·</span>
        <span>J Read Log</span>
      </div>
    </div>
  );
};
