import clsx from 'clsx';

export type SystemBracketsTone = 'search' | 'presence';

const TONE_BORDER: Record<SystemBracketsTone, string> = {
  search: 'border-sky-300',
  presence: 'border-amber-400',
};

/**
 * Pulsing corner brackets drawn just outside a system node. `search` marks the system a search jumped to;
 * `presence` marks systems with online tracked pilots while the pilot-presence toggle is on.
 * Decorative only: it lets pointer events through, so the node's tooltips and double-click still work under it.
 */
export const SystemBrackets = ({ tone }: { tone: SystemBracketsTone }) => {
  const border = TONE_BORDER[tone];

  return (
    <div
      className={clsx(
        'pointer-events-none absolute top-[-4px] left-[-4px]',
        'w-[calc(100%+8px)] h-[calc(100%+8px)]',
        'animate-pulse',
      )}
      data-testid={`system-brackets-${tone}`}
    >
      <div className={clsx('absolute left-0 top-0 w-3 h-2 border-t-2 border-l-2', border)}></div>
      <div className={clsx('absolute right-0 top-0 w-3 h-2 border-t-2 border-r-2', border)}></div>
      <div className={clsx('absolute left-0 bottom-0 w-3 h-2 border-b-2 border-l-2', border)}></div>
      <div className={clsx('absolute right-0 bottom-0 w-3 h-2 border-b-2 border-r-2', border)}></div>
    </div>
  );
};
