import clsx from 'clsx';
import { useCallback, useMemo } from 'react';
import { useReactFlow } from 'reactflow';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { summarizePilotPresence } from '@/hooks/Mapper/helpers/pilotPresence';
import { WdTooltipWrapper } from '@/hooks/Mapper/components/ui-kit/WdTooltipWrapper';
import { TooltipPosition } from '@/hooks/Mapper/components/ui-kit/WdTooltip';
import { PILOT_PRESENCE_LIMITS } from './constants';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * Map-wide summary shown while pilot presence is on. Pilots off the map or with no known location can't be
 * highlighted on a node, so they are counted here, in amber, whenever there are any. It never says "clear".
 */
export const PilotPresenceChip = () => {
  const {
    data: { showPilotPresence, characters, systems },
  } = useMapRootState();
  const rf = useReactFlow();

  const presence = useMemo(
    () => summarizePilotPresence(characters, new Set(systems.map(system => system.id))),
    [characters, systems],
  );

  const systemCount = presence.systemIds.size;

  const fitToPilots = useCallback(() => {
    const nodes = rf.getNodes().filter(node => presence.systemIds.has(node.data?.id));
    if (nodes.length === 0) {
      return;
    }
    rf.fitView({ nodes, duration: 500, padding: 0.3 });
  }, [rf, presence.systemIds]);

  if (!showPilotPresence) {
    return null;
  }

  return (
    <div
      className={clsx(
        'pointer-events-auto flex flex-wrap justify-center max-w-full items-center gap-x-1.5 gap-y-0.5 px-3 py-1 rounded-md text-[13px] text-stone-200',
        'bg-neutral-900 bg-opacity-90 border border-amber-400 border-opacity-60 shadow-lg whitespace-nowrap',
      )}
      role="status"
      data-testid="pilot-presence-chip"
    >
      {/* Explicit spaces: flex gaps space the parts on screen, but screen readers and copy-paste need real ones. */}
      <i className="pi pi-eye text-amber-400 text-[12px]" /> <span>{plural(presence.total, 'online pilot')}:</span>{' '}
      <span>{presence.onMap} in</span>{' '}
      <button
        type="button"
        className={clsx(
          'underline decoration-dotted underline-offset-2',
          systemCount > 0 ? 'hover:text-amber-300 cursor-pointer' : 'opacity-60 cursor-default no-underline',
        )}
        onClick={fitToPilots}
        disabled={systemCount === 0}
        title={systemCount > 0 ? 'Zoom to these systems' : undefined}
      >
        {plural(systemCount, 'system')}
      </button>{' '}
      {presence.offMap > 0 && (
        <>
          <span className="text-stone-500">·</span>{' '}
          <span className="text-amber-400 font-semibold">{presence.offMap} not on map</span>{' '}
        </>
      )}
      {presence.unknown > 0 && (
        <>
          <span className="text-stone-500">·</span>{' '}
          <span className="text-amber-400 font-semibold">{presence.unknown} location unknown</span>{' '}
        </>
      )}
      <WdTooltipWrapper
        content={<div className="max-w-[260px]">{PILOT_PRESENCE_LIMITS}</div>}
        position={TooltipPosition.bottom}
      >
        {/* A native button so keyboard and screen-reader users can reach the limits text; the icon is decorative. */}
        <button type="button" className="cursor-help leading-none" aria-label={PILOT_PRESENCE_LIMITS}>
          <i className="pi pi-info-circle text-stone-400 text-[12px]" aria-hidden="true" />
        </button>
      </WdTooltipWrapper>
    </div>
  );
};
