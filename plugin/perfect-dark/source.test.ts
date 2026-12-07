import type { GameMemory } from '@gameslate/sdk/plugin';
import { describe, expect, it } from 'vitest';
import { PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';
import { readChrSlots, readInventoryList } from './source.js';
import { fakePdProcess } from './fake-pd.js';

const BASE = 0x100000n;
const STRIDE = 0x40n;

type Item = { type: number; weapon: number; next: number | null };
const itemAt = (i: number) => BASE + BigInt(i) * STRIDE;
const nextAt = (i: number) => itemAt(i) + BigInt(O.invitem.next);

/* invitems laid out at BASE + i*STRIDE; next[i] is the index linked to (null = 0 pointer). */
function inventoryProcess(items: Item[]) {
    const p = fakePdProcess(BASE, items.length * Number(STRIDE), new Map());
    items.forEach((it, i) => {
        const at = itemAt(i);
        p.i32(at + BigInt(O.invitem.type), it.type);
        if (it.type === 1) p.i16(at + BigInt(O.invitem.weap_weapon1), it.weapon);
        else p.i32(at + BigInt(O.invitem.weap_weapon1), it.weapon);
        p.ptr(nextAt(i), it.next === null ? 0n : itemAt(it.next));
    });
    return p;
}
const inventory = (items: Item[]) => inventoryProcess(items).memory;
/* n weapons linked in one circle back to item 0 */
const circle = (n: number): Item[] =>
    Array.from({ length: n }, (_, i) => ({ type: 1, weapon: i + 1, next: (i + 1) % n }));
/* invInit's count on a stage with no linked guns (invreset.c) */
const EQUIP = 30;

function logging(memory: GameMemory) {
    const logged: string[] = [];
    return { memory: { ...memory, log: (m: string) => logged.push(m) }, logged };
}

describe('readInventoryList', () => {
    it('walks the circular list once, keeping weapon numbers of weapon and dual items', () => {
        const r = inventory([
            { type: 1, weapon: 2, next: 1 },
            { type: 2, weapon: 99, next: 2 },
            { type: 3, weapon: 5, next: 0 },
        ]);
        expect(readInventoryList(r, BASE, EQUIP)).toEqual([2, 5]);
    });

    /* Regression: a chain that never closed gave its first 32 items as the whole inventory. */
    it('gives null, with the reason logged, on a chain longer than the equipment array', () => {
        const { memory, logged } = logging(inventory(circle(40)));
        expect(readInventoryList(memory, BASE, 32)).toBeNull();
        expect(logged).toEqual([
            'inventory list unread twice: no way back to the head after 32 items; then no way back to the head after 32 items',
        ]);
    });

    it('walks as far as equipmaxitems says the equipment array holds, and no further', () => {
        expect(readInventoryList(inventory(circle(32)), BASE, 32)).toHaveLength(32);
        expect(readInventoryList(inventory(circle(33)), BASE, 32)).toBeNull();
        expect(readInventoryList(inventory(circle(31)), BASE, 31)).toHaveLength(31);
        expect(readInventoryList(inventory(circle(31)), BASE, 30)).toBeNull();
    });

    it('gives null, logged, when equipmaxitems is no count invInit sets', () => {
        for (const bad of [0, 29, 33, -1]) {
            const { memory, logged } = logging(inventory(circle(3)));
            expect(readInventoryList(memory, BASE, bad)).toBeNull();
            expect(logged).toEqual([
                `inventory list unread: equipmaxitems ${bad} is outside 30..32`,
            ]);
        }
    });

    it('gives null on a chain that ends in a null link', () => {
        const { memory, logged } = logging(
            inventory([
                { type: 1, weapon: 1, next: 1 },
                { type: 1, weapon: 2, next: null },
            ]),
        );
        expect(readInventoryList(memory, BASE, EQUIP)).toBeNull();
        expect(logged).toEqual([
            'inventory list unread twice: item 2 links to null; then item 2 links to null',
        ]);
    });

    /* invInsertItem relinks the circle while the game runs: one broken walk can be a torn read. */
    it('walks once more when a link is broken on the first walk only', () => {
        const p = inventoryProcess(circle(3));
        let torn = true;
        const memory: GameMemory = {
            ...p.memory,
            read(at, n) {
                if (!torn || at !== itemAt(1)) return p.memory.read(at, n);
                torn = false;
                p.ptr(nextAt(1), 0n);
                const mid = p.memory.read(at, n);
                p.ptr(nextAt(1), itemAt(2));
                return mid;
            },
        };
        const { memory: logged, logged: lines } = logging(memory);
        expect(readInventoryList(logged, BASE, EQUIP)).toEqual([1, 2, 3]);
        expect(torn).toBe(false);
        expect(lines).toEqual([]);
    });

    /* Regression: a link it couldn't read ended the walk, and the items before it passed as the list. */
    it('gives null, not a partial list, when a link points where it cannot read', () => {
        const r = inventory([
            { type: 1, weapon: 1, next: 1 },
            { type: 1, weapon: 2, next: 7 },
        ]);
        expect(readInventoryList(r, BASE, EQUIP)).toBeNull();
    });

    it('reads a null head as an empty list', () => {
        expect(readInventoryList(inventory([]), 0n, EQUIP)).toEqual([]);
    });

    /* Regression: a loop that skipped the head passed the items on it as the whole inventory. */
    it('gives null, with the reason logged, on a loop that skips the head', () => {
        const { memory, logged } = logging(
            inventory([
                { type: 1, weapon: 1, next: 1 },
                { type: 1, weapon: 2, next: 2 },
                { type: 1, weapon: 3, next: 1 },
            ]),
        );
        expect(readInventoryList(memory, BASE, EQUIP)).toBeNull();
        expect(logged).toEqual([
            'inventory list unread twice: item 3 links to an earlier item, not the head; then item 3 links to an earlier item, not the head',
        ]);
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
