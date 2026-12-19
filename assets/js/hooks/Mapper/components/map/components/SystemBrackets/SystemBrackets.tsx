import clsx from 'clsx';
import classes from './SystemBrackets.module.scss';

export type SystemBracketsTone = 'search' | 'presence';

/**
 * Highlight drawn just outside a system node. `search` marks the system a search jumped to with pulsing sky
 * corner brackets. `presence` marks systems with online pilots while the pilot-presence toggle is on, with a
 * thick glowing amber outline that is meant to be impossible to miss.
 * Decorative only: it lets pointer events through, so the node's tooltips and double-click still work under it.
 */
export const SystemBrackets = ({ tone }: { tone: SystemBracketsTone }) => {
  if (tone === 'presence') {
    return <div className={classes.presence} data-testid="system-brackets-presence" />;
  }

  return (
    <div
      className={clsx(
        'pointer-events-none absolute top-[-4px] left-[-4px]',
        'w-[calc(100%+8px)] h-[calc(100%+8px)]',
        'animate-pulse',
      )}
      data-testid="system-brackets-search"
    >
      <div className="absolute left-0 top-0 w-3 h-2 border-t-2 border-l-2 border-sky-300"></div>
      <div className="absolute right-0 top-0 w-3 h-2 border-t-2 border-r-2 border-sky-300"></div>
      <div className="absolute left-0 bottom-0 w-3 h-2 border-b-2 border-l-2 border-sky-300"></div>
      <div className="absolute right-0 bottom-0 w-3 h-2 border-b-2 border-r-2 border-sky-300"></div>
    </div>
  );
};
