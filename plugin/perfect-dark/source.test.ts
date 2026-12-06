import { describe, expect, it } from 'vitest';
import { PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';
import { readChrSlots, readInventoryList } from './source.js';
import { fakePdProcess } from './fake-pd.js';

const BASE = 0x100000n;
const STRIDE = 0x40n;

/* invitems laid out at BASE + i*STRIDE; next[i] is the index linked to (null = 0 pointer). */
function inventory(items: Array<{ type: number; weapon: number; next: number | null }>) {
    const p = fakePdProcess(BASE, items.length * Number(STRIDE), new Map());
    items.forEach((it, i) => {
        const at = BASE + BigInt(i) * STRIDE;
        p.i32(at + BigInt(O.invitem.type), it.type);
        if (it.type === 1) p.i16(at + BigInt(O.invitem.weap_weapon1), it.weapon);
        else p.i32(at + BigInt(O.invitem.weap_weapon1), it.weapon);
        p.ptr(at + BigInt(O.invitem.next), it.next === null ? 0n : BASE + BigInt(it.next) * STRIDE);
    });
    return p.memory;
}

describe('readInventoryList', () => {
    it('walks the circular list once, keeping weapon numbers of weapon and dual items', () => {
        const r = inventory([
            { type: 1, weapon: 2, next: 1 },
            { type: 2, weapon: 99, next: 2 },
            { type: 3, weapon: 5, next: 0 },
        ]);
        expect(readInventoryList(r, BASE)).toEqual([2, 5]);
    });

    it('stops after 32 items on a corrupt, never-closing chain', () => {
        const n = 40;
        const r = inventory(
            Array.from({ length: n }, (_, i) => ({
                type: 1,
                weapon: i + 1,
                next: i + 1 < n ? i + 1 : null,
            })),
        );
        expect(readInventoryList(r, BASE)).toHaveLength(32);
    });

    /* Regression: a link it couldn't read ended the walk, and the items before it passed as the list. */
    it('gives null, not a partial list, when a link points where it cannot read', () => {
        const r = inventory([
            { type: 1, weapon: 1, next: 1 },
            { type: 1, weapon: 2, next: 7 },
        ]);
        expect(readInventoryList(r, BASE)).toBeNull();
    });

    it('reads a null head as an empty list', () => {
        expect(readInventoryList(inventory([]), 0n)).toEqual([]);
    });

    it('stops on a loop that skips the head', () => {
        const r = inventory([
            { type: 1, weapon: 1, next: 1 },
            { type: 1, weapon: 2, next: 2 },
            { type: 1, weapon: 3, next: 1 },
        ]);
        expect(readInventoryList(r, BASE)).toEqual([1, 2, 3]);
    });
});

describe('readChrSlots', () => {
    it('reads active g_ChrSlots entries and skips Joanna and model-less slots', () => {
        const chrSlotsSym = BASE;
        const numChrSlotsSym = BASE + 0x10n;
        const slotsBase = BASE + 0x100n;
        const prop0 = BASE + 0x1000n;
        const propJoanna = BASE + 0x1100n;
        const p = fakePdProcess(BASE, 0x1400, new Map());

        p.ptr(chrSlotsSym, slotsBase);
        p.i32(numChrSlotsSym, 3);

        /* slot 0: active guard */
        const s0 = slotsBase;
        p.i16(s0 + BigInt(O.chrdata.chrnum), 7);
        p.i8(s0 + BigInt(O.chrdata.actiontype), 1);
        p.i16(s0 + BigInt(O.chrdata.bodynum), 0x6e);
        p.ptr(s0 + BigInt(O.chrdata.prop), prop0);
        p.ptr(s0 + BigInt(O.chrdata.model), 0x200000n);
        p.u8(s0 + BigInt(O.chrdata.team), 0x02);
        p.i16(s0 + BigInt(O.chrdata.floorroom), 5);

        const p0 = prop0;
        p.u8(p0 + BigInt(O.prop.type), 3);
        p.f32(p0 + BigInt(O.prop.pos + 0), 120);
        p.f32(p0 + BigInt(O.prop.pos + 4), 10);
        p.f32(p0 + BigInt(O.prop.pos + 8), -40);
        p.i16(p0 + BigInt(O.prop.rooms), 9);

        /* slot 1: Joanna's own prop -> skipped */
        const s1 = s0 + BigInt(O.chrdata.size);
        p.i16(s1 + BigInt(O.chrdata.chrnum), 0);
        p.ptr(s1 + BigInt(O.chrdata.prop), propJoanna);
        p.ptr(s1 + BigInt(O.chrdata.model), 0x200000n);

        /* slot 2: unused chrnum = -1 -> skipped */
        const s2 = s1 + BigInt(O.chrdata.size);
        p.i16(s2 + BigInt(O.chrdata.chrnum), -1);

        const reader = p.memory;

        expect(readChrSlots(reader, chrSlotsSym, numChrSlotsSym, propJoanna)).toEqual([
            {
                chrnum: 7,
                headnum: 0,
                actionType: 1,
                bodynum: 0x6e,
                hidden: 0,
                hidden2: 0,
                chrflags: 0,
                team: 0x02,
                propType: 3,
                pos: { x: 120, y: 10, z: -40 },
                roomId: 9,
            },
        ]);
    });
});
