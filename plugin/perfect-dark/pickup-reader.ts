import type { Bytes } from '@gameslate/sdk';
import type { GameMemory } from '@gameslate/sdk/plugin';
import { PD_COMMAND_BYTES, PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';
import {
    PICKUP_TYPES,
    PROPFLAG_ENABLED,
    pickupState,
    type PdPickup,
    type PickupRecord,
    type PickupState,
} from './pickups.js';

/*
 * The live side of pickups.ts: walks the stage's props list once per visit, then reads only the
 * pickups' records each poll.
 */

/* doors, plain objects and autoguns: every mission has several, and the game never frees them all
 * in play (one door can go: Skedar Ruins' blown-open entrance) */
const FIXTURE_TYPES: ReadonlySet<number> = new Set([0x01, 0x03, 0x0d]);
const OBJTYPE_END = 0x34;
/* no stage has more commands: a sanity bound on a list read while a stage loads */
const MAX_COMMANDS = 10_000;
/* the bytes that cover every field read from a command's head, an object and a prop */
const HEAD_BYTES = 0x08;
const OBJ_BYTES = 0x50;
const PROP_BYTES = 0x28;
const PARENT_BYTES = 0x01;
/* the longest props list and the props array are tens of KB */
const MAX_SPAN_BYTES = 0x100000n;

/** A pickup as this visit first saw its record. */
interface PickupSlot {
    index: number;
    at: bigint;
    pad: number;
    modelnum: number;
}

interface Visit {
    stageNum: number;
    frame: number;
    slots: PickupSlot[];
    /** the records of what stays put (FIXTURE_TYPES): all freed only as the stage ends */
    fixtures: bigint[];
    /** by index: what each was at the last poll */
    last: Map<number, PickupState>;
}

/* `null`: a read failed. `not loaded`: a command the game has no size for, so no list yet. */
function walkList(
    reader: GameMemory,
    list: bigint,
): Pick<Visit, 'slots' | 'fixtures'> | 'not loaded' | null {
    const slots: PickupSlot[] = [];
    const fixtures: bigint[] = [];
    let at = list;
    for (let index = 0; index < MAX_COMMANDS; index++) {
        const head = reader.read(at, HEAD_BYTES);
        if (!head) return null;
        const type = head.readUInt8(O.defaultobj.type);
        if (type === OBJTYPE_END) return { slots, fixtures };
        const bytes = PD_COMMAND_BYTES[type];
        if (bytes === undefined) {
            reader.log?.(`pickups unread: command ${index} has type 0x${type.toString(16)}`);
            return 'not loaded';
        }
        if (FIXTURE_TYPES.has(type)) fixtures.push(at);
        if (PICKUP_TYPES.has(type)) {
            slots.push({
                index,
                at,
                pad: head.readInt16LE(O.defaultobj.pad),
                modelnum: head.readInt16LE(O.defaultobj.modelnum),
            });
        }
        at += BigInt(bytes);
    }
    reader.log?.(`pickups unread: no end to the props list in ${MAX_COMMANDS} commands`);
    return 'not loaded';
}

/* Reads `size` bytes at each address, in one read from the first to the last: the commands lie in
 * one list and the props in one array, and a read each would let the frame change before a poll is
 * done. Null when it fails, or when the addresses are too far apart to be in one array (a pointer
 * read while the game wrote it). */
function readEach(
    reader: GameMemory,
    addresses: readonly bigint[],
    size: number,
): Map<bigint, Bytes> | null {
    const [first] = addresses;
    if (first === undefined) return new Map();
    const from = addresses.reduce((a, b) => (b < a ? b : a), first);
    const to = addresses.reduce((a, b) => (b > a ? b : a), first);
    if (to - from > MAX_SPAN_BYTES) return null;
    const block = reader.read(from, Number(to - from) + size);
    if (!block) return null;
    return new Map(
        addresses.map(at => {
            const start = Number(at - from);
            return [at, block.subarray(start, start + size)];
        }),
    );
}

/* A field of every record in the map that has one (a null pointer has none). */
function pointersIn(blocks: ReadonlyMap<bigint, Bytes>, offset: number): bigint[] {
    return [...blocks.values()].map(b => b.readBigUInt64LE(offset)).filter(at => at !== 0n);
}

/* Whether the stage is ending: every object is freed (objsStop, propobjstop.c), and each pickup's
 * record would read as a taken one's. Null when a read failed. */
function isEnding(reader: GameMemory, fixtures: readonly bigint[]): boolean | null {
    const objs = readEach(reader, fixtures, OBJ_BYTES);
    return objs && fixtures.length > 0 && pointersIn(objs, O.defaultobj.prop).length === 0;
}

type SlotRead = PickupRecord | 'reused';

function recordOf(
    slot: PickupSlot,
    obj: Bytes,
    props: ReadonlyMap<bigint, Bytes>,
    parents: ReadonlyMap<bigint, Bytes>,
): SlotRead {
    const pad = obj.readInt16LE(O.defaultobj.pad);
    const modelnum = obj.readInt16LE(O.defaultobj.modelnum);
    if (pad !== slot.pad || modelnum !== slot.modelnum) return 'reused';
    const prop = props.get(obj.readBigUInt64LE(O.defaultobj.prop));
    return {
        hasModel: obj.readBigUInt64LE(O.defaultobj.model) !== 0n,
        hidden: obj.readUInt32LE(O.defaultobj.hidden),
        hidden2: obj.readUInt8(O.defaultobj.hidden2),
        prop: prop && {
            enabled: (prop.readUInt8(O.prop.flags) & PROPFLAG_ENABLED) !== 0,
            parentType: parents.get(prop.readBigUInt64LE(O.prop.parent))?.readUInt8(O.prop.type),
        },
    };
}

/* Each slot's record, `reused` once the game has made another weapon of it; null when a read
 * failed. */
function readRecords(reader: GameMemory, slots: readonly PickupSlot[]): SlotRead[] | null {
    const addresses = slots.map(slot => slot.at);
    const objs = readEach(reader, addresses, OBJ_BYTES);
    if (!objs) return null;
    const props = readEach(reader, pointersIn(objs, O.defaultobj.prop), PROP_BYTES);
    if (!props) return null;
    const parents = readEach(reader, pointersIn(props, O.prop.parent), PARENT_BYTES);
    if (!parents) return null;
    return slots.flatMap(slot => {
        const obj = objs.get(slot.at);
        return obj ? [recordOf(slot, obj, props, parents)] : [];
    });
}

/* A pickup's state now, given what it was at this visit's last poll. */
function stateNow(read: SlotRead, before: PickupState | undefined): PickupState {
    /* a pickup taken stays taken for the visit, whatever the game does with its record after */
    if (before === 'taken') return 'taken';
    /* the game makes another weapon only of a record whose object is freed
     * (setupFindObjForReuse), so a reused one was freed since the last poll */
    const freed = read === 'reused' || !read.prop;
    const state = read === 'reused' ? 'taken' : pickupState(read);
    if (state === 'there' && (before === 'held' || before === 'dropped')) return 'dropped';
    if (state !== 'taken' || !freed) return state;
    /* freed straight out of a crate or another's hands, it went with them: no player took it.
     * Its record reads as a taken one's from then on, so gone stays gone. */
    return before === 'inside' || before === 'held' || before === 'gone' ? 'gone' : state;
}

/** Reads a stage's pickups, poll by poll. */
export function createPickupReader(reader: GameMemory, stageSetup: bigint) {
    let visit: Visit | undefined;

    const startVisit = (stageNum: number, frame: number): Visit | undefined | null => {
        const list = reader.read(stageSetup + BigInt(O.stagesetup.props), 8)?.readBigUInt64LE(0);
        if (list === undefined) return null;
        if (list === 0n) return undefined;
        const walked = walkList(reader, list);
        if (walked === null) return null;
        return walked === 'not loaded'
            ? undefined
            : { stageNum, frame, ...walked, last: new Map() };
    };

    return {
        /** The player isn't in a mission: what was seen is an earlier visit's. */
        leave(): void {
            visit = undefined;
        },
        /** The pickups now; undefined while there are none to read, null when a read failed. */
        read(stageNum: number, frame: number): PdPickup[] | undefined | null {
            /* a stage started again counts its frames from 0 (lvReset, lv.c), its objects new */
            if (visit && (visit.stageNum !== stageNum || frame < visit.frame)) visit = undefined;
            /* on frame 0 the stage is still loading: its list may be half written */
            if (frame <= 0) return undefined;
            const current = visit ?? startVisit(stageNum, frame);
            if (!current) return current;
            const records = readRecords(reader, current.slots);
            if (!records) return null;
            /* read after the records, so a stage that ended while they were read is seen */
            const ending = isEnding(reader, current.fixtures);
            if (ending === null) return null;
            if (ending) return undefined;
            const pickups = current.slots.flatMap(({ index, pad }, i): PdPickup[] => {
                const read = records[i];
                return read ? [{ index, pad, state: stateNow(read, current.last.get(index)) }] : [];
            });
            for (const { index, state } of pickups) current.last.set(index, state);
            current.frame = frame;
            visit = current;
            return pickups;
        },
    };
}
