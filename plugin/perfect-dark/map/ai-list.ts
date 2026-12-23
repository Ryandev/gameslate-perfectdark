/*! Derived from the Perfect Dark decompilation's src/game/chrai.c (chraiGetCommandLength) and
 * src/include/commands.h (https://github.com/fgsfdsfgs/perfect_dark, MIT, Copyright (c) 2022 Ryan Dwyer) */
import { AI_COMMANDS } from './ai-commands.js';

/*
 * What one AI list (a setup file's bytecode for a character or the stage) refers to: the stage
 * flags it sets, and the props, characters, pads and rooms its commands name, each in first-use
 * order. The map places an objective that names nothing through the lists that set its flags.
 */

export type AiRole =
    | 'obj'
    | 'chr'
    | 'pad'
    | 'room'
    | 'setsflag'
    | 'attackflags'
    | 'entity'
    | 'roomtype'
    | 'roomorpad'
    | 'room10000pad';

/** One opcode: its length in bytes, and [offset, size, role] for each operand that names something. */
export type AiCommand = readonly [
    length: number,
    operands?: ReadonlyArray<readonly [at: number, size: number, role: AiRole]>,
];

export interface AiListRefs {
    flags: number[];
    objs: number[];
    chrs: number[];
    pads: number[];
    rooms: number[];
    /** props it gives to someone (give_object_to_chr), also in `objs` */
    given: number[];
}

const CMD_END = 0x0004;
const CMD_GIVE_OBJECT_TO_CHR = 0x006a;
const CMD_PRINT = 0x00b5;
const ATTACKFLAG_AIMATCHR = 0x0004;
const ATTACKFLAG_AIMATPAD = 0x0008;
/* if_chr_in_room: type 0 names a room, type 2 a pad */
const IN_ROOM_TYPE_ROOM = 0;
const IN_ROOM_TYPE_PAD = 2;
/* set_lights_state: a room below this, else this plus a pad number */
const ROOM_OR_PAD_SPLIT = 10000;
/* no list is longer: a sanity bound so a bad offset can't walk the whole file */
const MAX_LIST_BYTES = 0x10000;

function operand(b: Uint8Array, at: number, size: number): number {
    if (at + size > b.length)
        throw new Error(`an AI operand at 0x${at.toString(16)} runs off the end`);
    let v = 0;
    for (let i = 0; i < size; i++) v = v * 256 + (b[at + i] ?? 0);
    return v;
}

function addUnique(into: number[], value: number): void {
    if (!into.includes(value)) into.push(value);
}

/* Where a command's operands point, by role. Entity and room-or-pad operands are read by their
 * siblings (the attack flags, the room check's type), as the engine reads them. */
function collect(b: Uint8Array, at: number, cmd: AiCommand, refs: AiListRefs): void {
    const ops = (cmd[1] ?? []).map(([off, size, role]) => ({
        role,
        v: operand(b, at + off, size),
    }));
    const sibling = (role: AiRole) => ops.find(o => o.role === role)?.v;
    for (const { role, v } of ops) {
        if (role === 'obj') addUnique(refs.objs, v);
        else if (role === 'chr') addUnique(refs.chrs, v);
        else if (role === 'pad') addUnique(refs.pads, v);
        else if (role === 'room') addUnique(refs.rooms, v);
        else if (role === 'setsflag') addUnique(refs.flags, v);
        else if (role === 'room10000pad') {
            if (v < ROOM_OR_PAD_SPLIT) addUnique(refs.rooms, v);
            else addUnique(refs.pads, v - ROOM_OR_PAD_SPLIT);
        } else if (role === 'entity') {
            const flags = sibling('attackflags') ?? 0;
            if (flags & ATTACKFLAG_AIMATPAD) addUnique(refs.pads, v);
            else if (flags & ATTACKFLAG_AIMATCHR) addUnique(refs.chrs, v);
        } else if (role === 'roomorpad') {
            const type = sibling('roomtype');
            if (type === IN_ROOM_TYPE_ROOM) addUnique(refs.rooms, v);
            else if (type === IN_ROOM_TYPE_PAD) addUnique(refs.pads, v);
        }
    }
}

/** A command's length, as chraiGetCommandLength reads it. */
function commandLength(b: Uint8Array, at: number, opcode: number): number {
    if (opcode === CMD_PRINT) {
        const end = b.indexOf(0, at + 2);
        if (end < 0) throw new Error(`print at 0x${at.toString(16)} never ends`);
        return end - at + 1;
    }
    const length = AI_COMMANDS[opcode]?.[0];
    if (!length)
        throw new Error(`unknown AI command 0x${opcode.toString(16)} at 0x${at.toString(16)}`);
    return length;
}

/** The references of the list starting at `start`, up to and including its `endlist`. */
export function scanAiList(b: Uint8Array, start: number): AiListRefs {
    const refs: AiListRefs = { flags: [], objs: [], chrs: [], pads: [], rooms: [], given: [] };
    for (let at = start; ;) {
        if (at - start > MAX_LIST_BYTES || at + 2 > b.length) {
            throw new Error(`the AI list at 0x${start.toString(16)} never ends`);
        }
        const opcode = operand(b, at, 2);
        const cmd = AI_COMMANDS[opcode];
        if (cmd) collect(b, at, cmd, refs);
        if (opcode === CMD_GIVE_OBJECT_TO_CHR) addUnique(refs.given, operand(b, at + 2, 1));
        if (opcode === CMD_END) return refs;
        at += commandLength(b, at, opcode);
    }
}
