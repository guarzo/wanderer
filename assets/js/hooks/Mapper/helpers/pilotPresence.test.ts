import { CharacterTypeRaw, LocationRaw } from '@/hooks/Mapper/types';
import { getBracketTone, summarizePilotPresence } from './pilotPresence';

type CharacterOverrides = Partial<CharacterTypeRaw> & { eve_id: string; solar_system_id?: number | null };

// Unlike the rally fixture, an explicit `location: null` is kept, so the unknown-location case is really exercised.
const character = ({ solar_system_id = null, ...over }: CharacterOverrides): CharacterTypeRaw => {
  const fallback: LocationRaw = { solar_system_id, structure_id: null, station_id: null };

  return {
    name: `Character ${over.eve_id}`,
    online: true,
    ship: null,
    tracking_paused: false,
    ...over,
    location: 'location' in over ? (over.location ?? null) : fallback,
  } as CharacterTypeRaw;
};

const MAP_SYSTEMS = new Set(['31000001', '31000002', '31000003']);

describe('summarizePilotPresence', () => {
  it('counts online pilots in mapped systems', () => {
    const result = summarizePilotPresence(
      [character({ eve_id: '1', solar_system_id: 31000001 }), character({ eve_id: '2', solar_system_id: 31000002 })],
      MAP_SYSTEMS,
    );

    expect([...result.systemIds].sort()).toEqual(['31000001', '31000002']);
    expect(result).toMatchObject({ total: 2, onMap: 2, offMap: 0, unknown: 0 });
  });

  it('lists a system once when several pilots share it', () => {
    const result = summarizePilotPresence(
      [character({ eve_id: '1', solar_system_id: 31000001 }), character({ eve_id: '2', solar_system_id: 31000001 })],
      MAP_SYSTEMS,
    );

    expect([...result.systemIds]).toEqual(['31000001']);
    expect(result.onMap).toBe(2);
  });

  it('ignores offline pilots, like the node counter', () => {
    const result = summarizePilotPresence(
      [character({ eve_id: '1', solar_system_id: 31000001, online: false })],
      MAP_SYSTEMS,
    );

    expect(result.systemIds.size).toBe(0);
    expect(result.total).toBe(0);
  });

  it('counts an online pilot in a system that is not on the map as off map', () => {
    const result = summarizePilotPresence([character({ eve_id: '1', solar_system_id: 30000142 })], MAP_SYSTEMS);

    expect(result.systemIds.size).toBe(0);
    expect(result).toMatchObject({ total: 1, onMap: 0, offMap: 1, unknown: 0 });
  });

  it('counts an online pilot with no location as unknown', () => {
    const result = summarizePilotPresence([character({ eve_id: '1', location: null })], MAP_SYSTEMS);

    expect(result).toMatchObject({ total: 1, onMap: 0, offMap: 0, unknown: 1 });
  });

  it('counts an online pilot with a null solar system as unknown', () => {
    const result = summarizePilotPresence([character({ eve_id: '1', solar_system_id: null })], MAP_SYSTEMS);

    expect(result).toMatchObject({ total: 1, onMap: 0, offMap: 0, unknown: 1 });
  });

  it('returns zeros for no characters', () => {
    const result = summarizePilotPresence([], MAP_SYSTEMS);

    expect(result.systemIds.size).toBe(0);
    expect(result).toMatchObject({ total: 0, onMap: 0, offMap: 0, unknown: 0 });
  });

  it('keeps the total equal to on map plus off map plus unknown', () => {
    const result = summarizePilotPresence(
      [
        character({ eve_id: '1', solar_system_id: 31000001 }),
        character({ eve_id: '2', solar_system_id: 30000142 }),
        character({ eve_id: '3', location: null }),
        character({ eve_id: '4', solar_system_id: 31000003, online: false }),
      ],
      MAP_SYSTEMS,
    );

    expect(result).toMatchObject({ total: 3, onMap: 1, offMap: 1, unknown: 1 });
  });
});

describe('getBracketTone', () => {
  it('shows the search highlight even when pilot presence is on', () => {
    expect(getBracketTone({ isSearchHighlighted: true, showPilotPresence: true, onlinePilotsHere: 2 })).toBe('search');
  });

  it('shows presence when the toggle is on and the system has online pilots', () => {
    expect(getBracketTone({ isSearchHighlighted: false, showPilotPresence: true, onlinePilotsHere: 1 })).toBe(
      'presence',
    );
  });

  it('shows nothing for an empty system while the toggle is on', () => {
    expect(getBracketTone({ isSearchHighlighted: false, showPilotPresence: true, onlinePilotsHere: 0 })).toBeNull();
  });

  it('shows nothing for an occupied system while the toggle is off', () => {
    expect(getBracketTone({ isSearchHighlighted: false, showPilotPresence: false, onlinePilotsHere: 3 })).toBeNull();
  });
});
