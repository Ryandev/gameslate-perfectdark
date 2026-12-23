import { describe, expect, it } from 'vitest';
import {
    isLeftOutAt,
    OBJH2FLAG_DESTROYED,
    OBJHFLAG_DELETING,
    pickupFlags,
    pickupState,
    PROPTYPE_OBJ,
    PROPTYPE_PLAYER,
    type PickupRecord,
} from './pickups.js';

const PROPTYPE_CHR = 3;
const lying: PickupRecord = {
    hasModel: true,
    hidden: 0x10,
    hidden2: 0,
    prop: { enabled: true, parentType: undefined },
};
const under = (parentType: number) => ({ enabled: false, parentType });

describe('pickupState', () => {
    it.each<[string, Partial<PickupRecord>, string]>([
        ['lying in the stage', {}, 'there'],
        ['in a crate', { prop: under(PROPTYPE_OBJ) }, 'inside'],
        ['given to the player', { prop: under(PROPTYPE_PLAYER) }, 'taken'],
        ['freed on being taken', { prop: undefined }, 'taken'],
        ['held by a character', { prop: under(PROPTYPE_CHR) }, 'held'],
        ['disabled by a script', { prop: { enabled: false, parentType: undefined } }, 'gone'],
        ['never set up', { prop: undefined, hasModel: false }, 'gone'],
        ['removed by the game', { prop: undefined, hidden: OBJHFLAG_DELETING }, 'gone'],
        ['destroyed', { prop: undefined, hidden2: OBJH2FLAG_DESTROYED }, 'gone'],
    ])('%s', (_, change, state) => {
        expect(pickupState({ ...lying, ...change })).toBe(state);
    });
});

it('reads the difficulties a setup leaves an object out on: Agent, Special, Perfect, Perfect Dark', () => {
    const on = (flags2: number) => [0, 1, 2, 3].filter(d => isLeftOutAt(flags2, d));
    expect([on(0x10), on(0x20), on(0x40), on(0x80), on(0xf0), on(0x400001)]).toEqual([
        [0],
        [1],
        [2],
        [3],
        [0, 1, 2, 3],
        [],
    ]);
});

it('PICKUPS-02: flags a pickup taken, or gone without being taken, and one still there as neither', () => {
    const flags = pickupFlags('villa', [
        { index: 1, pad: 20, state: 'there' },
        { index: 2, pad: -1, state: 'inside' },
        { index: 3, pad: 21, state: 'taken' },
        { index: 4, pad: 22, state: 'held' },
        { index: 5, pad: 23, state: 'gone' },
        { index: 6, pad: 24, state: 'dropped' },
    ]);
    expect(Object.keys(flags)).toHaveLength(12);
    expect(Object.keys(flags).filter(f => flags[f])).toEqual([
        'taken-villa-3-21',
        'gone-villa-4-22',
        'gone-villa-5-23',
        'gone-villa-6-24',
    ]);
});
