import React, { useEffect, useRef } from 'react';
import type { LifeChoiceView } from '../game/types';

interface EvolutionChoiceModalProps {
  lifeChoice: LifeChoiceView | null;
  onChoose: (id: string) => void;
}

/** Accent per stat line, cycled so each bullet reads as its own point. */
const STAT_DOT_COLORS = ['#fde047', '#86efac', '#67e8f9', '#fb923c', '#a78bfa'];

/** Number-row and numpad keys → option slot (0-based). Only 1..3 are ever used. */
const NUMBER_KEY_BY_CODE: Record<string, number> = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Numpad1: 0,
  Numpad2: 1,
  Numpad3: 2,
};

/**
 * The mandatory "pick your next form" screen. It appears at the three larval
 * choice points (facehugger, cocoon, nymph) and cannot be dismissed: the only
 * ways out are the Choose buttons, the 1/2/3 number keys, or Enter/Space on
 * the focused button. While a choice is pending the dialog swallows Escape and
 * the game's own hotkeys (P pause, R restart, G bestiary, Tab evolution...)
 * so nothing can act behind it; Tab still walks the Choose buttons.
 */
export const EvolutionChoiceModal: React.FC<EvolutionChoiceModalProps> = ({
  lifeChoice,
  onChoose,
}) => {
  const options = lifeChoice?.options ?? [];
  // Stable identity for the current choice so HUD ticks that hand us a fresh
  // view object do not yank focus back or re-run the mount animation.
  const choiceKey = lifeChoice ? `${lifeChoice.stage}|${options.map((o) => o.id).join(',')}` : '';
  const chooseRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const activeRef = useRef(false);
  const optionsRef = useRef(options);
  const onChooseRef = useRef(onChoose);

  activeRef.current = lifeChoice !== null;
  optionsRef.current = options;
  onChooseRef.current = onChoose;

  // Number-key shortcuts + a full keyboard lock while the choice waits. The
  // capture-phase listener on window runs before the game's own window key
  // handler, so the game never sees a key pressed over the dialog.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!activeRef.current) return;

      // Leave browser/OS chords (Ctrl+R, Ctrl+1, Alt+Tab...) alone.
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      if (event.key === 'Escape') {
        // No dismissal: swallow Escape so no pause menu can open over the choice.
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      // Tab walks the Choose buttons and Enter/Space activate the focused one.
      // Keep those native, but hide them from the game: it preventDefaults Space
      // while playing, which would otherwise cancel the button's click.
      if (
        event.key === 'Tab' ||
        event.key === 'Enter' ||
        event.key === ' ' ||
        event.code === 'Tab' ||
        event.code === 'Enter' ||
        event.code === 'Space'
      ) {
        event.stopPropagation();
        return;
      }

      const list = optionsRef.current;
      let slot = -1;
      if (event.key === '1' || event.key === '2' || event.key === '3') {
        slot = Number(event.key) - 1;
      } else {
        const byCode = NUMBER_KEY_BY_CODE[event.code];
        if (byCode !== undefined) slot = byCode;
      }
      if (slot >= 0 && slot <= 2 && slot < list.length) {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) onChooseRef.current(list[slot].id);
        return;
      }

      // Anything else is swallowed so a stray game hotkey (P pause, R restart,
      // G bestiary, C/Tab evolution, WASD movement...) cannot act behind the
      // choice. Function keys (reload, devtools) are left to the browser.
      if (!/^F\d{1,2}$/.test(event.key)) event.stopPropagation();
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  // Put focus on the first Choose button when the choice appears, and hand it
  // back when the choice is resolved, so Enter/Space and 1/2/3 both work
  // without reaching for the mouse.
  useEffect(() => {
    if (!choiceKey) return;
    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    chooseRefs.current[0]?.focus({ preventScroll: true });
    return () => {
      const previous = restoreFocusRef.current;
      if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [choiceKey]);

  if (!lifeChoice) return null;

  // Three cards sit side by side from md up; two sit side by side from sm up.
  // Narrow screens wrap/stack, and the order is always 1, 2, 3 across.
  const columnsClass =
    options.length >= 3
      ? 'md:grid-cols-3'
      : options.length === 2
        ? 'sm:grid-cols-2'
        : 'sm:grid-cols-1';

  return (
    <div
      className="evo-choice-backdrop-anim fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8 bg-[#040a07]/85"
      style={{ animation: 'evo-choice-fade 180ms ease-out both' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="evolution-choice-heading"
      aria-describedby="evolution-choice-subtitle"
      data-testid="evolution-choice-modal"
      data-stage={lifeChoice.stage}
    >
      <style>{`
        @keyframes evo-choice-fade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes evo-choice-card-in {
          from { opacity: 0; transform: translateY(12px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          .evo-choice-backdrop-anim { animation: none !important; }
          .evo-choice-card-anim { animation: none !important; }
        }
      `}</style>

      <div className="w-full max-w-4xl max-h-[94vh] overflow-y-auto rounded-xl bg-[#0c1813] border border-[#86efac]/25 p-5 md:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Heading: small letterspaced eyebrow, big title, muted subtitle */}
        <div className="text-center">
          <div className="flex items-center justify-center gap-2.5 text-[11px] font-mono-tabular font-semibold tracking-[0.34em] text-[#86efac]">
            <span aria-hidden="true" className="h-px w-7 bg-[#86efac]/40" />
            <span>EVOLUTION</span>
            <span aria-hidden="true" className="h-px w-7 bg-[#86efac]/40" />
          </div>
          <h2
            id="evolution-choice-heading"
            data-testid="evolution-choice-heading"
            className="mt-2 font-display text-2xl md:text-4xl font-extrabold tracking-tight text-[#f0fdf4]"
          >
            {lifeChoice.title}
          </h2>
          <p
            id="evolution-choice-subtitle"
            data-testid="evolution-choice-subtitle"
            className="mx-auto mt-2 max-w-2xl text-sm md:text-[15px] leading-relaxed text-[#a6cab4]"
          >
            {lifeChoice.subtitle}
          </p>
        </div>

        {/* Option cards */}
        <div
          className={`mt-6 grid grid-cols-1 gap-4 ${columnsClass}`}
          role="group"
          aria-label="Evolution choices"
          data-testid="evolution-choice-options"
        >
          {options.map((option, index) => {
            const recommended = option.recommended;
            return (
              <div
                key={option.id}
                data-testid={`evolution-choice-card-${option.id}`}
                data-option-id={option.id}
                className={`evo-choice-card-anim relative flex flex-col rounded-xl bg-[#0f1f18] border p-4 md:p-5 transition-all duration-200 ease-out hover:-translate-y-1 ${
                  recommended
                    ? 'border-[#fde047]/45 hover:border-[#fde047] hover:shadow-[0_16px_40px_rgba(253,224,71,0.14)]'
                    : 'border-[#264736] hover:border-[#67e8f9]/75 hover:shadow-[0_16px_40px_rgba(34,211,238,0.12)]'
                }`}
                style={{
                  animation: 'evo-choice-card-in 280ms cubic-bezier(0.22, 1, 0.36, 1) backwards',
                  animationDelay: `${index * 70}ms`,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-xl md:text-2xl font-bold leading-tight tracking-tight text-[#f0fdf4]">
                    {option.name}
                  </h3>
                  <kbd
                    aria-hidden="true"
                    title={`Press ${index + 1} to choose ${option.name}`}
                    className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md border border-[#2d5742] bg-[#09120e] px-1.5 font-mono-tabular text-[11px] font-bold text-[#9ec2ad]"
                  >
                    {index + 1}
                  </kbd>
                </div>

                {recommended && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      data-testid={`evolution-choice-recommended-${option.id}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[#fde047]/50 bg-[#fde047]/10 px-2 py-0.5 text-[10px] font-bold tracking-[0.14em] text-[#fde047]"
                    >
                      <span aria-hidden="true">◆</span>
                      RECOMMENDED
                    </span>
                    <span className="text-[11px] leading-tight text-[#c9bd86]">
                      your play leans this way
                    </span>
                  </div>
                )}

                <p
                  className="mt-2.5 text-sm leading-relaxed text-[#a6cab4] line-clamp-2"
                  title={option.blurb}
                >
                  {option.blurb}
                </p>

                {option.stats.length > 0 && (
                  <ul className="mt-3.5 space-y-1.5 text-[13px] leading-snug text-[#e2f5ea]">
                    {option.stats.map((stat, statIndex) => {
                      const dotColor = STAT_DOT_COLORS[statIndex % STAT_DOT_COLORS.length];
                      return (
                        <li
                          key={`${option.id}-stat-${statIndex}`}
                          className="flex items-start gap-2"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{
                              backgroundColor: dotColor,
                              boxShadow: `0 0 6px ${dotColor}99`,
                            }}
                          />
                          <span>{stat}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="mt-auto pt-4">
                  <button
                    ref={(node) => {
                      chooseRefs.current[index] = node;
                    }}
                    type="button"
                    data-testid={`evolution-choice-choose-${option.id}`}
                    data-option-id={option.id}
                    aria-keyshortcuts={`${index + 1}`}
                    onClick={() => onChoose(option.id)}
                    className="w-full rounded-lg bg-[#22d3ee] px-4 py-2.5 font-display text-sm font-bold text-[#051519] transition-colors hover:bg-[#67e8f9] active:bg-[#06b6d4] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f0fdf4]"
                  >
                    Choose
                  </button>
                  <div className="mt-1.5 text-center font-mono-tabular text-[10px] text-[#7ca68e]">
                    or press <span className="font-bold text-[#c6dfd0]">{index + 1}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer: how to answer, and that it sticks */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-center text-[11px] text-[#8bb59b]">
          {options.length > 0 && (
            <>
              <span className="font-mono-tabular">
                Press{' '}
                <span className="font-bold text-[#e2f5ea]">
                  {options.map((_, i) => i + 1).join(' / ')}
                </span>{' '}
                to choose
              </span>
              <span aria-hidden="true" className="text-[#4b755c]">
                ·
              </span>
            </>
          )}
          <span>This choice shapes the rest of the run.</span>
        </div>
      </div>
    </div>
  );
};
