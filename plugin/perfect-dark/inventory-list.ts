/* What Joanna carries: player->weapons, as the game's own inventory menu lists it. */
import type { Bytes } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';

const INVITEM_BYTES = 0x20;
const TEXTOVERRIDE_BYTES = 0x30;
/* enough of a prop and of the object it is for the fields read here */
const PROP_HEAD_BYTES = 0x10;
const OBJ_HEAD_BYTES = 0x50;
/*
 * The list's nodes live in player->equipment, equipmaxitems long: invInit (invreset.c) sets it to
 * 30 + setupCountCommandType(OBJTYPE_LINKGUNS) (setup.c), and no stage setup has more than 2
 * link_guns commands (setupeld.c, setuplee.c, setupwax.c). Outside 30..32 the count isn't real.
 */
const MIN_EQUIP_ITEMS = 30;
const MAX_EQUIP_ITEMS = 32;
/* a bound on the renames one stage's setup makes: the most any has is 9 (setuplip.c) */
const MAX_OVERRIDES = 64;
/* invitem.type */
const INVITEMTYPE_WEAP = 1;
const INVITEMTYPE_PROP = 2;
const INVITEMTYPE_DUAL = 3;
/* constants.h */
const PROPTYPE_OBJ = 1;
const PROPTYPE_WEAPON = 4;
const OBJHFLAG_HASTEXTOVERRIDE = 0x400;
const OBJFLAG2_INVHIDDEN = 0x40000;
/** Pointers below this are null-ish, never a heap list head. */
export const MIN_HEAP_POINTER = 0x10000n;

type InventoryWalk = { nums: number[] } | { unread: string };

/* The weapon number a mission's script names an object by (invGetTextOverrideForObj, inv.c), 0
 * when it names it by none; null when the list can't be read. */
function namedWeapon(reader: GameMemory, overrides: bigint, obj: bigint): number | null {
    let cur = overrides;
    for (let i = 0; i < MAX_OVERRIDES; i++) {
        if (cur <= MIN_HEAP_POINTER) return 0;
        const override = reader.read(cur, TEXTOVERRIDE_BYTES);
        if (!override) return null;
        if (override.readBigUInt64LE(O.textoverride.obj) === obj)
            return override.readInt32LE(O.textoverride.weapon);
        cur = override.readBigUInt64LE(O.textoverride.next);
    }
    return null;
}

/* What the game's menu lists a carried object as (invGetItemByIndex, inv.c): a key card, a
 * disguise, a mission's own item. 0 when the menu doesn't list it; null when it can't be read. */
function objectWeapon(reader: GameMemory, propPtr: bigint, overrides: bigint): number | null {
    if (propPtr <= MIN_HEAP_POINTER) return 0;
    const prop = reader.read(propPtr, PROP_HEAD_BYTES);
    if (!prop) return null;
    const objPtr = prop.readBigUInt64LE(O.prop.obj);
    if (objPtr <= MIN_HEAP_POINTER) return 0;
    const obj = reader.read(objPtr, OBJ_HEAD_BYTES);
    if (!obj) return null;
    const type = prop.readUInt8(O.prop.type);
    const isListed =
        (type === PROPTYPE_WEAPON &&
            (obj.readUInt32LE(O.defaultobj.hidden) & OBJHFLAG_HASTEXTOVERRIDE) !== 0) ||
        (type === PROPTYPE_OBJ &&
            (obj.readUInt32LE(O.defaultobj.flags2) & OBJFLAG2_INVHIDDEN) === 0);
    return isListed ? namedWeapon(reader, overrides, objPtr) : 0;
}

function itemWeapon(reader: GameMemory, item: Bytes, overrides: bigint): number | null {
    switch (item.readInt32LE(O.invitem.type)) {
        case INVITEMTYPE_WEAP:
            return item.readInt16LE(O.invitem.weap_weapon1);
        case INVITEMTYPE_DUAL:
            return item.readInt32LE(O.invitem.weap_weapon1);
        case INVITEMTYPE_PROP:
            return objectWeapon(reader, item.readBigUInt64LE(O.invitem.prop), overrides);
        default:
            return 0;
    }
}

interface InventoryList {
    head: bigint;
    maxItems: number;
    overrides: bigint;
}

/* One walk of the circle from its head, at most `maxItems` nodes. */
function walkInventoryList(
    reader: GameMemory,
    { head, maxItems, overrides }: InventoryList,
): InventoryWalk {
    const nums: number[] = [];
    const visited = new Set<bigint>();
    let cur = head;
    while (visited.size < maxItems) {
        if (!reader.isValidRange(cur, INVITEM_BYTES))
            return { unread: `item ${visited.size + 1} can't be read` };
        visited.add(cur);
        const item = reader.read(cur, INVITEM_BYTES);
        if (!item) return { unread: `item ${visited.size} can't be read` };
        const wnum = itemWeapon(reader, item, overrides);
        if (wnum === null) return { unread: `the object of item ${visited.size} can't be read` };
        if (wnum > 0) nums.push(wnum);
        const next = item.readBigUInt64LE(O.invitem.next);
        if (next === head) return { nums };
        if (next === 0n) return { unread: `item ${visited.size} links to null` };
        if (visited.has(next))
            return { unread: `item ${visited.size} links to an earlier item, not the head` };
        cur = next;
    }
    return { unread: `no way back to the head after ${maxItems} items` };
}

/*
 * The circular player->weapons list, which also holds gadgets, and the objects a mission has
 * Joanna carry. A link that can't be
 * read, or a chain that never comes back to the head (a null link, a loop past it, more items than
 * the equipment array holds), gives null (unread), not the items walked so far as if they were the
 * whole list. invInsertItem (inv.c) relinks the circle while the game runs, so a broken walk is
 * walked once more before it counts, and the reason is logged.
 */
export function readInventoryList(
    reader: GameMemory,
    head: bigint,
    equipMaxItems: number,
    overrides: bigint,
): number[] | null {
    if (head <= MIN_HEAP_POINTER) return [];
    if (equipMaxItems < MIN_EQUIP_ITEMS || equipMaxItems > MAX_EQUIP_ITEMS) {
        reader.log?.(`inventory list unread: equipmaxitems ${equipMaxItems} is outside 30..32`);
        return null;
    }
    const list = { head, maxItems: equipMaxItems, overrides };
    const first = walkInventoryList(reader, list);
    if ('nums' in first) return first.nums;
    const second = walkInventoryList(reader, list);
    if ('nums' in second) return second.nums;
    reader.log?.(`inventory list unread twice: ${first.unread}; then ${second.unread}`);
    return null;
}
