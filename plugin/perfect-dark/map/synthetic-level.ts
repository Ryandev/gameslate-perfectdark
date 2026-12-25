/*
 * Small made-up level files for tests (never bundled): a tiles file, a pads file and a setup
 * file laid out as level-files.ts and setup.ts read them. Big-endian throughout.
 */

function words(values: readonly number[]): Uint8Array {
    const out = new Uint8Array(values.length * 4);
    const v = new DataView(out.buffer);
    values.forEach((w, i) => v.setUint32(i * 4, w >>> 0));
    return out;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
        out.set(p, at);
        at += p.length;
    }
    return out;
}

type Corner = readonly [x: number, y: number, z: number];

/** A tile's corners, and its GEOFLAG_* bits when the game's own characters walk by them. */
export interface FlaggedTile {
    corners: readonly Corner[];
    flags: number;
}
export type SyntheticTile = readonly Corner[] | FlaggedTile;
export const FLOOR = 0x0003;
export const WALL = 0x0004;
export const DEADLY = 0x4000;
export const flagged = (corners: readonly Corner[], flags: number): FlaggedTile => ({
    corners,
    flags,
});
/** An upright wall from (x0, z0) to (x1, z1), from the height `low` to `high`. */
export const wall = (
    [x0, z0]: readonly [number, number],
    [x1, z1]: readonly [number, number],
    [low, high]: readonly [number, number] = [0, 300],
): SyntheticTile =>
    flagged(
        [
            [x0, low, z0],
            [x1, low, z1],
            [x1, high, z1],
            [x0, high, z0],
        ],
        WALL,
    );

/** A tiles file: each room a list of tiles. */
export function tilesFile(rooms: ReadonlyArray<readonly SyntheticTile[]>): Uint8Array {
    const bodies = rooms.map(tiles =>
        concat(
            tiles.map(tile => {
                const { corners, flags } = 'corners' in tile ? tile : { corners: tile, flags: 0 };
                const b = new Uint8Array(14 + corners.length * 6);
                const v = new DataView(b.buffer);
                b[1] = corners.length;
                v.setUint16(2, flags);
                corners.forEach(([x, y, z], k) => {
                    v.setInt16(14 + k * 6, x);
                    v.setInt16(16 + k * 6, y);
                    v.setInt16(18 + k * 6, z);
                });
                return b;
            }),
        ),
    );
    let at = 4 + (rooms.length + 1) * 4;
    const offsets = bodies.map(b => {
        const o = at;
        at += b.length;
        return o;
    });
    return concat([words([rooms.length, ...offsets, at]), ...bodies]);
}

/** A flat square floor tile from (x, z) to (x + size, z + size) at height y, its face up as the game winds ground. */
export function square(x: number, z: number, size: number, y = 0): Corner[] {
    return [
        [x, y, z],
        [x, y, z + size],
        [x + size, y, z + size],
        [x + size, y, z],
    ];
}

/** One drawn room: where it stands, and its faces of four corners. */
export interface SyntheticRoom {
    at?: Corner;
    /** how brightly it is lit, to 255 */
    light?: number;
    faces: readonly SyntheticFace[];
}
export interface SyntheticFace {
    corners: readonly Corner[];
    /** seen from behind too */
    bothSides?: boolean;
    /** among the see-through blocks */
    seeThrough?: boolean;
    /** drawn by the command for one triangle, not the one for four */
    singly?: boolean;
    /** red, green, blue and alpha of its corners (black, unless said) */
    colour?: readonly [number, number, number, number];
    texture?: SyntheticTexture;
}
/** The texture of a face, and where its corners are on it (texels, of the whole size). */
export interface SyntheticTexture {
    id: number;
    /** the game's numbers: 0 repeats, 1 is clamped, 2 mirrors; across, then down */
    wraps?: readonly [number, number];
    at: ReadonlyArray<readonly [s: number, t: number]>;
    /** drawn over what is behind it by its alpha */
    blends?: boolean;
}
const SEGMENT = 0x0f000000;
const CULL_BACK = 0x2000;
const ROOM_BYTES = 0x14;
const BLOCK_BYTES = 0x14;
const FACE_LIST_BYTES = 72;
const COLOUR_BYTES = 4;
/* half a texel to a unit, as the console scales what a corner says */
const HALF_SCALE = 0x80008000;
const COORD_UNITS = 32 * 2;
const FACE_BYTES = 4 * 12;

/* The commands of one face, its corners loaded as the second to the fifth. */
const faceCommands = (
    { bothSides = false, singly = false, texture }: SyntheticFace,
    index: number,
): number[] => [
    ...[0x07000000, index * COLOUR_BYTES],
    ...(texture ? [0xbb000000, HALF_SCALE] : [0, 0]),
    ...(texture
        ? [
              0xc0000000 | (((texture.wraps?.[0] ?? 0) << 22) | ((texture.wraps?.[1] ?? 0) << 20)),
              texture.id,
          ]
        : [0, 0]),
    ...[0xb900031d, texture?.blends ? 0x4000 : 0],
    ...(bothSides ? [0xb6000000, CULL_BACK] : [0xb7000000, CULL_BACK]),
    ...[0x04010000 | FACE_BYTES, 0],
    ...(singly
        ? [0xbf000000, (10 << 16) | (20 << 8) | 30, 0xbf000000, (10 << 16) | (30 << 8) | 40]
        : [0xb1000043, 0x00003121, 0, 0]),
    ...[0xb8000000, 0],
];

/* A room's data as the game keeps it: for its solid faces and its see-through ones a parent block
 * over one block a face, each leading to the next; then their lists and corners. */
function roomData({ faces }: SyntheticRoom, base: number): Uint8Array {
    const leavesAt = 16 + 2 * BLOCK_BYTES;
    const listsAt = leavesAt + faces.length * BLOCK_BYTES;
    const cornersAt = listsAt + faces.length * FACE_LIST_BYTES;
    const leafAt = (i: number): number => (i < 0 ? 0 : base + leavesAt + i * BLOCK_BYTES);
    const nextOf = (from: number, seeThrough: boolean): number =>
        leafAt(faces.findIndex((f, i) => i >= from && (f.seeThrough ?? false) === seeThrough));
    const corners = new Uint8Array(faces.length * FACE_BYTES);
    const v = new DataView(corners.buffer);
    faces.forEach((face, i) =>
        face.corners.forEach((corner, k) =>
            corner.forEach((n, axis) => v.setInt16(i * FACE_BYTES + k * 12 + axis * 2, n)),
        ),
    );
    faces.forEach(({ texture }, i) =>
        texture?.at.forEach((at, k) =>
            at.forEach((n, axis) =>
                v.setInt16(i * FACE_BYTES + k * 12 + 8 + axis * 2, n * COORD_UNITS),
            ),
        ),
    );
    const colours = new Uint8Array(faces.flatMap(({ colour }) => [...(colour ?? [0, 0, 0, 255])]));
    const coloursAt = base + cornersAt + corners.length;
    return concat([
        words([base + cornersAt, 0, base + 16, base + 16 + BLOCK_BYTES]),
        words([1 << 24, 0, nextOf(0, false), 0, 0]),
        words([1 << 24, 0, nextOf(0, true), 0, 0]),
        ...faces.map(({ seeThrough = false }, i) =>
            words([
                ...[0, nextOf(i + 1, seeThrough)],
                ...[
                    base + listsAt + i * FACE_LIST_BYTES,
                    base + cornersAt + i * FACE_BYTES,
                    coloursAt,
                ],
            ]),
        ),
        ...faces.map((face, i) => words(faceCommands(face, i))),
        corners,
        colours,
    ]);
}

/** A background file; the rooms count from 1, as the game's do. `zip`: the ROM's packing. */
export function backgroundFile(
    rooms: readonly SyntheticRoom[],
    zip: (data: Uint8Array) => Uint8Array,
): Uint8Array {
    /* room 0's empty row, one for each room, the end's address, then none */
    const tableBytes = 8 + (rooms.length + 3) * ROOM_BYTES;
    let base = SEGMENT + tableBytes;
    const bases: number[] = [];
    const packed = rooms.map(room => {
        bases.push(base);
        const data = zip(roomData(room, base));
        base += data.length;
        return data;
    });
    const table = new Uint8Array(tableBytes);
    const v = new DataView(table.buffer);
    v.setUint32(4, SEGMENT + 8);
    [...bases, base].forEach((address, i) => {
        const at = 8 + (i + 1) * ROOM_BYTES;
        v.setUint32(at, address);
        v.setUint8(at + 17, rooms[i]?.light ?? 255);
        (rooms[i]?.at ?? [0, 0, 0]).forEach((n, axis) => v.setFloat32(at + 4 + axis * 4, n));
    });
    const packedTable = zip(table);
    return concat([
        words([tableBytes, 0, packedTable.length]),
        packedTable,
        ...packed,
        new Uint8Array(8),
    ]);
}

/** A waypoint: its pad's number and room, the neighbours' words, and its pad's other flags. */
export interface SyntheticWaypoint {
    pad: number;
    room?: number;
    padFlags?: number;
    ways: readonly number[];
}
/** What a neighbour's word says besides its number. */
export const DOWN_ONLY = 0x4000;
export const FROM_ONLY = 0x8000;
export const ON_LIFT = 0x0800;
export const WAITS_FOR_LIFT = 0x0400;

/** A pads file (integer pads) that also holds waypoints. */
export function waypointsFile(
    pads: readonly Corner[],
    waypoints: readonly SyntheticWaypoint[],
): Uint8Array {
    const head = padsFile(pads);
    const listsAt = head.length + (waypoints.length + 1) * 16;
    const lists: number[] = [];
    const table = waypoints.flatMap(({ pad, ways }) => {
        const at = listsAt + lists.length * 4;
        lists.push(...ways, -1);
        return [pad, at, 0, 0];
    });
    const v = new DataView(head.buffer);
    v.setUint32(0x08, head.length);
    for (const { pad, room = 0, padFlags = 0 } of waypoints)
        v.setUint32(v.getUint16(0x14 + 2 * pad), ((padFlags | 1) << 14) | (room << 4));
    return concat([head, words([...table, -1, 0, 0, 0, ...lists])]);
}

/** A pads file: integer pads (PADFLAG_INTPOS) or float ones. */
export function padsFile(pads: readonly Corner[], intPos = true): Uint8Array {
    const header = 0x14 + pads.length * 2;
    const start = header + (header % 4);
    const padBytes = intPos ? 12 : 16;
    const out = new Uint8Array(start + pads.length * padBytes);
    const v = new DataView(out.buffer);
    v.setUint32(0, pads.length);
    pads.forEach(([x, y, z], i) => {
        const at = start + i * padBytes;
        v.setUint16(0x14 + 2 * i, at);
        v.setUint32(at, (intPos ? 1 : 0) << 14);
        if (intPos) {
            v.setInt16(at + 4, x);
            v.setInt16(at + 6, y);
            v.setInt16(at + 8, z);
        } else {
            v.setFloat32(at + 4, x);
            v.setFloat32(at + 8, y);
            v.setFloat32(at + 12, z);
        }
    });
    return out;
}

/* words per props command, for the commands the tests use */
const COMMAND_WORDS: Readonly<Record<number, number>> = {
    0x03: 23,
    0x07: 24,
    0x08: 26,
    0x09: 11,
    0x16: 4,
    0x17: 4,
    0x18: 1,
    0x19: 2,
    0x1a: 2,
    0x20: 2,
};

/** A props command: its type, then the words after the first (the rest zero). */
export function prop(type: number, ...rest: number[]): number[] {
    const n = COMMAND_WORDS[type];
    if (n === undefined) throw new Error(`no size for props command 0x${type.toString(16)}`);
    return [type, ...rest, ...new Array<number>(n - 1 - rest.length).fill(0)];
}

export const placedObject = (pad: number, flags = 0): number[] => prop(0x03, pad & 0xffff, flags);
export const ammoCrate = (pad: number, ammotype: number, flags = 0, flags2 = 0): number[] => {
    const cmd = prop(0x07, pad & 0xffff, flags, flags2);
    cmd[23] = ammotype;
    return cmd;
};
export const weapon = (pad: number, weaponnum: number, flags = 0): number[] => {
    const cmd = prop(0x08, pad & 0xffff, flags);
    cmd[23] = weaponnum << 24;
    return cmd;
};
export const tag = (tagId: number, cmdOffset: number): number[] =>
    prop(0x16, (tagId << 16) | (cmdOffset & 0xffff));
export const chr = (c: {
    chrnum: number;
    pad: number;
    body: number;
    head?: number;
    spawnflags?: number;
    team?: number;
}) => {
    const cmd = prop(
        0x09,
        c.spawnflags ?? 0,
        (c.chrnum << 16) | c.pad,
        (c.body << 24) | ((c.head ?? 0) << 16),
    );
    cmd[8] = (c.team ?? 0) << 24;
    return cmd;
};
export const beginObjective = (index: number): number[] => prop(0x17, index);
export const endObjective = (): number[] => prop(0x18);
export const destroyObject = (tagId: number): number[] => prop(0x19, tagId);
export const enterRoom = (room: number): number[] => prop(0x20, room);
export const completeFlags = (flags: number): number[] => prop(0x1a, flags);

export interface SetupParts {
    /** intro commands, each its words; the end command is added */
    intro?: number[][];
    props: number[][];
    /** AI lists, each its bytes (ending in an endlist), placed in this order */
    aiLists?: Uint8Array[];
    /** the order of the lists in the ailists table, by index into aiLists */
    tableOrder?: number[];
}

const OBJTYPE_END = 0x34;
const INTRO_END = 12;

/** A setup file: header, intro, props, the ailists table, then the lists. */
export function setupFile(parts: SetupParts): Uint8Array {
    const intro = words([...(parts.intro ?? []).flat(), INTRO_END]);
    const props = words([...parts.props.flat(), OBJTYPE_END]);
    const lists = parts.aiLists ?? [];
    const introAt = 0x20;
    const propsAt = introAt + intro.length;
    const tableAt = propsAt + props.length;
    let at = tableAt + (lists.length + 1) * 8;
    const listAt = lists.map(l => {
        const o = at;
        at += l.length + ((4 - (l.length % 4)) % 4);
        return o;
    });
    const order = parts.tableOrder ?? lists.map((_, i) => i);
    const table = words([...order.flatMap(i => [listAt[i] ?? 0, 0x400 + i]), 0, 0]);
    const out = new Uint8Array(at);
    out.set(words([0, 0, 0, introAt, propsAt, 0, tableAt, 0]), 0);
    out.set(intro, introAt);
    out.set(props, propsAt);
    out.set(table, tableAt);
    lists.forEach((l, i) => out.set(l, listAt[i] ?? 0));
    return out;
}

/** AI list bytes from opcodes and their operand bytes. */
export function aiList(...commands: number[][]): Uint8Array {
    return new Uint8Array(commands.flat());
}
