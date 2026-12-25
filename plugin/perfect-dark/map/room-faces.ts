/*! Derived from the Perfect Dark decompilation's src/game/bg.c and src/include/types.h
 * (https://github.com/fgsfdsfgs/perfect_dark, MIT, Copyright (c) 2022 Ryan Dwyer) */
import { guard } from '../pictures/guard.js';
import { unzipRare } from '../rom-files.js';
import type { Vertex } from './level-files.js';

/*
 * The faces a background's rooms are drawn with (`bgdata/bg_<bg>.seg`), where they stand in the
 * world, in the units of the floor tiles. The file holds the rooms' table, packed, then each room,
 * packed by itself; a room's lists are the console's own drawing commands. Big-endian throughout.
 */

export type Corners = readonly [Vertex, Vertex, Vertex];

/** A triangle of a room, and whether the game draws it from behind too. */
export interface Face {
    corners: Corners;
    bothSides: boolean;
}

const HEADER_BYTES = 12;
const SEGMENT = 0x0f000000;
const ROOMS_AT = 4;
const ROOM_BYTES = 0x14;
const VERTEX_BYTES = 12;
/* a block is a list to draw, or the parent of others */
const PARENT = 1;
const CULL_BACK = 0x2000;
/* a packed room is read this far past where the next starts, as the game does */
const PADDING = 8;

const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

class RoomReader {
    readonly faces: Face[] = [];
    private readonly loaded: Vertex[] = [];
    private readonly view: DataView;
    private cullsBack = true;

    /** `base`: the address the file's pointers count from; `at`: where the room stands. */
    constructor(
        file: Uint8Array,
        private readonly base: number,
        private readonly at: Vertex,
    ) {
        this.view = viewOf(file);
    }

    private pointer(at: number): number {
        const address = this.view.getUint32(at);
        return address === 0 ? 0 : address - this.base;
    }

    read(): Face[] {
        /* the solid blocks, then the see-through ones */
        this.blocks(this.pointer(8));
        this.blocks(this.pointer(12));
        return this.faces;
    }

    private blocks(first: number): void {
        for (let at = first; at !== 0; at = this.pointer(at + 4)) {
            const child = this.pointer(at + 8);
            if (this.view.getUint8(at) === PARENT) this.blocks(child);
            else if (child !== 0) this.list(child, this.pointer(at + 12));
        }
    }

    private vertex(at: number): Vertex {
        return {
            x: this.view.getInt16(at) + this.at.x,
            y: this.view.getInt16(at + 2) + this.at.y,
            z: this.view.getInt16(at + 4) + this.at.z,
        };
    }

    private triangle(i: number, j: number, k: number): void {
        /* a command of four triangles pads itself with empty ones */
        if (i === j && j === k) return;
        const [a, b, c] = [this.loaded[i], this.loaded[j], this.loaded[k]];
        guard(
            a !== undefined && b !== undefined && c !== undefined,
            'a room draws a corner it never loaded',
        );
        this.faces.push({ corners: [a, b, c], bothSides: !this.cullsBack });
    }

    private list(start: number, vertices: number): void {
        /* which list the game draws first depends on where Joanna is, so none relies on another's */
        this.cullsBack = true;
        for (let at = start; ; at += 8) {
            const w0 = this.view.getUint32(at);
            const w1 = this.view.getUint32(at + 4);
            switch (w0 >>> 24) {
                case 0xb8:
                    return;
                case 0x04: {
                    const from = vertices + (w1 & 0xffffff);
                    const count = Math.floor((w0 & 0xffff) / VERTEX_BYTES);
                    for (let i = 0; i < count; i++)
                        this.loaded[((w0 >>> 16) & 15) + i] = this.vertex(from + i * VERTEX_BYTES);
                    break;
                }
                case 0xbf:
                    this.triangle(
                        ((w1 >>> 16) & 255) / 10,
                        ((w1 >>> 8) & 255) / 10,
                        (w1 & 255) / 10,
                    );
                    break;
                case 0xb1:
                    for (let i = 0; i < 4; i++)
                        this.triangle(
                            (w1 >>> (i * 8)) & 15,
                            (w1 >>> (i * 8 + 4)) & 15,
                            (w0 >>> (i * 4)) & 15,
                        );
                    break;
                case 0xb6:
                    if (w1 & CULL_BACK) this.cullsBack = false;
                    break;
                case 0xb7:
                    if (w1 & CULL_BACK) this.cullsBack = true;
                    break;
                default:
                /* what colours and textures a face: not asked for here */
            }
        }
    }
}

/** The faces of some of a background's rooms, by room number. */
export function readRoomFaces(
    file: Uint8Array,
    wanted: ReadonlySet<number>,
): ReadonlyMap<number, readonly Face[]> {
    const head = viewOf(file);
    /* the rooms' addresses count from an unpacked table, which the file holds packed */
    const saved = head.getUint32(0) - head.getUint32(8) - HEADER_BYTES;
    const table = viewOf(unzipRare(file.subarray(HEADER_BYTES)));
    const rooms = table.getUint32(ROOMS_AT) - SEGMENT;
    const found = new Map<number, readonly Face[]>();
    for (const room of wanted) {
        const at = rooms + room * ROOM_BYTES;
        const base = table.getUint32(at);
        const next = table.getUint32(at + ROOM_BYTES);
        guard(room > 0 && base !== 0 && next !== 0, `the background has no drawn room ${room}`);
        const start = base - SEGMENT - saved;
        const unpacked = unzipRare(file.subarray(start, start + next - base + PADDING));
        const place = {
            x: table.getFloat32(at + 4),
            y: table.getFloat32(at + 8),
            z: table.getFloat32(at + 12),
        };
        found.set(room, new RoomReader(unpacked, base, place).read());
    }
    return found;
}
