import { createEvaluationContext, evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { num } from '../../py.js';
import pack from '../pack.js';
import { OBJTYPE, pickupFlags, type PdPickup } from '../pickups.js';
import type { Vec3 } from './level-files.js';
import { pickupPins } from './pickup-pins.js';
import type { SetupPickup, StageSetup } from './setup.js';

const ASSIGNED = 0x4000;
const INSIDE = 0x8000;
const UNCOLLECTABLE = 0x100000;
const INVISIBLE = 0x80000;
const FALCON = 0x02;
const pads: Vec3[] = Array.from({ length: 20 }, (_, i) => [i * 100, i, 0]);

const pickup = (p: Partial<SetupPickup>): SetupPickup => ({
    index: 1,
    type: OBJTYPE.weapon,
    pad: 3,
    standsOn: 3,
    flags: 0,
    flags2: 0,
    detail: FALCON,
    tags: [],
    ...p,
});
const setupOf = (pickups: SetupPickup[], s: Partial<StageSetup> = {}): StageSetup => ({
    objectives: [],
    tagPads: new Map(),
    pickups,
    chrs: [],
    spawnPad: undefined,
    aiLists: [],
    ...s,
});
const pinsOf = (pickups: SetupPickup[], s: Partial<StageSetup> = {}, setupCode = 'tst') =>
    pickupPins({ locId: 'test', setupCode }, setupOf(pickups, s), pads);

const DIFFICULTIES = ['agent', 'special_agent', 'perfect_agent', 'perfect_dark'];
const stateOf = (difficulty: string, pickups: PdPickup[]): GameState => ({
    phase: 'in_stage',
    provenance: { source: 'ram', asOf: 0 },
    difficulty,
    locationId: 'test',
    position: null,
    objectives: {},
    flags: pickupFlags('test', pickups),
});
const holds = (condition: Parameters<typeof evaluate>[0] | undefined, state: GameState) =>
    condition && evaluate(condition, state, createEvaluationContext(pack.catalogue, state));
const shownOn = (pin: ReturnType<typeof pinsOf>[number] | undefined, pickups: PdPickup[] = []) =>
    DIFFICULTIES.filter(d => holds(pin?.hiddenWhen, stateOf(d, pickups)) !== 'met');

describe('pickupPins', () => {
    it('PICKUPS-01: names weapons, gadgets, ammo and shields, each in its category', () => {
        const pins = pinsOf([
            pickup({ index: 1 }),
            pickup({ index: 2, detail: 0x40, standsOn: 4 }),
            pickup({ index: 3, type: OBJTYPE.ammoCrate, detail: 4, standsOn: 5 }),
            pickup({ index: 4, type: OBJTYPE.shield, detail: 0, standsOn: 6 }),
        ]);
        expect(pins.map(p => [p.id, p.label, p.category, p.world.map(num)])).toEqual([
            ['pickup_1', 'Falcon 2', 'weapons', [300, 3, 0]],
            ['pickup_2', 'Lab Clothes', 'gadgets', [400, 4, 0]],
            ['pickup_3', 'Rifle Ammo', 'ammo', [500, 5, 0]],
            ['pickup_4', 'Shield', 'shields', [600, 6, 0]],
        ]);
    });

    it('VALUES-03: names the camera as its mission does, as the Gear list does', () => {
        const named = (locId: string) =>
            pickupPins({ locId, setupCode: 'tst' }, setupOf([pickup({ detail: 0x2e })]), pads).map(
                p => p.label,
            );
        expect([named('chicago'), named('defection')]).toEqual([['BombSpy'], ['CamSpy']]);
    });

    it('PICKUPS-01: pins only what lies there to be found', () => {
        const objective = { index: 0, objs: [9], rooms: [], completeFlags: [] };
        const gives = { flags: [], objs: [8], chrs: [], pads: [], rooms: [], given: [8] };
        const pinned = (p: Partial<SetupPickup>) =>
            pinsOf([pickup(p)], { objectives: [objective], aiLists: [gives] }).length;
        expect(pinned({ tags: [7] })).toBe(1);
        expect(pinned({ flags: ASSIGNED })).toBe(0);
        expect(pinned({ flags: UNCOLLECTABLE })).toBe(0);
        expect(pinned({ flags2: INVISIBLE })).toBe(0);
        expect(pinned({ standsOn: undefined })).toBe(0);
        /* a script hands it over; an objective's own pin marks it */
        expect(pinned({ tags: [8] })).toBe(0);
        expect(pinned({ tags: [9] })).toBe(0);
    });

    it('PICKUPS-03: shows a pickup only on the difficulties the stage puts it down for', () => {
        /* left out on Perfect Agent and Perfect Dark, as many shields are */
        const [pin] = pinsOf([pickup({ flags2: 0xc0 })]);
        expect(shownOn(pin)).toEqual(['agent', 'special_agent']);
        expect(shownOn(pinsOf([pickup({})])[0])).toEqual(DIFFICULTIES);
    });

    it('PICKUPS-02: ticks a taken pickup, hides one gone, and does neither while unread', () => {
        const [pin] = pinsOf([pickup({})]);
        const at = (state: PdPickup['state']) => stateOf('agent', [{ index: 1, pad: 3, state }]);
        const read = (state: GameState) => [
            holds(pin?.collectedBy, state),
            holds(pin?.hiddenWhen, state),
        ];
        expect(read(at('there'))).toEqual(['unmet', 'unmet']);
        expect(read(at('taken'))).toEqual(['met', 'unmet']);
        expect(read(at('gone'))).toEqual(['unmet', 'met']);
        expect(read(stateOf('agent', []))).toEqual(['unknown', 'unknown']);
    });

    it('PICKUPS-04: two of the same in one spot are one pin, ticked once both are taken', () => {
        const pins = pinsOf([pickup({ index: 1 }), pickup({ index: 2 })]);
        expect(pins.map(p => p.label)).toEqual(['Falcon 2 ×2']);
        const taken = (second: PdPickup['state']) =>
            holds(
                pins[0]?.collectedBy,
                stateOf('agent', [
                    { index: 1, pad: 3, state: 'taken' },
                    { index: 2, pad: 3, state: second },
                ]),
            );
        expect([taken('there'), taken('taken')]).toEqual(['unmet', 'met']);
        /* hidden once neither is left and she didn't take both */
        const hidden = (first: PdPickup['state'], second: PdPickup['state']) =>
            holds(
                pins[0]?.hiddenWhen,
                stateOf('agent', [
                    { index: 1, pad: 3, state: first },
                    { index: 2, pad: 3, state: second },
                ]),
            );
        expect(hidden('taken', 'gone')).toBe('met');
        expect(hidden('gone', 'gone')).toBe('met');
        expect(hidden('there', 'gone')).toBe('unmet');
        expect(hidden('taken', 'taken')).toBe('unmet');
    });

    it('says when a pickup is inside something', () => {
        const context = (flags: number) => pinsOf([pickup({ flags })])[0]?.context;
        expect(context(INSIDE)).toBe('It is inside something here: break it open.');
        expect(context(0)).toBeUndefined();
    });

    it('PICKUPS-03: follows what a stage’s script does with a pickup at the start', () => {
        /* Extraction's rocket crate, which its script moves on Agent */
        const rocket = (index: number) => pickup({ index, detail: 0x18, standsOn: index - 361 });
        const crates = pinsOf([rocket(364), rocket(366)], {}, 'ark');
        expect(crates.slice(0, 2).map(p => [p.id, num(p.world[0]), shownOn(p)])).toEqual([
            ['pickup_364', 300, ['special_agent', 'perfect_agent', 'perfect_dark']],
            ['pickup_364_agent', 1500, ['agent']],
        ]);
        /* Rescue's lab coats, given to a technician below Perfect Agent, whose tag a script gives */
        const gives = { flags: [], objs: [8], chrs: [], pads: [], rooms: [], given: [8] };
        const coats = [164, 167, 170, 173, 176].map((index, i) =>
            pickup({ index, detail: 0x40, tags: [8], standsOn: i }),
        );
        const places = pinsOf(coats, { aiLists: [gives] }, 'lip').map(p => shownOn(p));
        expect(places).toEqual(Array(5).fill(['perfect_agent', 'perfect_dark']));
        /* Skedar Ruins' two Phoenixes, hidden until its script shows them */
        const phoenixes = [309, 310].map(index =>
            pickup({ index, detail: 0x07, flags: UNCOLLECTABLE, flags2: INVISIBLE }),
        );
        expect(pinsOf(phoenixes, {}, 'sho').map(p => [p.label, p.context])).toEqual([
            ['Phoenix ×2', 'It appears once the five pillars are destroyed.'],
        ]);
        /* Investigation's two CMP150s, behind a compartment its script opens */
        const hidden = [497, 498].map(index =>
            pickup({ index, detail: 0x0a, flags: UNCOLLECTABLE, flags2: INVISIBLE }),
        );
        expect(pinsOf(hidden, {}, 'ear').map(p => [p.label, p.context])).toEqual([
            [
                'CMP150 ×2',
                'In a closed compartment: a terminal opens it, unless Joanna has been detected.',
            ],
        ]);
    });

    it('fails on a setup whose list differs from the one the scripts were read against', () => {
        const other = [pickup({ index: 364, detail: FALCON }), pickup({ index: 366 })];
        expect(() => pinsOf(other, {}, 'ark')).toThrow("command 364 isn't the object expected");
        expect(() => pinsOf([pickup({ index: 366 })], {}, 'ark')).toThrow(
            'command 364 is no pickup',
        );
    });

    it('fails on an ammo type or a weapon it has no name for', () => {
        expect(() => pinsOf([pickup({ type: OBJTYPE.ammoCrate, detail: 0x1f })])).toThrow('31');
        expect(() => pinsOf([pickup({ detail: 0xee })])).toThrow('238');
    });
});
