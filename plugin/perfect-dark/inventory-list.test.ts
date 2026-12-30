import type { GameMemory } from '@mabelguide/sdk/plugin';
import { describe, expect, it } from 'vitest';
import { PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';
import { readInventoryList } from './inventory-list.js';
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
        expect(readInventoryList(r, BASE, EQUIP, 0n)).toEqual([2, 5]);
    });

    /* Regression: a chain that never closed gave its first 32 items as the whole inventory. */
    it('gives null, with the reason logged, on a chain longer than the equipment array', () => {
        const { memory, logged } = logging(inventory(circle(40)));
        expect(readInventoryList(memory, BASE, 32, 0n)).toBeNull();
        expect(logged).toEqual([
            'inventory list unread twice: no way back to the head after 32 items; then no way back to the head after 32 items',
        ]);
    });

    it('walks as far as equipmaxitems says the equipment array holds, and no further', () => {
        expect(readInventoryList(inventory(circle(32)), BASE, 32, 0n)).toHaveLength(32);
        expect(readInventoryList(inventory(circle(33)), BASE, 32, 0n)).toBeNull();
        expect(readInventoryList(inventory(circle(31)), BASE, 31, 0n)).toHaveLength(31);
        expect(readInventoryList(inventory(circle(31)), BASE, 30, 0n)).toBeNull();
    });

    it('gives null, logged, when equipmaxitems is no count invInit sets', () => {
        for (const bad of [0, 29, 33, -1]) {
            const { memory, logged } = logging(inventory(circle(3)));
            expect(readInventoryList(memory, BASE, bad, 0n)).toBeNull();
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
        expect(readInventoryList(memory, BASE, EQUIP, 0n)).toBeNull();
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
        expect(readInventoryList(logged, BASE, EQUIP, 0n)).toEqual([1, 2, 3]);
        expect(torn).toBe(false);
        expect(lines).toEqual([]);
    });

    /* Regression: a link it couldn't read ended the walk, and the items before it passed as the list. */
    it('gives null, not a partial list, when a link points where it cannot read', () => {
        const r = inventory([
            { type: 1, weapon: 1, next: 1 },
            { type: 1, weapon: 2, next: 7 },
        ]);
        expect(readInventoryList(r, BASE, EQUIP, 0n)).toBeNull();
    });

    it('reads a null head as an empty list', () => {
        expect(readInventoryList(inventory([]), 0n, EQUIP, 0n)).toEqual([]);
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
        expect(readInventoryList(memory, BASE, EQUIP, 0n)).toBeNull();
        expect(logged).toEqual([
            'inventory list unread twice: item 3 links to an earlier item, not the head; then item 3 links to an earlier item, not the head',
        ]);
    });
});

describe('VALUES-05: the objects a mission has Joanna carry', () => {
    const PROP = BASE + 0x100n;
    const OBJ = BASE + 0x200n;
    const OVERRIDE = BASE + 0x300n;
    const NEXT = BASE + 0x380n;
    const [IS_OBJ, IS_WEAPON] = [1, 4];
    const [KEY_CARD, BOMB] = [0x45, 0x3c];
    /* one carried object, named by the second of the stage's two renames */
    const carrying = (type: number, { hidden = 0, flags2 = 0 } = {}) => {
        const p = fakePdProcess(BASE, 0x400, new Map());
        p.i32(BASE + BigInt(O.invitem.type), 2);
        p.ptr(BASE + BigInt(O.invitem.prop), PROP);
        p.ptr(nextAt(0), BASE);
        p.u8(PROP + BigInt(O.prop.type), type);
        p.ptr(PROP + BigInt(O.prop.obj), OBJ);
        p.u32(OBJ + BigInt(O.defaultobj.hidden), hidden);
        p.u32(OBJ + BigInt(O.defaultobj.flags2), flags2);
        p.ptr(OVERRIDE + BigInt(O.textoverride.obj), OBJ + 0x50n);
        p.i32(OVERRIDE + BigInt(O.textoverride.weapon), 0x36);
        p.ptr(OVERRIDE + BigInt(O.textoverride.next), NEXT);
        p.ptr(NEXT + BigInt(O.textoverride.obj), OBJ);
        p.i32(NEXT + BigInt(O.textoverride.weapon), type === IS_OBJ ? KEY_CARD : BOMB);
        return p;
    };
    const read = (p: ReturnType<typeof carrying>, overrides = OVERRIDE) =>
        readInventoryList(p.memory, BASE, EQUIP, overrides);

    it('VALUES-05: lists a key card, and a weapon the mission has named, by its name', () => {
        expect(read(carrying(IS_OBJ))).toEqual([KEY_CARD]);
        expect(read(carrying(IS_WEAPON, { hidden: 0x400 }))).toEqual([BOMB]);
    });

    it("VALUES-05: leaves out what the game's menu does, and an object no one named", () => {
        expect(read(carrying(IS_OBJ, { flags2: 0x40000 }))).toEqual([]);
        expect(read(carrying(IS_WEAPON))).toEqual([]);
        expect(read(carrying(3, { hidden: 0x400 }))).toEqual([]);
        expect(read(carrying(IS_OBJ), 0n)).toEqual([]);
        const gone = carrying(IS_OBJ);
        gone.ptr(PROP + BigInt(O.prop.obj), 0n);
        expect(read(gone)).toEqual([]);
    });

    it('is unread, not without it, when any of what names it is', () => {
        for (const at of [PROP, OBJ, OVERRIDE, NEXT]) {
            const p = carrying(IS_OBJ);
            const { memory, logged } = logging({
                ...p.memory,
                read: (a, n) => (a === at ? null : p.memory.read(a, n)),
            });
            expect(readInventoryList(memory, BASE, EQUIP, OVERRIDE), String(at)).toBeNull();
            expect(logged).toEqual([
                "inventory list unread twice: the object of item 1 can't be read; then the object of item 1 can't be read",
            ]);
        }
        /* renames linked in a circle */
        const p = carrying(IS_OBJ);
        p.ptr(NEXT + BigInt(O.textoverride.obj), 0n);
        p.ptr(NEXT + BigInt(O.textoverride.next), OVERRIDE);
        expect(read(p)).toBeNull();
    });
});
