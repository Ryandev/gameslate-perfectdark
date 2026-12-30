import type { GameMemory } from '@mabelguide/sdk/plugin';
import { PD_COMMAND_BYTES, PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';

/* The running stage's props list (`g_StageSetup.props`): its objects, characters and objectives. */

const OBJTYPE_END = 0x34;
/* no stage has more commands: a sanity bound on a list read while a stage loads */
const MAX_COMMANDS = 10_000;
/* the bytes that cover every field read from a command's head */
const HEAD_BYTES = 0x08;

export interface PropsCommand {
    /** its place in the list, the same as in the setup file */
    index: number;
    at: bigint;
    type: number;
    /** an object's; any other command has other data there */
    pad: number;
    modelnum: number;
}

/** Every command of the list. Undefined while the stage has none yet (it is still loading), null
 * when a read failed. */
export function readPropsList(
    reader: GameMemory,
    stageSetup: bigint,
): PropsCommand[] | undefined | null {
    const list = reader.read(stageSetup + BigInt(O.stagesetup.props), 8)?.readBigUInt64LE(0);
    if (list === undefined) return null;
    if (list === 0n) return undefined;
    const commands: PropsCommand[] = [];
    let at = list;
    for (let index = 0; index < MAX_COMMANDS; index++) {
        const head = reader.read(at, HEAD_BYTES);
        if (!head) return null;
        const type = head.readUInt8(O.defaultobj.type);
        if (type === OBJTYPE_END) return commands;
        const bytes = PD_COMMAND_BYTES[type];
        if (bytes === undefined) {
            reader.log?.(`props list unread: command ${index} has type 0x${type.toString(16)}`);
            return undefined;
        }
        commands.push({
            index,
            at,
            type,
            pad: head.readInt16LE(O.defaultobj.pad),
            modelnum: head.readInt16LE(O.defaultobj.modelnum),
        });
        at += BigInt(bytes);
    }
    reader.log?.(`props list unread: no end in ${MAX_COMMANDS} commands`);
    return undefined;
}
