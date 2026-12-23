/*! Derived from the Perfect Dark decompilation's tools/assetmgr/mktiles and mkpads and the port's
 * preprocess/filetiles.c and filepads.c (https://github.com/fgsfdsfgs/perfect_dark, MIT,
 * Copyright (c) 2022 Ryan Dwyer) */

/*
 * A background's floor tiles (`bgdata/bg_<bg>_tilesZ`) and pads (`bgdata/bg_<code>_padsZ`), as
 * the ROM stores them, unpacked. Big-endian throughout.
 */

export interface Vertex {
    x: number;
    y: number;
    z: number;
}

export type Vec3 = readonly [number, number, number];

/* a tile: type, vertex count, flags, floor type, a 6-byte bbox of vertex indices, floor colour */
const TILE_HEADER_BYTES = 14;
const VERTEX_BYTES = 6;
/* what a tile is to the game (GEOFLAG_*) */
const GEOFLAG_FLOOR = 0x0001 | 0x0002;
const GEOFLAG_WALL = 0x0004;
const GEOFLAG_DIE = 0x4000;
/* the tiles file's only tile type (mktiles writes 0; the game's GEOTYPE_TILE_I) */
const TILE_TYPE_INT = 0;

/* the pads file: pad count, cover count, three pointers, then a u16 offset per pad */
const PADS_HEADER_BYTES = 0x14;
const PADFLAG_INTPOS = 0x0001;
const PADFLAG_AIWAITLIFT = 0x0400;
const PADFLAG_AIONLIFT = 0x0800;
const PAD_FLAGS_SHIFT = 14;
const PAD_ROOM_SHIFT = 4;
const PAD_ROOM_MASK = 0x3ff;

/* the waypoints: the pad each stands on, a pointer to its neighbours, its group, a work field */
const WAYPOINTS_AT = 0x08;
const WAYPOINT_BYTES = 16;
const LIST_END = 0xffffffff;
/* a neighbour that can only be come from (the foot of a ledge), and the bits of its number */
const SEGMENT_INWARDS_ONLY = 0x8000;
const SEGMENT_OUTWARDS_ONLY = 0x4000;
const SEGMENT_NUMBER = 0x3fff;

const u16 = (b: Uint8Array, at: number): number => ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);
const s16 = (b: Uint8Array, at: number): number => (u16(b, at) << 16) >> 16;

function need(b: Uint8Array, at: number, n: number, what: string): void {
    if (at < 0 || at + n > b.length)
        throw new Error(`${what} at 0x${at.toString(16)} runs off the end`);
}

export function u32(b: Uint8Array, at: number): number {
    need(b, at, 4, 'a word');
    return (
        (((b[at] ?? 0) << 24) |
            ((b[at + 1] ?? 0) << 16) |
            ((b[at + 2] ?? 0) << 8) |
            (b[at + 3] ?? 0)) >>>
        0
    );
}

function f32(b: Uint8Array, at: number): number {
    need(b, at, 4, 'a float');
    return new DataView(b.buffer, b.byteOffset + at, 4).getFloat32(0);
}

/** A tile and what it is to someone walking: ground, something in the way, or neither. */
export interface WalkTile {
    vertices: Vertex[];
    kind: 'floor' | 'wall' | 'other';
}

function kindOf(flags: number): WalkTile['kind'] {
    /* a floor that kills whoever lands on it is no way through */
    if (flags & GEOFLAG_FLOOR) return flags & GEOFLAG_DIE ? 'other' : 'floor';
    return flags & GEOFLAG_WALL ? 'wall' : 'other';
}

/** Each room's floor tiles (by room number: a room's number is its place in the file). */
export const readTiles = (b: Uint8Array): Vertex[][][] =>
    readWalkTiles(b).map(room => room.map(t => t.vertices));

/** Each room's tiles with what each is, by room number. */
export function readWalkTiles(b: Uint8Array): WalkTile[][] {
    const rooms = u32(b, 0);
    const offsets = Array.from({ length: rooms + 1 }, (_, i) => u32(b, 4 + 4 * i));
    return offsets.slice(0, -1).map((start, room) => {
        const end = offsets[room + 1] ?? start;
        const tiles: WalkTile[] = [];
        for (let at = start; at < end;) {
            need(b, at, TILE_HEADER_BYTES, `room ${room}'s tile`);
            if (b[at] !== TILE_TYPE_INT)
                throw new Error(`room ${room}: tile type ${b[at]} at 0x${at.toString(16)}`);
            const count = b[at + 1] ?? 0;
            const kind = kindOf(u16(b, at + 2));
            at += TILE_HEADER_BYTES;
            need(b, at, count * VERTEX_BYTES, `room ${room}'s vertices`);
            const tile: Vertex[] = [];
            for (let k = 0; k < count; k++, at += VERTEX_BYTES) {
                tile.push({ x: s16(b, at), y: s16(b, at + 2), z: s16(b, at + 4) });
            }
            tiles.push({ vertices: tile, kind });
            if (at > end) throw new Error(`room ${room}'s tiles run past its end`);
        }
        return tiles;
    });
}

/** Each pad's position, by pad number. */
export function readPads(b: Uint8Array): Vec3[] {
    const count = u32(b, 0);
    need(b, PADS_HEADER_BYTES, count * 2, 'the pad offsets');
    return Array.from({ length: count }, (_, i): Vec3 => {
        const at = u16(b, PADS_HEADER_BYTES + 2 * i);
        const flags = u32(b, at) >>> PAD_FLAGS_SHIFT;
        if (flags & PADFLAG_INTPOS) {
            need(b, at + 4, 6, `pad ${i}`);
            return [s16(b, at + 4), s16(b, at + 6), s16(b, at + 8)];
        }
        return [f32(b, at + 4), f32(b, at + 8), f32(b, at + 12)];
    });
}

/** A place the game's own characters walk by, and the ways on from it. */
export interface Waypoint {
    at: Vec3;
    room: number;
    /** it's on a lift, or where one is waited for */
    lift: boolean;
    /** by waypoint number; `drop`: down a ledge, with no way back */
    ways: Array<{ to: number; drop: boolean }>;
}

/** The waypoints of a pads file, by number; none in a file without any. */
export function readWaypoints(b: Uint8Array): Waypoint[] {
    const pads = readPads(b);
    const start = u32(b, WAYPOINTS_AT);
    const found: Waypoint[] = [];
    if (start === 0) return found;
    for (let at = start; u32(b, at) !== LIST_END; at += WAYPOINT_BYTES) {
        const number = u32(b, at);
        const pad = pads[number];
        if (!pad) throw new Error(`waypoint ${found.length} stands on no pad ${number}`);
        const word = u32(b, u16(b, PADS_HEADER_BYTES + 2 * number));
        const ways: Waypoint['ways'] = [];
        for (let w = u32(b, at + 4); u32(b, w) !== LIST_END; w += 4) {
            const way = u32(b, w);
            if (way & SEGMENT_INWARDS_ONLY) continue;
            ways.push({ to: way & SEGMENT_NUMBER, drop: (way & SEGMENT_OUTWARDS_ONLY) !== 0 });
        }
        const flags = word >>> PAD_FLAGS_SHIFT;
        found.push({
            at: pad,
            room: (word >>> PAD_ROOM_SHIFT) & PAD_ROOM_MASK,
            lift: (flags & (PADFLAG_AIWAITLIFT | PADFLAG_AIONLIFT)) !== 0,
            ways,
        });
    }
    for (const [i, { ways }] of found.entries())
        for (const { to } of ways)
            if (to >= found.length) throw new Error(`waypoint ${i} leads to no waypoint ${to}`);
    return found;
}
