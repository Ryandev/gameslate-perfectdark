/*! Derived from the Perfect Dark decompilation's src/include/props.h, src/include/intro.h,
 * src/game/setuputils.c (setupGetCmdLength), src/game/setup.c and src/game/player.c
 * (https://github.com/fgsfdsfgs/perfect_dark, MIT, Copyright (c) 2022 Ryan Dwyer) */
import { scanAiList, type AiListRefs } from './ai-list.js';
import { u32 } from './level-files.js';
import {
    OBJFLAG_ASSIGNEDTOCHR,
    OBJFLAG_INSIDEANOTHEROBJ,
    OBJTYPE,
    PICKUP_TYPES,
} from '../pickups.js';

/*
 * A stage's setup file (`Usetup<code>Z`), unpacked: what the map needs from its props list (the
 * objectives, tagged props and characters and the pads they stand on), its intro (where the
 * player spawns) and its AI lists. Every pointer in the file is an offset from its start.
 */

/* struct stagesetup: waypoints, waygroups, cover, intro, props, paths, ailists, padfiledata */
const INTRO_PTR = 0x0c;
const PROPS_PTR = 0x10;
const AILISTS_PTR = 0x18;

const OBJTYPE_CHR = 0x09;
const OBJTYPE_TAG = 0x16;
const OBJTYPE_BEGINOBJECTIVE = 0x17;
const OBJTYPE_ENDOBJECTIVE = 0x18;
const OBJECTIVETYPE_COMPFLAGS = 0x1a;
const OBJTYPE_END = 0x34;
/* objective criteria naming a tagged prop (destroy, collect, throw, holograph) or a room */
const OBJECTIVE_OBJ_CRITERIA = new Set([0x19, 0x1c, 0x1d, 0x1e]);
const OBJECTIVETYPE_ENTERROOM = 0x20;
/* where a weapon's number (u8) and an ammo crate's type (s32) sit in the file: the first words
 * after the object's own (propobj's weapon() and ammocrate() macros, props.h) */
const OBJ_DETAIL = 0x5c;

/* Words per props command (setupGetCmdLength), counted from props.h's macros; tank is 32. */
const PROP_WORDS: Readonly<Record<number, number>> = {
    0x01: 55,
    0x02: 2,
    0x03: 23,
    0x04: 24,
    0x06: 49,
    0x07: 24,
    0x08: 26,
    0x09: 11,
    0x0a: 53,
    0x0b: 140,
    0x0d: 43,
    0x0e: 2,
    0x0f: 23,
    0x11: 23,
    0x13: 5,
    0x14: 42,
    0x15: 26,
    0x16: 4,
    0x17: 4,
    0x18: 1,
    0x19: 2,
    0x1a: 2,
    0x1b: 2,
    0x1c: 2,
    0x1d: 2,
    0x1e: 4,
    0x1f: 1,
    0x20: 2,
    0x21: 4,
    0x22: 1,
    0x23: 4,
    0x24: 23,
    0x25: 10,
    0x26: 4,
    0x2a: 24,
    0x2b: 23,
    0x2c: 4,
    0x2d: 32,
    0x2e: 7,
    0x2f: 26,
    0x30: 37,
    0x31: 5,
    0x32: 4,
    0x33: 56,
    0x35: 39,
    0x36: 29,
    0x37: 38,
    0x38: 3,
    0x39: 58,
    0x3a: 26,
    0x3b: 27,
};
/* commands that start with defaultobj, whose second word holds the model and the pad */
const PLACED_OBJECTS = new Set([
    0x01, 0x03, 0x04, 0x06, 0x07, 0x08, 0x0a, 0x0b, 0x0d, 0x0f, 0x11, 0x14, 0x15, 0x24, 0x2a, 0x2b,
    0x2f, 0x30, 0x33, 0x35, 0x36, 0x37, 0x39, 0x3a, 0x3b,
]);

/* intro commands' lengths in words (player.c's walk); others are one word */
const INTRO_SPAWN = 0;
const INTRO_END = 12;
const INTRO_WORDS: Readonly<Record<number, number>> = {
    0: 3,
    1: 4,
    2: 4,
    3: 8,
    4: 2,
    5: 2,
    6: 10,
    9: 3,
    10: 3,
    11: 2,
};
/* sanity bounds: no stage has more commands */
const MAX_COMMANDS = 10_000;

export interface SetupObjective {
    /** obj_<index> */
    index: number;
    /** tag ids of the props it names (destroy, collect, throw, holograph), in order */
    objs: number[];
    /** rooms it names (enter room) */
    rooms: number[];
    /** stage flag masks that complete it */
    completeFlags: number[];
}

export interface ChrPlacement {
    chrnum: number;
    pad: number;
    body: number;
    head: number;
    spawnflags: number;
    team: number;
}

/** An object a player can pick up, as the file has it. */
export interface SetupPickup {
    /** its command's index in the props list, which names it in memory too (pickups.ts) */
    index: number;
    type: number;
    /** its pad field: a pad, a character's number or an offset to another command */
    pad: number;
    /** the pad it stands on, or that of the object it is inside; undefined for neither */
    standsOn: number | undefined;
    flags: number;
    flags2: number;
    /** a weapon's number or an ammo crate's type, else 0 */
    detail: number;
    /** its tag ids */
    tags: number[];
}

export interface StageSetup {
    objectives: SetupObjective[];
    /** a tagged prop's tag id → the pad it stands on (props held by characters have none) */
    tagPads: Map<number, number>;
    pickups: SetupPickup[];
    chrs: ChrPlacement[];
    /** the pad the player starts on, when the intro names one */
    spawnPad: number | undefined;
    /** the AI lists, in file order */
    aiLists: AiListRefs[];
}

const s16 = (w: number): number => (w << 16) >> 16;
const lo16 = (w: number): number => w & 0xffff;

interface Command {
    at: number;
    type: number;
}

function readCommands(b: Uint8Array): Command[] {
    const cmds: Command[] = [];
    for (let at = u32(b, PROPS_PTR); ;) {
        const type = u32(b, at) & 0xff;
        if (type === OBJTYPE_END) return cmds;
        const words = PROP_WORDS[type];
        if (words === undefined)
            throw new Error(
                `setup: unknown props command 0x${type.toString(16)} at 0x${at.toString(16)}`,
            );
        if (cmds.length >= MAX_COMMANDS) throw new Error('setup: the props list never ends');
        cmds.push({ at, type });
        at += 4 * words;
    }
}

/* The pad a command's prop stands on: a character's, or a placed object's unless a character
 * holds it (OBJFLAG_ASSIGNEDTOCHR puts a chr number in the pad field) or it has none. */
function padOf(b: Uint8Array, cmd: Command | undefined): number | undefined {
    if (!cmd) return undefined;
    if (cmd.type === OBJTYPE_CHR) return lo16(u32(b, cmd.at + 8));
    if (!PLACED_OBJECTS.has(cmd.type)) return undefined;
    if (u32(b, cmd.at + 8) & OBJFLAG_ASSIGNEDTOCHR) return undefined;
    const pad = s16(u32(b, cmd.at + 4));
    return pad < 0 ? undefined : pad;
}

function readObjectives(b: Uint8Array, cmds: Command[]): SetupObjective[] {
    const objectives: SetupObjective[] = [];
    let open: SetupObjective | undefined;
    for (const { at, type } of cmds) {
        if (type === OBJTYPE_BEGINOBJECTIVE) {
            open = { index: u32(b, at + 4), objs: [], rooms: [], completeFlags: [] };
            objectives.push(open);
        } else if (type === OBJTYPE_ENDOBJECTIVE) open = undefined;
        else if (!open) continue;
        else if (OBJECTIVE_OBJ_CRITERIA.has(type)) open.objs.push(u32(b, at + 4));
        else if (type === OBJECTIVETYPE_ENTERROOM) open.rooms.push(u32(b, at + 4));
        else if (type === OBJECTIVETYPE_COMPFLAGS) open.completeFlags.push(u32(b, at + 4));
    }
    return objectives;
}

function readTagPads(b: Uint8Array, cmds: Command[]): Map<number, number> {
    const tagPads = new Map<number, number>();
    cmds.forEach(({ at, type }, index) => {
        if (type !== OBJTYPE_TAG) return;
        const word = u32(b, at + 4);
        const pad = padOf(b, cmds[index + s16(word)]);
        if (pad !== undefined) tagPads.set(word >>> 16, pad);
    });
    return tagPads;
}

function readTags(b: Uint8Array, cmds: Command[]): Map<number, number[]> {
    const tags = new Map<number, number[]>();
    cmds.forEach(({ at, type }, index) => {
        if (type !== OBJTYPE_TAG) return;
        const word = u32(b, at + 4);
        const target = index + s16(word);
        tags.set(target, [...(tags.get(target) ?? []), word >>> 16]);
    });
    return tags;
}

function detailOf(b: Uint8Array, { at, type }: Command): number {
    if (type === OBJTYPE.weapon) return u32(b, at + OBJ_DETAIL) >>> 24;
    return type === OBJTYPE.ammoCrate ? u32(b, at + OBJ_DETAIL) : 0;
}

function readPickups(b: Uint8Array, cmds: Command[]): SetupPickup[] {
    const tags = readTags(b, cmds);
    return cmds.flatMap((cmd, index) => {
        if (!PICKUP_TYPES.has(cmd.type)) return [];
        const pad = s16(u32(b, cmd.at + 4));
        const flags = u32(b, cmd.at + 8);
        const holder = flags & OBJFLAG_INSIDEANOTHEROBJ ? cmds[index + pad] : cmd;
        return [
            {
                index,
                type: cmd.type,
                pad,
                standsOn: padOf(b, holder),
                flags,
                flags2: u32(b, cmd.at + 12),
                detail: detailOf(b, cmd),
                tags: tags.get(index) ?? [],
            },
        ];
    });
}

function readChrs(b: Uint8Array, cmds: Command[]): ChrPlacement[] {
    return cmds
        .filter(c => c.type === OBJTYPE_CHR)
        .map(({ at }) => {
            const ids = u32(b, at + 8);
            return {
                chrnum: s16(ids >>> 16),
                pad: lo16(ids),
                body: u32(b, at + 12) >>> 24,
                head: (u32(b, at + 12) >>> 16) & 0xff,
                spawnflags: u32(b, at + 4),
                team: u32(b, at + 32) >>> 24,
            };
        });
}

function readSpawnPad(b: Uint8Array): number | undefined {
    let at = u32(b, INTRO_PTR);
    for (let n = 0; n < MAX_COMMANDS; n++) {
        const cmd = u32(b, at);
        if (cmd === INTRO_END) return undefined;
        if (cmd === INTRO_SPAWN) return u32(b, at + 4);
        at += 4 * (INTRO_WORDS[cmd] ?? 1);
    }
    throw new Error('setup: the intro never ends');
}

/* struct ailist { u8 *list; s32 id; }, ended by a null list; read in the order they sit in the
 * file, which is the order the setup's source defines them */
function readAiLists(b: Uint8Array): AiListRefs[] {
    const starts: number[] = [];
    for (let at = u32(b, AILISTS_PTR); ; at += 8) {
        const list = u32(b, at);
        if (list === 0) break;
        if (starts.length >= MAX_COMMANDS) throw new Error('setup: the ailists table never ends');
        starts.push(list);
    }
    return starts.sort((p, q) => p - q).map(start => scanAiList(b, start));
}

export function readStageSetup(b: Uint8Array): StageSetup {
    const cmds = readCommands(b);
    return {
        objectives: readObjectives(b, cmds),
        tagPads: readTagPads(b, cmds),
        pickups: readPickups(b, cmds),
        chrs: readChrs(b, cmds),
        spawnPad: readSpawnPad(b),
        aiLists: readAiLists(b),
    };
}
