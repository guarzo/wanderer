import { act, ReactNode } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { CharacterTypeRaw } from '@/hooks/Mapper/types';
import { PilotPresenceChip } from './PilotPresenceChip';

type RootData = { showPilotPresence: boolean; characters: CharacterTypeRaw[]; systems: { id: string }[] };

let rootData: RootData;
jest.mock('@/hooks/Mapper/mapRootProvider', () => ({
  useMapRootState: () => ({ data: rootData }),
}));

const fitView = jest.fn();
let flowNodes: { id: string; data: { id: string } }[];
jest.mock('reactflow', () => ({
  useReactFlow: () => ({ getNodes: () => flowNodes, fitView }),
}));

// The tooltip is not under test; render its trigger only.
jest.mock('@/hooks/Mapper/components/ui-kit/WdTooltipWrapper', () => ({
  WdTooltipWrapper: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

const pilot = (eveId: string, solarSystemId: number | null, over: Partial<CharacterTypeRaw> = {}) =>
  ({
    eve_id: eveId,
    name: `Pilot ${eveId}`,
    online: true,
    ship: null,
    tracking_paused: false,
    location: { solar_system_id: solarSystemId, structure_id: null, station_id: null },
    ...over,
  }) as CharacterTypeRaw;

const SYSTEMS = [{ id: '31000001' }, { id: '31000002' }, { id: '31000003' }];

let container: HTMLDivElement;
let root: Root;

const render = async () => {
  await act(async () => {
    root.render(<PilotPresenceChip />);
  });
};
const chip = () => container.querySelector('[data-testid="pilot-presence-chip"]');
const text = () => chip()?.textContent?.replace(/\s+/g, ' ').trim();
const systemsButton = () => container.querySelector('button[title], button:disabled') as HTMLButtonElement;
const limitsButton = () => container.querySelector('button[aria-label]') as HTMLButtonElement;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  rootData = { showPilotPresence: true, characters: [], systems: SYSTEMS };
  flowNodes = SYSTEMS.map(system => ({ id: system.id, data: { id: system.id } }));
  fitView.mockReset();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

it('renders nothing while pilot presence is off', async () => {
  rootData.showPilotPresence = false;
  rootData.characters = [pilot('1', 31000001)];
  await render();

  expect(chip()).toBeNull();
});

it('shows every count at zero and disables zoom when no pilot is online', async () => {
  await render();

  expect(text()).toBe('0 online pilots: 0 in 0 systems · 0 not on map · 0 location unknown');
  expect(text()).not.toMatch(/clear/i);
  expect(systemsButton().disabled).toBe(true);
});

it('counts pilots on the map, off the map and with no known location', async () => {
  rootData.characters = [
    pilot('1', 31000001),
    pilot('2', 31000001),
    pilot('3', 31000002),
    pilot('4', 30000142),
    pilot('5', null),
    pilot('6', 31000003, { location: null }),
    pilot('7', 31000003, { online: false }),
  ];
  await render();

  expect(text()).toBe('6 online pilots: 3 in 2 systems · 1 not on map · 2 location unknown');
});

it('zooms to exactly the systems with pilots in them', async () => {
  rootData.characters = [pilot('1', 31000001), pilot('2', 31000003), pilot('3', 30000142)];
  await render();

  await act(async () => systemsButton().click());

  expect(fitView).toHaveBeenCalledTimes(1);
  const { nodes } = fitView.mock.calls[0][0];
  expect(nodes.map((node: { id: string }) => node.id).sort()).toEqual(['31000001', '31000003']);
});

it('follows pilots as they move and log off', async () => {
  rootData.characters = [pilot('1', 31000001), pilot('2', 31000002)];
  await render();
  expect(text()).toBe('2 online pilots: 2 in 2 systems · 0 not on map · 0 location unknown');

  rootData = {
    ...rootData,
    characters: [pilot('1', 30000142), pilot('2', 31000002, { online: false })],
  };
  await render();

  expect(text()).toBe('1 online pilot: 0 in 0 systems · 1 not on map · 0 location unknown');
});

it('lets keyboard users reach the limits text', async () => {
  await render();

  const button = limitsButton();
  expect(button.tagName).toBe('BUTTON');
  expect(button.getAttribute('aria-label')).toMatch(/logged off/);
  button.focus();
  expect(document.activeElement).toBe(button);
  expect(button.querySelector('i')?.getAttribute('aria-hidden')).toBe('true');
});
