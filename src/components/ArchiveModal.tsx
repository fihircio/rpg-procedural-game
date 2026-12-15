import React, { useEffect, useState } from 'react';
import { ArchiveEntry, archiveCompletion, sortedArchiveEntries } from '../game/story';

interface ArchiveModalProps {
  open: boolean;
  read: string[];
  /** Entry to open on, when opened from a terminal; null = the list/first read entry. */
  initialEntryId: string | null;
  onClose: () => void;
}

/** The seven logs in reading order; the sidebar and the detail pane share one list. */
const ORDERED_ENTRIES = sortedArchiveEntries();

/**
 * Where an unread log sits, inferred from its source line so the locked row can
 * point the player at the right terminal without leaking the title or body.
 */
function unreadLocationHint(source: string): string {
  if (source.includes('PERIMETER POST') || source.includes('FIELD TERMINAL')) {
    return 'a terminal at the perimeter post';
  }
  return 'a terminal inside Site-501';
}

const LockIcon: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    className="w-3.5 h-3.5 shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

/** The entry to show on open: the requested read entry, else the first read one. */
function initialSelection(initialEntryId: string | null, read: string[]): string | null {
  if (initialEntryId && read.includes(initialEntryId)) {
    const requested = ORDERED_ENTRIES.find((entry) => entry.id === initialEntryId);
    if (requested) return requested.id;
  }
  return ORDERED_ENTRIES.find((entry) => read.includes(entry.id))?.id ?? null;
}

/**
 * Site-501 archive: the seven lab logs recovered from terminals in the world.
 * Unread logs stay locked (source-only hint, no title/body spoilers); read logs
 * open in the right-hand reading pane. Opened by the J key at a lab terminal or
 * from the title/status screens.
 */
export const ArchiveModal: React.FC<ArchiveModalProps> = ({
  open,
  read,
  initialEntryId,
  onClose,
}) => {
  // The content (and its selection state) mounts fresh each time the archive
  // opens, so the first paint already shows the right entry and Escape is only
  // listened for while the modal is open.
  if (!open) return null;
  return <ArchiveModalContent read={read} initialEntryId={initialEntryId} onClose={onClose} />;
};

interface ArchiveModalContentProps {
  read: string[];
  initialEntryId: string | null;
  onClose: () => void;
}

const ArchiveModalContent: React.FC<ArchiveModalContentProps> = ({
  read,
  initialEntryId,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    initialSelection(initialEntryId, read)
  );

  // Stable across re-renders that hand us a fresh array with the same contents.
  const readKey = read.join('\u0000');
  const readSet = new Set(read);
  const completion = archiveCompletion(read);

  // If the terminal's entry or the read list changes while the modal is open
  // (the freshly read log can arrive a render after the modal opens), open the
  // terminal entry once it is read; otherwise keep a still-valid selection and
  // fall back to the first recovered log.
  useEffect(() => {
    const currentRead = new Set(readKey ? readKey.split('\u0000') : []);
    const firstRead = ORDERED_ENTRIES.find((entry) => currentRead.has(entry.id));
    const requested =
      initialEntryId && currentRead.has(initialEntryId)
        ? ORDERED_ENTRIES.find((entry) => entry.id === initialEntryId)
        : undefined;

    setSelectedId((current) => {
      if (requested) return requested.id;
      if (current && currentRead.has(current)) return current;
      return firstRead?.id ?? null;
    });
  }, [initialEntryId, readKey]);

  // The archive owns Escape while it is open. A capture-phase listener on
  // window runs before the game's/App's window key handlers, and stopping
  // propagation keeps the game from also seeing the key.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' && event.code !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const selectedEntry: ArchiveEntry | null = selectedId
    ? ORDERED_ENTRIES.find(
        (entry) => entry.id === selectedId && readSet.has(entry.id)
      ) ?? null
    : null;

  return (
    <div
      data-testid="archive-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 md:p-8 bg-[#040a07]/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-heading"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl bg-[#0c1813] border border-[#86efac]/25 p-5 md:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#223e30] shrink-0">
          <div className="min-w-0">
            <div className="font-mono-tabular text-[10px] md:text-[11px] font-semibold uppercase tracking-[0.32em] text-[#fbbf24]">
              SITE-501
            </div>
            <h2
              id="archive-heading"
              className="font-display text-2xl md:text-3xl font-extrabold text-[#f0fdf4] tracking-tight"
            >
              Archive
            </h2>
            <p className="text-xs text-[#8bb59b] font-mono-tabular mt-0.5">
              <span data-testid="archive-count">
                {completion.read} / {completion.total} logs recovered
              </span>
              <span aria-hidden="true"> · </span>
              <span>Press Esc to Close</span>
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-[#142920] hover:bg-[#1d3a2d] text-[#e2f5ea] border border-[#2d5742] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>

        {/* Two-pane body: recovered-log list (left) + reading pane (right). Stacks on mobile. */}
        <div className="grid grid-cols-1 md:grid-cols-[250px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] gap-4 md:gap-5 pt-5 min-h-0 flex-1 overflow-y-auto md:overflow-hidden">
          {/* Left: the seven logs in reading order */}
          <div
            className="flex flex-col gap-1.5 md:min-h-0 md:overflow-y-auto md:pr-1"
            role="tablist"
            aria-label="Site-501 archive logs"
            aria-orientation="vertical"
          >
            {ORDERED_ENTRIES.map((entry) => {
              const isRead = readSet.has(entry.id);
              const isSelected = isRead && entry.id === selectedId;
              const orderLabel = String(entry.order).padStart(2, '0');

              if (!isRead) {
                const hint = unreadLocationHint(entry.source);
                return (
                  <div
                    key={entry.id}
                    id={`archive-tab-${entry.id}`}
                    role="tab"
                    aria-selected={false}
                    aria-disabled="true"
                    tabIndex={-1}
                    data-testid={`archive-entry-${entry.id}`}
                    data-locked="true"
                    title={`Unread log — ${hint}`}
                    className="w-full text-left px-3.5 py-2.5 rounded-lg border bg-[#0b1611]/70 border-[#1b3327] text-[#6f957f] cursor-not-allowed select-none"
                  >
                    <div className="flex items-start gap-2">
                      <span className="font-mono-tabular text-[10px] leading-5 text-[#4b755c] shrink-0">
                        {orderLabel}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7ca68e]">
                          <LockIcon />
                          UNREAD LOG
                        </span>
                        <span className="block text-[11px] leading-snug text-[#5f8770] mt-0.5">
                          {hint}
                        </span>
                      </span>
                    </div>
                  </div>
                );
              }

              return (
                <button
                  key={entry.id}
                  type="button"
                  id={`archive-tab-${entry.id}`}
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls="archive-detail-panel"
                  data-testid={`archive-entry-${entry.id}`}
                  data-locked="false"
                  onClick={() => setSelectedId(entry.id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#152e23] border-[#67e8f9]/60 text-[#f0fdf4]'
                      : 'bg-[#0f1f18] hover:bg-[#13271e] border-[#203c2e] text-[#b5d6c2]'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <span
                      className={`font-mono-tabular text-[10px] leading-5 shrink-0 ${
                        isSelected ? 'text-[#67e8f9]' : 'text-[#67e8f9]/70'
                      }`}
                    >
                      {orderLabel}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-sm leading-snug break-words">
                        {entry.title}
                      </span>
                      <span className="block font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#7ca68e] mt-0.5 break-words">
                        {entry.source}
                      </span>
                    </span>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#67e8f9] shrink-0 shadow-[0_0_8px_rgba(103,232,249,0.7)]"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: the selected entry */}
          <div
            id="archive-detail-panel"
            role="tabpanel"
            aria-labelledby={selectedEntry ? `archive-tab-${selectedEntry.id}` : undefined}
            aria-live="polite"
            className="rounded-lg bg-[#0f1f18] border border-[#223e30] p-5 md:p-6 flex flex-col min-h-[260px] md:min-h-0 md:overflow-y-auto"
          >
            {selectedEntry ? (
              <article data-testid="archive-detail" data-entry-id={selectedEntry.id}>
                <div className="font-mono-tabular text-[10px] md:text-[11px] font-semibold uppercase tracking-[0.24em] text-[#67e8f9]">
                  {selectedEntry.source}
                </div>
                <h3 className="font-display text-2xl md:text-[28px] font-bold leading-tight text-[#f0fdf4] mt-1.5">
                  {selectedEntry.title}
                </h3>
                <div className="mt-4 space-y-3.5 text-[15px] leading-7 text-[#d2e7da]">
                  {selectedEntry.body.map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>
                <footer className="mt-6 pt-3 border-t border-[#1f3b2d] flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono-tabular tracking-[0.08em] text-[#7ca68e]">
                  <span className="text-[#67e8f9]/80">recovered from Site-501</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Log {selectedEntry.order} of {completion.total}
                  </span>
                </footer>
              </article>
            ) : (
              <div
                data-testid="archive-empty"
                className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 gap-3"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-8 h-8 text-[#4b755c]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                  <path d="M9 8h7M9 12h5" />
                </svg>
                <p className="text-sm text-[#a6cab4] max-w-sm">
                  No logs recovered yet — find the perimeter post or Site-501 in the Overgrown
                  Ruins.
                </p>
                <p className="text-[11px] font-mono-tabular text-[#7ca68e]">
                  Stand at a lab terminal and press J to read it.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
