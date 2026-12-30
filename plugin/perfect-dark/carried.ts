import type { GameMemory } from '@mabelguide/sdk/plugin';
import type { PdRawChr } from './actors.js';
import { PD_STAGE_IDS } from './ids.js';
import { PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';
import { PROPFLAG_ENABLED } from './pickups.js';
import { readPropsList } from './props-list.js';

/*
 * People a mission shows as part of an object, while their own character waits elsewhere.
 *
 * Escape's Elvis is modelled into the hover bed Joanna pushes (`OBJ_HOVERBED`, "with Elvis on it",
 * setuptra.c, which has her grab it as the mission starts). The character Elvis (0x22) stands on a
 * pad of his own, not hidden, until the scene where he comes round takes the bed out of the level
 * (`disable_object`) and puts him in its place. It is the only object any mission has Joanna grab.
 */
interface Carried {
    chrnum: number;
    /** the object's command in the setup file */
    object: { type: number; modelnum: number; pad: number };
}

const OBJTYPE_HOVERPROP = 0x35;
const MODEL_HOVERBED = 0x33;
const CARRIED: Readonly<Record<string, Carried>> = {
    escape: {
        chrnum: 0x22,
        object: { type: OBJTYPE_HOVERPROP, modelnum: MODEL_HOVERBED, pad: 0x3bd },
    },
};

/* the bytes that cover every field read from an object and a prop */
const OBJ_BYTES = 0x20;
const PROP_BYTES = 0x42;
/* the props array starts far above; a pointer below it is none */
const NO_PROP = 0n;

type Place = Pick<PdRawChr, 'pos' | 'roomId'>;

/** Where a carried person is: on their object, on their own feet, or not known (yet). */
export type CarriedPerson = { chrnum: number } & (
    { kind: 'on object'; place: Place } | { kind: 'themselves' } | { kind: 'unknown' }
);

/** The people as the player sees them: one on an object is where it is, and one whose object isn't
 * read is left out, not shown where their character waits. */
export function placeCarried(
    chrs: readonly PdRawChr[],
    carried: CarriedPerson | undefined,
): PdRawChr[] {
    return chrs.flatMap((chr): PdRawChr[] => {
        if (!carried || chr.chrnum !== carried.chrnum) return [chr];
        switch (carried.kind) {
            case 'on object':
                return [{ ...chr, roomId: undefined, ...carried.place }];
            case 'themselves':
                return [chr];
            case 'unknown':
                return [];
        }
    });
}

type ObjectPlace = { kind: 'in level'; place: Place } | { kind: 'gone' };

/* Null when a read failed. */
function readObjectPlace(reader: GameMemory, at: bigint): ObjectPlace | null {
    const propPtr = reader.read(at, OBJ_BYTES)?.readBigUInt64LE(O.defaultobj.prop);
    if (propPtr === undefined) return null;
    if (propPtr === NO_PROP) return { kind: 'gone' };
    const prop = reader.read(propPtr, PROP_BYTES);
    if (!prop) return null;
    if ((prop.readUInt8(O.prop.flags) & PROPFLAG_ENABLED) === 0) return { kind: 'gone' };
    const room = prop.readInt16LE(O.prop.rooms);
    return {
        kind: 'in level',
        place: {
            pos: {
                x: prop.readFloatLE(O.prop.pos),
                y: prop.readFloatLE(O.prop.pos + 4),
                z: prop.readFloatLE(O.prop.pos + 8),
            },
            ...(room >= 0 ? { roomId: room } : {}),
        },
    };
}

/** Reads where a stage's carried person is, poll by poll. */
export function createCarriedReader(reader: GameMemory, stageSetup: bigint) {
    let visit: { stageNum: number; frame: number; at: bigint } | undefined;

    /* the object's address; undefined while the stage's list isn't there, null when a read failed */
    const findObject = ({ object }: Carried): bigint | undefined | null => {
        const commands = readPropsList(reader, stageSetup);
        return (
            commands &&
            commands.find(
                ({ type, modelnum, pad }) =>
                    type === object.type && modelnum === object.modelnum && pad === object.pad,
            )?.at
        );
    };

    return {
        /** Undefined on a stage that carries nobody, null when a read failed. */
        read(stageNum: number, frame: number): CarriedPerson | undefined | null {
            const carried = CARRIED[PD_STAGE_IDS[stageNum] ?? ''];
            if (!carried) {
                visit = undefined;
                return undefined;
            }
            const { chrnum } = carried;
            /* a stage started again counts its frames from 0 (lvReset, lv.c), its list new */
            if (visit && (visit.stageNum !== stageNum || frame < visit.frame)) visit = undefined;
            /* on frame 0 the stage is still loading: its list may be half written */
            if (frame <= 0) return { chrnum, kind: 'unknown' };
            const at = visit?.at ?? findObject(carried);
            if (at === null) return null;
            if (at === undefined) return { chrnum, kind: 'unknown' };
            const object = readObjectPlace(reader, at);
            if (!object) return null;
            visit = { stageNum, frame, at };
            return object.kind === 'gone'
                ? { chrnum, kind: 'themselves' }
                : { chrnum, kind: 'on object', place: object.place };
        },
    };
}
