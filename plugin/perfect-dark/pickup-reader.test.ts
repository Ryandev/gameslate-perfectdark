import { describe, expect, it } from 'vitest';
import { fakePdProcess } from './fake-pd.js';
import { PD_COMMAND_BYTES, PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';
import { createPickupReader } from './pickup-reader.js';

/*
 * A made-up stage in memory: a guard's command and a door, a weapon on pad 7, an ammo crate inside the
 * object after it, that object, and a shield on pad 9.
 */
const BASE = 0x100000n;
const LIST = BASE + 0x100n;
const PROPS = BASE + 0x1000n;
const PLAYER_PROP = PROPS + 0x800n;
const TYPES = [0x09, 0x01, 0x08, 0x07, 0x03, 0x15, 0x34];
const DOOR = 1;
const WEAPON = 2;
const CRATE = 3;
const HOLDER = 4;
const SHIELD = 5;
const STAGE = 0x2c;

function stage(types = TYPES) {
    const p = fakePdProcess(BASE, 0x2000, new Map());
    p.ptr(BASE + BigInt(O.stagesetup.props), LIST);
    const at = types.map((_, i) =>
        types.slice(0, i).reduce((a, t) => a + BigInt(PD_COMMAND_BYTES[t] ?? 0), LIST),
    );
    const rec = (i: number, offset = 0) => (at[i] ?? 0n) + BigInt(offset);
    const propOf = (i: number) => PROPS + BigInt(i * 0x68);
    const hold = (i: number, parent: bigint, enabled: boolean) => {
        p.ptr(rec(i, O.defaultobj.prop), propOf(i));
        p.ptr(propOf(i) + BigInt(O.prop.parent), parent);
        p.u8(propOf(i) + BigInt(O.prop.flags), enabled ? 0x04 : 0);
    };
    types.forEach((type, i) => p.u8(rec(i, O.defaultobj.type), type));
    const put = (i: number, modelnum: number, pad: number) => {
        p.i16(rec(i, O.defaultobj.modelnum), modelnum);
        p.i16(rec(i, O.defaultobj.pad), pad);
        p.ptr(rec(i, O.defaultobj.model), 0x9000n);
        hold(i, 0n, true);
    };
    p.u8(PLAYER_PROP, 6);
    put(DOOR, 99, 6);
    put(WEAPON, 100, 7);
    put(CRATE, 101, -1);
    put(HOLDER, 102, 8);
    put(SHIELD, 103, 9);
    p.u8(propOf(HOLDER), 1);
    hold(CRATE, propOf(HOLDER), false);
    return {
        ...p,
        rec,
        propOf,
        hold,
        free: (i: number) => p.ptr(rec(i, O.defaultobj.prop), 0n),
    };
}

const reading = (p: ReturnType<typeof stage>) => {
    const reader = createPickupReader(p.memory, BASE);
    return (frame: number, stageNum = STAGE) => reader.read(stageNum, frame)?.map(x => x.state);
};

describe('createPickupReader', () => {
    it('names each pickup by its command and pad, passing over what is no pickup', () => {
        expect(createPickupReader(stage().memory, BASE).read(STAGE, 1)).toEqual([
            { index: WEAPON, pad: 7, state: 'there' },
            { index: CRATE, pad: -1, state: 'inside' },
            { index: SHIELD, pad: 9, state: 'there' },
        ]);
    });

    it('PICKUPS-02: reads one taken once the game frees it or gives it to the player, and keeps it so', () => {
        const p = stage();
        const poll = reading(p);
        expect(poll(1)).toEqual(['there', 'inside', 'there']);
        p.free(WEAPON);
        p.hold(SHIELD, PLAYER_PROP, false);
        expect(poll(2)).toEqual(['taken', 'inside', 'taken']);
        /* the game makes a guard's gun out of the freed record, on another pad */
        p.i16(p.rec(WEAPON, O.defaultobj.pad), 55);
        p.hold(WEAPON, 0n, true);
        expect(poll(3)).toEqual(['taken', 'inside', 'taken']);
        /* and out of one of the same model, as if it were lying there again */
        p.i16(p.rec(WEAPON, O.defaultobj.pad), 7);
        expect(poll(4)).toEqual(['taken', 'inside', 'taken']);
    });

    it('PICKUPS-02: a pickup freed with the crate it was in is gone, never taken', () => {
        const p = stage();
        const poll = reading(p);
        poll(1);
        p.free(CRATE);
        expect(poll(2)?.[1]).toBe('gone');
        expect(poll(3)?.[1]).toBe('gone');
    });

    it('a pickup that fell out of its crate can be taken', () => {
        const p = stage();
        const poll = reading(p);
        poll(1);
        p.hold(CRATE, 0n, true);
        expect(poll(2)?.[1]).toBe('there');
        p.free(CRATE);
        expect(poll(3)?.[1]).toBe('taken');
    });

    it('PICKUPS-02: a gun taken and its record reused between two polls is taken', () => {
        const p = stage();
        const poll = reading(p);
        poll(1);
        p.i16(p.rec(WEAPON, O.defaultobj.modelnum), 200);
        expect(poll(2)?.[0]).toBe('taken');
    });

    it('PICKUPS-02: a gun a guard picked up and dropped is not back in its place, and can be taken', () => {
        const p = stage();
        const poll = reading(p);
        poll(1);
        const guard = PROPS + 0x700n;
        p.u8(guard, 3);
        p.hold(WEAPON, guard, false);
        expect(poll(2)?.[0]).toBe('held');
        p.hold(WEAPON, 0n, true);
        expect(poll(3)?.[0]).toBe('dropped');
        expect(poll(4)?.[0]).toBe('dropped');
        p.free(WEAPON);
        expect(poll(5)?.[0]).toBe('taken');
    });

    it('PICKUPS-02: reads nothing as the mission ends and frees everything, never all taken', () => {
        const p = stage();
        const poll = reading(p);
        poll(1);
        [DOOR, WEAPON, CRATE, HOLDER, SHIELD].forEach(p.free);
        expect(poll(1)).toBeUndefined();
    });

    it('PICKUPS-02: keeps its ticks when a door is freed in play, as Skedar Ruins’ entrance is blown open', () => {
        const p = stage();
        const poll = reading(p);
        poll(1);
        p.free(WEAPON);
        poll(2);
        p.free(DOOR);
        expect(poll(3)).toEqual(['taken', 'inside', 'there']);
        p.free(SHIELD);
        expect(poll(4)).toEqual(['taken', 'inside', 'taken']);
    });

    it('PICKUPS-02: sees the end of a mission that has no door, as Crash Site has none', () => {
        const p = stage(TYPES.map(type => (type === 0x01 ? 0x03 : type)));
        const poll = reading(p);
        expect(poll(1)).toHaveLength(3);
        [DOOR, WEAPON, CRATE, HOLDER, SHIELD].forEach(p.free);
        expect(poll(2)).toBeUndefined();
    });

    it('starts again when the mission restarts, the stage changes or the player leaves', () => {
        const p = stage();
        const reader = createPickupReader(p.memory, BASE);
        const first = (frame: number, stageNum = STAGE) => reader.read(stageNum, frame)?.[0]?.state;
        const take = () => {
            p.free(WEAPON);
            expect(first(90)).toBe('taken');
            p.hold(WEAPON, 0n, true);
        };
        first(10);
        take();
        expect(first(91)).toBe('taken');
        expect(first(1)).toBe('there');
        take();
        expect(first(95, STAGE + 1)).toBe('there');
        expect(first(1)).toBe('there');
        take();
        reader.leave();
        expect(first(96)).toBe('there');
    });

    it('reads nothing while the stage loads: frame 0, no list yet, or a type the game has none of', () => {
        const p = stage();
        const poll = reading(p);
        expect(poll(0)).toBeUndefined();
        p.u8(p.rec(HOLDER, O.defaultobj.type), 0x10);
        expect(poll(1)).toBeUndefined();
        p.u8(p.rec(HOLDER, O.defaultobj.type), 0x03);
        p.ptr(BASE + BigInt(O.stagesetup.props), 0n);
        expect(poll(1)).toBeUndefined();
        p.ptr(BASE + BigInt(O.stagesetup.props), LIST);
        expect(poll(1)).toHaveLength(3);
    });

    it('PICKUPS-02: any failed read aborts the sample', () => {
        const p = stage();
        const reads = (failAt: number) => {
            let n = 0;
            const memory = {
                ...p.memory,
                read: (a: bigint, length: number) => {
                    return n++ === failAt ? null : p.memory.read(a, length);
                },
            };
            const result = createPickupReader(memory, BASE).read(STAGE, 1);
            return { n, result };
        };
        const { n, result } = reads(-1);
        expect(result).toHaveLength(3);
        /* the list pointer, seven commands, the records, their props, the parents, the fixtures */
        expect(n).toBe(12);
        for (let i = 0; i < n; i++) expect(reads(i).result, `read ${i}`).toBeNull();
    });

    it('aborts on a prop pointer far from the others, read while the game wrote it', () => {
        const p = stage();
        p.ptr(p.rec(SHIELD, O.defaultobj.prop), 0x7fff00000000n);
        expect(createPickupReader(p.memory, BASE).read(STAGE, 1)).toBeNull();
    });
});
