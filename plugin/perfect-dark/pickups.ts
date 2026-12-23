/*
 * A stage's placed pickups and the game's record that one was taken, shared by the map's pins
 * (map/pickup-pins.ts) and the reader (pickup-reader.ts). The setup file's props commands are the
 * objects themselves: the stage loads the list (g_StageSetup.props) and the game writes each
 * object's state into its own record, so a command's index names the same object in the ROM and
 * in memory. (The pins come from the NTSC 1.1 ROM and the PC port may run the PAL one: every
 * stage's pickups were compared on 2026-12-23, and they are the same commands at the same indexes.)
 *
 * Taking one (propPickupByPlayer, propobj.c) leaves one of two marks:
 * - freed: an untagged object ends in objFree, which sets obj->prop to NULL;
 * - held: a key, a tagged object or one with its own name is given to the player
 *   (TICKOP_GIVETOPLAYER, prop.c), its prop reparented to the player's.
 * What else empties a place:
 * - a script's disable_object (aiDisableObj, chraicommands.c) leaves the prop with no parent and
 *   PROPFLAG_ENABLED clear;
 * - destroyed or replaced, an object is freed with OBJHFLAG_DELETING or OBJH2FLAG_DESTROYED set;
 * - never set up (another difficulty's: setupCreateProps, setup.c), it has neither prop nor model:
 *   objFree clears the prop and leaves the model;
 * - freed with what held it (objFree frees a prop's children, with no mark): the reader tells it
 *   by where the object last was.
 */

/** OBJTYPE_* (constants.h) of what a player picks up unless its flags say otherwise
 * (objTestForPickup, propobj.c). */
export const OBJTYPE = {
    key: 0x04,
    ammoCrate: 0x07,
    weapon: 0x08,
    multiAmmoCrate: 0x14,
    shield: 0x15,
} as const;
export const PICKUP_TYPES: ReadonlySet<number> = new Set(Object.values(OBJTYPE));

/* OBJFLAG_*, OBJFLAG2_*, OBJHFLAG_*, OBJH2FLAG_*, PROPFLAG_* and PROPTYPE_* (constants.h) */
export const OBJFLAG_ASSIGNEDTOCHR = 0x4000;
export const OBJFLAG_INSIDEANOTHEROBJ = 0x8000;
export const OBJFLAG_UNCOLLECTABLE = 0x100000;
export const OBJFLAG2_INVISIBLE = 0x80000;
export const OBJHFLAG_DELETING = 0x4;
export const OBJH2FLAG_DESTROYED = 0x40;
export const PROPFLAG_ENABLED = 0x04;
export const PROPTYPE_OBJ = 1;
export const PROPTYPE_PLAYER = 6;

/** Whether the setup leaves the object out at a difficulty (setupCreateProps' diffflag). */
export const isLeftOutAt = (flags2: number, difficulty: number): boolean =>
    (flags2 & (1 << (difficulty + 4))) !== 0;

/** A pickup's record as read. */
export interface PickupRecord {
    hasModel: boolean;
    hidden: number;
    hidden2: number;
    /** obj->prop, when it has one: whether it is enabled, and its parent's type (PROPTYPE_*) */
    prop: { enabled: boolean; parentType: number | undefined } | undefined;
}

/** `there`: where the stage put it. `inside`: still in the crate it was put in. `held`: another
 * character has it. `dropped`: one had it, and it lies somewhere else now. */
export type PickupState = 'there' | 'inside' | 'taken' | 'held' | 'dropped' | 'gone';

export function pickupState({ hasModel, hidden, hidden2, prop }: PickupRecord): PickupState {
    if (!prop) {
        const removed = (hidden & OBJHFLAG_DELETING) !== 0 || (hidden2 & OBJH2FLAG_DESTROYED) !== 0;
        return hasModel && !removed ? 'taken' : 'gone';
    }
    if (prop.parentType === PROPTYPE_PLAYER) return 'taken';
    if (prop.parentType === PROPTYPE_OBJ) return 'inside';
    if (prop.parentType !== undefined) return 'held';
    return prop.enabled ? 'there' : 'gone';
}

/** One placed pickup as the pins and the reader name it: its command's index and its pad field.
 * The pad is in the name because the game reuses a taken weapon's record for another weapon
 * (weaponCreate, propobj.c), whose pad differs: a reader that starts after that reports another
 * name, and the pin reads as not tracked rather than as still there. */
export interface PickupName {
    stageId: string;
    index: number;
    pad: number;
}
const nameOf = ({ stageId, index, pad }: PickupName): string =>
    `${stageId}-${index}-${pad < 0 ? 'none' : pad}`;
/** Set when the player took it, clear while it wasn't. */
export const pickupTakenFlag = (p: PickupName): string => `taken-${nameOf(p)}`;
/** Set when it isn't at its place and the player didn't take it. */
export const pickupGoneFlag = (p: PickupName): string => `gone-${nameOf(p)}`;

/** What a poll reports of one pickup. */
export interface PdPickup {
    index: number;
    pad: number;
    state: PickupState;
}

export function pickupFlags(
    stageId: string,
    pickups: readonly PdPickup[],
): Record<string, boolean> {
    return Object.fromEntries(
        pickups.flatMap(({ index, pad, state }) => {
            const name = { stageId, index, pad };
            return [
                [pickupTakenFlag(name), state === 'taken'],
                [pickupGoneFlag(name), state === 'gone' || state === 'held' || state === 'dropped'],
            ];
        }),
    );
}
