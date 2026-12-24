import { describe, expect, it } from 'vitest';
import type { AiListRefs } from './ai-list.js';
import { num } from '../../py.js';
import { extractBackground } from './background.js';
import type { Vec3 } from './level-files.js';
import { collectFlagTargets, extractStagePins } from './pins.js';
import type { ChrPlacement, StageSetup } from './setup.js';

const GUARD = 0x58;
const room = (x: number, z: number, y = 0) => [
    [
        { x, y, z },
        { x: x + 200, y, z },
        { x: x + 200, y, z: z + 200 },
        { x, y, z: z + 200 },
    ],
];
/* three rooms in a row: centres (100, 100), (500, 100), (900, 100) */
const bgi = extractBackground('tst', [room(0, 0), room(400, 0), room(800, 0)]);
const refs = (r: Partial<AiListRefs>): AiListRefs => ({
    flags: [],
    objs: [],
    chrs: [],
    pads: [],
    rooms: [],
    given: [],
    ...r,
});
const setupOf = (s: Partial<StageSetup>): StageSetup => ({
    objectives: [],
    tagPads: new Map(),
    pickups: [],
    chrs: [],
    spawnPad: undefined,
    aiLists: [],
    ...s,
});
const TEXT = new Map([
    ['obj_0', 'Find the made-up thing'],
    ['obj_1', 'Reach the made-up room'],
]);
/* positions as plain numbers (the pins keep Python's int/float distinction for printing) */
const pinsOf = (setup: StageSetup, pads: Vec3[], labels = TEXT) =>
    extractStagePins(setup, bgi, { pads, roomCount: 3 }, labels).map(p => ({
        ...p,
        world: p.world.map(num),
    }));
const guard = (chrnum: number, pad: number, c: Partial<ChrPlacement> = {}): ChrPlacement => ({
    chrnum,
    pad,
    body: GUARD,
    head: 0x0d,
    spawnflags: 0,
    team: 2,
    ...c,
});

describe('collectFlagTargets', () => {
    it("merges every list setting a flag, leaving out the engine's characters and ids past the level", () => {
        const t = collectFlagTargets(
            [
                refs({ flags: [4], objs: [1], chrs: [3, 0xf2], pads: [7, 50], rooms: [2, 9] }),
                refs({ flags: [4, 8], objs: [1, 2] }),
                refs({ objs: [5] }),
            ],
            10,
            3,
        );
        expect([...t]).toEqual([
            [4, { objs: [1, 2], chrs: [3], pads: [7], rooms: [2] }],
            [8, { objs: [1, 2], chrs: [], pads: [], rooms: [] }],
        ]);
    });
});

describe('extractStagePins', () => {
    const pads: Vec3[] = [
        [100, 0, 100],
        [130, 0, 100],
        [500, 0, 100],
        [900.26, 10.5, 100],
    ];

    it('pins an objective on its tagged props, at most two, merging spots within 80 units', () => {
        const setup = setupOf({
            objectives: [{ index: 0, objs: [1, 2, 3, 4], rooms: [], completeFlags: [] }],
            tagPads: new Map([
                [1, 0],
                [2, 1],
                [3, 3],
                [4, 2],
            ]),
        });
        expect(pinsOf(setup, pads)).toEqual([
            {
                id: 'pin_obj_0',
                label: 'Find the made-up thing',
                world: [100, 0, 100],
                room: null,
                kind: 'objective',
                requiresObjective: 'obj_0',
                spoilerFree: false,
            },
            expect.objectContaining({ id: 'pin_obj_0_2', world: [900.3, 10.5, 100] }),
        ]);
    });

    it('refuses an objective with no text, rather than pin it nameless', () => {
        const setup = setupOf({
            objectives: [{ index: 7, objs: [], rooms: [0], completeFlags: [] }],
        });
        expect(() => pinsOf(setup, pads)).toThrow("no text for the setup file's obj_7");
    });

    it("pins a room objective at the room's centre, on that room", () => {
        const setup = setupOf({
            objectives: [{ index: 1, objs: [], rooms: [1], completeFlags: [] }],
        });
        expect(pinsOf(setup, pads)).toEqual([
            expect.objectContaining({
                id: 'pin_obj_1',
                label: 'Reach the made-up room',
                world: [500, 0, 100],
                room: 1,
            }),
        ]);
    });

    it('makes an exit of an objective whose text says so', () => {
        const setup = setupOf({
            objectives: [{ index: 0, objs: [], rooms: [0], completeFlags: [] }],
        });
        const [pin] = pinsOf(setup, pads, new Map([['obj_0', 'Escape the building']]));
        expect(pin).toMatchObject({ kind: 'exit', label: 'Escape the building' });
    });

    it('finds an objective through its flags: props first, then a character, a pad, a room', () => {
        const objective = { index: 0, objs: [], rooms: [], completeFlags: [8] };
        const place = (list: AiListRefs) =>
            pinsOf(
                setupOf({
                    objectives: [objective],
                    tagPads: new Map([[6, 2]]),
                    chrs: [guard(9, 3, { team: 0x10 })],
                    aiLists: [list],
                }),
                pads,
            )
                .filter(p => p.kind !== 'enemy')
                .map(p => p.world);
        expect(place(refs({ flags: [8], objs: [6], chrs: [9], pads: [0], rooms: [0] }))).toEqual([
            [500, 0, 100],
        ]);
        expect(place(refs({ flags: [8], chrs: [9], pads: [0], rooms: [0] }))).toEqual([
            [900.3, 10.5, 100],
        ]);
        expect(place(refs({ flags: [8], pads: [0], rooms: [1] }))).toEqual([[100, 0, 100]]);
        expect(place(refs({ flags: [8], rooms: [1] }))).toEqual([[500, 0, 100]]);
        expect(place(refs({ flags: [4], rooms: [1] }))).toEqual([]);
    });

    it('pins hostile characters with a known body, one per 160 units', () => {
        const setup = setupOf({
            chrs: [
                guard(0, 0),
                guard(1, 1),
                guard(2, 2, { spawnflags: 0x0800 }),
                guard(3, 2, { team: 0x10 }),
                guard(4, 2, { team: 0x80 }),
                guard(5, 2, { body: 0x01 }),
                guard(6, 3),
            ],
        });
        expect(pinsOf(setup, pads)).toEqual([
            {
                id: 'enemy_1',
                label: 'Guard',
                world: [100, 0, 100],
                room: null,
                kind: 'enemy',
                spoilerFree: false,
            },
            expect.objectContaining({ id: 'enemy_2', world: [900.3, 10.5, 100] }),
        ]);
    });

    it('PEOPLE-01: pins nobody the game marks as a friend as an enemy', () => {
        const SPAWNFLAG_BLUESIGHT = 0x00010000;
        const setup = setupOf({
            chrs: [guard(0, 0, { spawnflags: SPAWNFLAG_BLUESIGHT }), guard(1, 2, { head: 0x28 })],
        });
        expect(pinsOf(setup, pads)).toEqual([]);
        expect(pinsOf(setupOf({ chrs: [guard(0, 0)] }), pads)).toHaveLength(1);
    });

    it('pins at most 24 enemies', () => {
        const far: Vec3[] = Array.from({ length: 30 }, (_, i) => [i * 200, 0, 0]);
        const setup = setupOf({ chrs: far.map((_, i) => guard(i, i)) });
        expect(pinsOf(setup, far)).toHaveLength(24);
    });
});
