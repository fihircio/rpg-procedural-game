import React from 'react';
import { GamePhase, RunSummary } from '../game/types';
import { ARCHIVE_TOTAL, ascensionEpilogue } from '../game/story';

interface StatusModalProps {
  phase: GamePhase;
  seed: number;
  summary: RunSummary | null;
  archiveRead: string[];
  onResume: () => void;
  onRestart: () => void;
  onNewSeed: () => void;
  onTitle: () => void;
  onOpenBestiary: () => void;
  onOpenEvolution: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  phase,
  seed,
  summary,
  archiveRead,
  onResume,
  onRestart,
  onNewSeed,
  onTitle,
  onOpenBestiary,
  onOpenEvolution,
}) => {
  if (phase !== 'paused' && phase !== 'gameover' && phase !== 'victory') return null;

  const isVictory = phase === 'victory';
  const isGameOver = phase === 'gameover';
  const showSummary = (isGameOver || isVictory) && Boolean(summary);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-6 bg-[#040a07]/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-heading"
    >
      <div className="w-full max-w-md rounded-xl bg-[#0c1813] border border-[#86efac]/25 p-7 shadow-[0_20px_60px_rgba(0,0,0,0.7)]">
        <div className="text-xs font-mono-tabular text-[#8bb59b] mb-1">
          Seed {seed}
        </div>
        <h2
          id="modal-heading"
          className="font-display text-3xl font-extrabold text-[#f0fdf4] tracking-tight mb-2"
        >
          {isVictory ? 'Ascension' : isGameOver ? 'Matriarch Fallen' : 'Hunt Paused'}
        </h2>
        <p className="text-sm text-[#a6cab4] mb-6">
          {isVictory && summary
            ? `Every trial complete — ${summary.questsCompleted} quests done across ${summary.biomesDiscovered} biomes in ${summary.elapsedSec}s.`
            : isGameOver && summary
              ? `Defeated by ${summary.causeOfDeath} in ${summary.biomeName} as a ${summary.lifeStage}.`
              : 'Take a breath beneath the canopy before resuming the hunt.'}
        </p>

        {isVictory && (
          <div className="mb-6 border-l-2 border-[#67e8f9]/50 pl-3">
            <p className="text-[13px] leading-relaxed text-[#c6dfd0]">
              {ascensionEpilogue(archiveRead)}
            </p>
            <div className="mt-1.5 text-[11px] font-mono-tabular text-[#8bb59b]">
              Archive {archiveRead.length}/{ARCHIVE_TOTAL} logs recovered
            </div>
          </div>
        )}

        {showSummary && summary && (
          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="rounded-lg bg-[#11231b] border border-[#264736] p-3">
              <div className="text-[11px] text-[#8bb59b] mb-1">Score</div>
              <div className="font-mono-tabular text-xl font-bold text-[#f0fdf4]">
                {summary.score}
              </div>
              <div className="font-mono-tabular text-[11px] text-[#67e8f9] mt-0.5">
                Best {summary.bestScore}
              </div>
            </div>

            <div className="rounded-lg bg-[#11231b] border border-[#264736] p-3">
              <div className="text-[11px] text-[#8bb59b] mb-1">Survived</div>
              <div className="font-mono-tabular text-xl font-bold text-[#f0fdf4]">
                Day {summary.day}
              </div>
              <div className="font-mono-tabular text-[11px] text-[#9ec2ad] mt-0.5">
                {summary.elapsedSec}s
              </div>
            </div>

            <div className="rounded-lg bg-[#11231b] border border-[#264736] p-3">
              <div className="text-[11px] text-[#8bb59b] mb-1">Hunt</div>
              <div className="font-mono-tabular text-xl font-bold text-[#f0fdf4]">
                {summary.kills} Slain
              </div>
              <div className="font-mono-tabular text-[11px] text-[#7dd3fc] mt-0.5">
                {summary.hatchlingsHatched} Hatched
              </div>
            </div>
          </div>
        )}

        {showSummary && summary && summary.formChain.length > 0 && (
          <div className="mb-5 -mt-2 text-[11px] text-[#9ec2ad] font-mono-tabular">
            <span className="text-[#8bb59b]">Evolved: </span>
            {summary.formChain.join(' → ')}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {!isGameOver ? (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="flex-1 px-5 py-2.5 rounded-lg bg-[#22d3ee] hover:bg-[#67e8f9] text-[#051519] font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              {isVictory ? 'Keep Playing' : 'Resume'}
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="flex-1 px-5 py-2.5 rounded-lg bg-[#22d3ee] hover:bg-[#67e8f9] text-[#051519] font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Play Again
            </button>
          )}

          {!isGameOver && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="px-4 py-2.5 rounded-lg bg-[#142920] hover:bg-[#1c382c] text-[#e2f5ea] border border-[#2d5742] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Restart
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onNewSeed();
            }}
            className="px-4 py-2.5 rounded-lg bg-[#142920] hover:bg-[#1c382c] text-[#e2f5ea] border border-[#2d5742] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            New Seed
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenBestiary();
            }}
            className="px-4 py-2.5 rounded-lg bg-[#142920] hover:bg-[#1c382c] text-[#e2f5ea] border border-[#2d5742] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            Bestiary
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenEvolution();
            }}
            className="px-4 py-2.5 rounded-lg bg-[#142920] hover:bg-[#1c382c] text-[#e2f5ea] border border-[#2d5742] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            Evolution
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            className="px-4 py-2.5 rounded-lg bg-transparent hover:bg-[#142920] text-[#9ec2ad] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};
