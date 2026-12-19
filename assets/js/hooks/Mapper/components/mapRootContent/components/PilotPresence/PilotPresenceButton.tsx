import clsx from 'clsx';
import { useCallback } from 'react';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { MapRootData } from '@/hooks/Mapper/mapRootProvider/MapRootProvider';
import { WdTooltipWrapper } from '@/hooks/Mapper/components/ui-kit/WdTooltipWrapper';
import { TooltipPosition } from '@/hooks/Mapper/components/ui-kit/WdTooltip';
import { PILOT_PRESENCE_LIMITS } from './constants';

const VARIANT_CLASSES = {
  // Same look as the search and map-menu buttons in the top bar.
  topbar: 'btn bg-transparent border-transparent hover:bg-transparent px-2',
  // Same look as the other right-bar buttons.
  rightbar: 'btn bg-transparent border-transparent hover:bg-transparent py-2 h-auto min-h-auto',
};

export interface PilotPresenceButtonProps {
  variant: keyof typeof VARIANT_CLASSES;
}

export const PilotPresenceButton = ({ variant }: PilotPresenceButtonProps) => {
  const {
    data: { showPilotPresence },
    update,
  } = useMapRootState();

  const toggle = useCallback(() => {
    update((state: MapRootData) => ({ ...state, showPilotPresence: !state.showPilotPresence }));
  }, [update]);

  const tooltip = (
    <div className="max-w-[260px]">
      <div>{showPilotPresence ? 'Hide pilot presence' : 'Show where online tracked pilots are'}</div>
      <div className="text-stone-400 text-[12px] mt-1">{PILOT_PRESENCE_LIMITS}</div>
    </div>
  );

  return (
    <WdTooltipWrapper content={tooltip} position={variant === 'topbar' ? TooltipPosition.bottom : TooltipPosition.left}>
      <button
        className={clsx(
          VARIANT_CLASSES[variant],
          showPilotPresence ? 'text-amber-400 hover:text-amber-300' : 'text-gray-400 hover:text-white',
        )}
        type="button"
        onClick={toggle}
        aria-pressed={showPilotPresence}
        aria-label={showPilotPresence ? 'Hide pilot presence' : 'Show pilot presence'}
      >
        <i className={clsx('pi pi-eye', { 'text-lg': variant === 'topbar' })}></i>
      </button>
    </WdTooltipWrapper>
  );
};
