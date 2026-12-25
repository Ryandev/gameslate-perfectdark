import { describe, expect, it } from 'vitest';
import type { PdRawChr } from './actors.js';
import { createCarriedReader, placeCarried } from './carried.js';
import { fakePdProcess } from './fake-pd.js';
import { PD_COMMAND_BYTES, PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';
import { PROPFLAG_ENABLED } from './pickups.js';

const BASE = 0x100000n;
const SETUP = BASE;
const LIST = BASE + 0x100n;
const BED_PROP = BASE + 0x800n;
const ESCAPE = 0x19;
const DEFECTION = 0x30;
const DOOR = 0x01;
const HOVERPROP = 0x35;
const END = 0x34;
const ELVIS = 0x22;

/* the stage's list: a door, another hover bed, the one with Elvis on it */
function escape() {
    const p = fakePdProcess(BASE, 0x1000, new Map());
    p.ptr(SETUP + BigInt(O.stagesetup.props), LIST);
    let at = LIST;
    const command = (type: number, modelnum: number, pad: number) => {
        const here = at;
        p.u8(here + BigInt(O.defaultobj.type), type);
        p.i16(here + BigInt(O.defaultobj.modelnum), modelnum);
        p.i16(here + BigInt(O.defaultobj.pad), pad);
        at += BigInt(PD_COMMAND_BYTES[type] ?? 4);
        return here;
    };
    command(DOOR, 0x33, 0x3bd);
    command(HOVERPROP, 0x33, 0x122);
    const bed = command(HOVERPROP, 0x33, 0x3bd);
    command(END, 0, 0);
    const setProp = (to: bigint) => p.ptr(bed + BigInt(O.defaultobj.prop), to);
    const setEnabled = (on: boolean) =>
        p.u8(BED_PROP + BigInt(O.prop.flags), on ? PROPFLAG_ENABLED : 0);
    const moveTo = (x: number, y: number, z: number, room: number) => {
        [x, y, z].forEach((v, i) => p.f32(BED_PROP + BigInt(O.prop.pos + i * 4), v));
        p.i16(BED_PROP + BigInt(O.prop.rooms), room);
    };
    setProp(BED_PROP);
    setEnabled(true);
    moveTo(10, 20, 30, 5);
    return { reader: createCarriedReader(p.memory, SETUP), p, setProp, setEnabled, moveTo };
}

const chr = (chrnum: number): PdRawChr => ({
    chrnum,
    headnum: 5,
    actionType: 1,
    bodynum: 0x57,
    hidden: 0,
    chrflags: 0,
    team: 0x10,
    damage: 0,
    maxDamage: 4,
    propType: 3,
    enabled: true,
    pos: { x: 1000, y: 0, z: 2000 },
    roomId: 9,
});
const where = (people: PdRawChr[]) => people.map(c => [c.chrnum, c.pos.x, c.roomId]);

describe('PEOPLE-03: Escape’s Elvis is on the bed Joanna pushes', () => {
    it('is where the bed is, and moves with it, never where his character waits', () => {
        const { reader, moveTo } = escape();
        const people = [chr(ELVIS), chr(0x21)];
        const first = reader.read(ESCAPE, 10) ?? undefined;
        expect(where(placeCarried(people, first))).toEqual([
            [ELVIS, 10, 5],
            [0x21, 1000, 9],
        ]);
        moveTo(400, 20, 30, -1);
        const next = reader.read(ESCAPE, 11) ?? undefined;
        expect(where(placeCarried(people, next))[0]).toEqual([ELVIS, 400, undefined]);
    });

    it('is on his own feet once the mission takes the bed out of the level', () => {
        const { reader, setEnabled, setProp } = escape();
        setEnabled(false);
        expect(reader.read(ESCAPE, 10)).toEqual({ chrnum: ELVIS, kind: 'themselves' });
        setProp(0n);
        const gone = reader.read(ESCAPE, 11) ?? undefined;
        expect(where(placeCarried([chr(ELVIS)], gone))).toEqual([[ELVIS, 1000, 9]]);
    });

    it('is left out while the mission’s list isn’t there to say where the bed is', () => {
        const { reader, p } = escape();
        expect(where(placeCarried([chr(ELVIS)], reader.read(ESCAPE, 0) ?? undefined))).toEqual([]);
        p.ptr(SETUP + BigInt(O.stagesetup.props), 0n);
        expect(where(placeCarried([chr(ELVIS)], reader.read(ESCAPE, 3) ?? undefined))).toEqual([]);
    });

    it('reads nothing in a mission that carries nobody', () => {
        const { reader } = escape();
        expect(reader.read(DEFECTION, 10)).toBeUndefined();
        expect(where(placeCarried([chr(ELVIS)], undefined))).toEqual([[ELVIS, 1000, 9]]);
    });

    it('aborts the sample when the list, the bed or its place can’t be read', () => {
        const list = escape();
        list.p.ptr(SETUP + BigInt(O.stagesetup.props), 0xdead0000n);
        expect(list.reader.read(ESCAPE, 10)).toBeNull();
        const bed = escape();
        bed.setProp(0xdead0000n);
        expect(bed.reader.read(ESCAPE, 10)).toBeNull();
    });
});
