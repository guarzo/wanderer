import { CharacterTypeRaw } from '@/hooks/Mapper/types';

export type PilotPresence = {
  /** Map systems with at least one online tracked pilot. */
  systemIds: Set<string>;
  /** Every online tracked pilot: onMap + offMap + unknown. */
  total: number;
  /** Online pilots in a system that is on the map. */
  onMap: number;
  /** Online pilots in a system that is not on the map. No node can show them. */
  offMap: number;
  /** Online pilots the tracker has no location for. Counted so they are never dropped silently. */
  unknown: number;
};

/**
 * Where the map's online tracked pilots are, for the pilot-presence check before rolling a hole.
 *
 * Online-only, the same rule the node local counter uses (`useSolarSystemNode`), so the brackets and the
 * counters always agree.
 */
export const summarizePilotPresence = (
  characters: CharacterTypeRaw[],
  mapSystemIds: ReadonlySet<string>,
): PilotPresence => {
  const result: PilotPresence = { systemIds: new Set(), total: 0, onMap: 0, offMap: 0, unknown: 0 };

  for (const character of characters) {
    if (!character.online) {
      continue;
    }

    result.total += 1;

    const solarSystemId = character.location?.solar_system_id;
    if (solarSystemId == null) {
      result.unknown += 1;
      continue;
    }

    const systemId = String(solarSystemId);
    if (mapSystemIds.has(systemId)) {
      result.onMap += 1;
      result.systemIds.add(systemId);
    } else {
      result.offMap += 1;
    }
  }

  return result;
};

export type BracketTone = 'search' | 'presence' | null;

/** Search wins while its short highlight runs; afterwards the node goes back to the presence brackets. */
export const getBracketTone = ({
  isSearchHighlighted,
  showPilotPresence,
  onlinePilotsHere,
}: {
  isSearchHighlighted: boolean;
  showPilotPresence: boolean;
  onlinePilotsHere: number;
}): BracketTone => {
  if (isSearchHighlighted) {
    return 'search';
  }

  return showPilotPresence && onlinePilotsHere > 0 ? 'presence' : null;
};
