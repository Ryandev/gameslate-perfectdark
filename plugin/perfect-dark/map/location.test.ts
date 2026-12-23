import { describe, expect, it } from 'vitest';
import type { Stage } from '../data/stages.js';
import { extractBackground } from './background.js';
import { stageMap } from './location.js';
import type { Pin } from './pins.js';

const square = (x: number, z: number, y: number) => [
    [
        { x, y, z },
        { x: x + 200, y, z },
        { x: x + 200, y, z: z + 200 },
        { x, y, z: z + 200 },
    ],
];
const stage: Stage = {
    locId: 'test',
    stageNum: 1,
    title: 'Test',
    act: 'Mission 0',
    bg: 'tst',
    padCode: 'tst',
    setupCode: 'tst',
};
const pin = (id: string, world: [number, number, number], room: number | null): Pin => ({
    id,
    label: id,
    world,
    room,
    kind: 'objective',
    requiresObjective: 'obj_0',
    spoilerFree: false,
});
const ids = (layer: { landmarks: Array<{ id: string }> } | undefined) =>
    layer?.landmarks.map(l => l.id);

describe('stageMap', () => {
    it('puts a pin on its room’s layer, else on the layer whose heights hold it', () => {
        /* rooms 0-3 low (y 0), rooms 4-7 high (y 600) */
        const rooms = [0, 1, 2, 3, 4, 5, 6, 7].map(i => square((i % 4) * 400, 0, i < 4 ? 0 : 600));
        const bgi = extractBackground('tst', rooms);
        const map = stageMap(stage, {
            bgi,
            spawn: [500, 0, 100],
            pickups: [],
            placed: new Map(),
            pins: [
                pin('room_low', [100, 600, 100], 1),
                pin('high_y', [500, 600, 100], null),
                pin('nowhere', [500, 300, 100], null),
            ],
        });
        expect(map.layers.map(l => [l.id, l.svg, l.priority])).toEqual([
            ['test-tst-l2', 'maps/tst-l2.svg', 1],
            ['test-tst-l1', 'maps/tst-l1.svg', 2],
        ]);
        expect(ids(map.layers[0])).toEqual(['ref_0', 'ref_1', 'ref_2', 'room_low', 'high_y']);
        expect(ids(map.layers[1])).toEqual(['ref_0', 'ref_1', 'ref_2', 'entry_spawn', 'room_low']);
    });

    it('puts every pin on a single-layer map, whatever its height', () => {
        const bgi = extractBackground('tst', [
            square(0, 0, 0),
            square(400, 0, 0),
            square(0, 400, 0),
        ]);
        const map = stageMap(stage, {
            bgi,
            spawn: undefined,
            pickups: [],
            placed: new Map(),
            pins: [pin('far_up', [100, 5000, 100], null)],
        });
        expect(map.layers.map(l => l.id)).toEqual(['test-tst-main']);
        expect(ids(map.layers[0])).toEqual(['ref_0', 'ref_1', 'ref_2', 'far_up']);
    });

    it('PICKUPS-01: shows placed landmarks instead of generated ones, on their layer only, and the pickups with them', () => {
        const rooms = [0, 1, 2, 3, 4, 5, 6, 7].map(i =>
            square((i % 4) * 400, i < 4 ? 0 : 400, i < 4 ? 0 : 600),
        );
        const bgi = extractBackground('tst', rooms);
        const placed = [
            { id: 'mine', label: 'Mine', world: [1, 2, 3], kind: 'objective' as const },
        ];
        const map = stageMap(stage, {
            bgi,
            spawn: undefined,
            pickups: [
                { ...pin('gun', [500, 600, 500], null), category: 'weapons', context: 'Here.' },
            ],
            placed: new Map([['tst-l2', placed]]),
            pins: [pin('high_y', [500, 600, 500], null)],
        });
        expect(map.layers[0]?.landmarks).toEqual([
            { id: 'mine', label: 'Mine', world: [1, 2, 3], kind: 'objective' },
            expect.objectContaining({ id: 'gun', category: 'weapons', context: 'Here.' }),
        ]);
        expect(ids(map.layers[1])).toEqual(['ref_0', 'ref_1', 'ref_2']);
    });
});
