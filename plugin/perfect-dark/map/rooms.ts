/*! Derived from the Perfect Dark decompilation's src/game/bg.c, src/game/dlights.c, src/game/tex.c and
 * src/include/types.h, and the port's port/fast3d/gfx_pc.cpp (https://github.com/fgsfdsfgs/perfect_dark,
 * MIT, Copyright (c) 2022 Ryan Dwyer; fast3d Copyright (c) 2020 Emill, MaikelChan) */
import { guard } from '../pictures/guard.js';
import type { Wrap } from '../pictures/model.js';
import { unzipRare } from '../rom-files.js';

/*
 * What a background's rooms are drawn with (`bgdata/bg_<bg>.seg`), as triangles where they stand in
 * the world, in the units of the floor tiles. The file: the rooms' table, packed; the textures it
 * uses; the rooms' boxes; then each room, packed by itself, whose lists are the console's own
 * drawing commands. Big-endian throughout.
 */

export interface Surface {
    /** a texture of the ROM's bank */
    texture: number;
    wrapS: Wrap;
    wrapT: Wrap;
    /** drawn over what is behind it by its alpha */
    blend: boolean;
    cull: boolean;
    /** PER_CORNER numbers a corner, three corners a triangle: x, y, z, s and t in texels, then
     * red, green, blue and alpha to 1 */
    corners: number[];
}
export const PER_CORNER = 9;

export interface Room {
    number: number;
    surfaces: Surface[];
}

const HEADER_BYTES = 12;
const SEGMENT = 0x0f000000;
const ROOMS_AT = 4;
const ROOM_BYTES = 0x14;
const VERTEX_BYTES = 12;
/* a block is a list to draw, or the parent of others */
const PARENT = 1;
/* where a room's row has how brightly it is lit */
const BRIGHTEST_AT = 17;
const WRAPS: readonly Wrap[] = ['repeat', 'clamp', 'mirror'];
const CULL_BACK = 0x2000;
const LIGHTING = 0x20000;
const SHINE = 0x40000;
const FORCE_BLEND = 0x4000;
const RENDER_MODE = 0x031d;
/* a packed room is read this far past where the next starts, as the game does */
const PADDING = 8;

const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

/** One room's lists, read into triangles. */
class RoomReader {
    readonly surfaces = new Map<string, Surface>();
    private readonly corners: number[][] = [];
    private readonly view: DataView;
    private geometry = CULL_BACK;
    private scaleS = 1;
    private scaleT = 1;
    private origin = 0;
    private texture = -1;
    private wraps = 0;
    private blend = false;
    private coloursAt = 0;

    constructor(
        file: Uint8Array,
        private readonly base: number,
        private readonly at: readonly [number, number, number],
        private readonly brightest: number,
        private readonly hasSmallerCopies: (texture: number) => boolean,
    ) {
        this.view = viewOf(file);
    }

    private pointer(at: number): number {
        const p = this.view.getUint32(at);
        return p === 0 ? 0 : p - this.base;
    }

    /** the solid blocks, then the see-through ones */
    read(): Surface[] {
        this.blocks(this.pointer(8), false);
        this.blocks(this.pointer(12), true);
        return [...this.surfaces.values()];
    }

    private blocks(first: number, blend: boolean): void {
        for (let at = first; at !== 0; at = this.pointer(at + 4)) {
            if (this.view.getUint8(at) === PARENT) {
                this.blocks(this.pointer(at + 8), blend);
                continue;
            }
            const list = this.pointer(at + 8);
            if (list === 0) continue;
            this.blend = blend;
            this.list(list, this.pointer(at + 12), this.pointer(at + 16));
        }
    }

    private corner(at: number): number[] {
        const { view } = this;
        const c = this.coloursAt + view.getUint8(at + 7);
        const a = view.getUint8(c + 3) / 255;
        const xyz = [0, 1, 2].map(i => view.getInt16(at + 2 * i) + (this.at[i] ?? 0));
        const s = (view.getInt16(at + 8) * this.scaleS) / 32;
        const t = (view.getInt16(at + 10) * this.scaleT) / 32;
        if (this.geometry & LIGHTING) {
            const n = [0, 1, 2].map(i => view.getInt8(c + i) / 127);
            const light =
                Math.min(
                    1,
                    0.59 + Math.max(0, (n[0] ?? 0) * 0.6 + (n[1] ?? 0) * 0.65 + (n[2] ?? 0) * 0.35),
                ) * this.brightest;
            /* a shine stands by where its face looks */
            if (this.geometry & SHINE)
                return [
                    ...xyz,
                    (((n[0] ?? 0) + 1) / 4) * this.scaleS * 2048,
                    (((n[2] ?? 0) + 1) / 4) * this.scaleT * 2048,
                    light,
                    light,
                    light,
                    a,
                ];
            return [...xyz, s, t, light, light, light, a];
        }
        /* roomHighlight: no colour is brighter than the room is lit */
        const rgb = [0, 1, 2].map(i => view.getUint8(c + i) / 255);
        const held = Math.min(1, this.brightest / rgb.reduce((p, q) => Math.max(p, q), 1e-3));
        return [...xyz, s, t, ...rgb.map(v => v * held), a];
    }

    private triangle(x: number, y: number, z: number): void {
        if (x === y && y === z) return;
        const cull = (this.geometry & CULL_BACK) !== 0;
        const key = `${this.texture} ${this.wraps} ${this.blend} ${cull}`;
        let surface = this.surfaces.get(key);
        if (!surface) {
            surface = {
                texture: this.texture,
                wrapS: WRAPS[this.wraps >> 2] ?? 'repeat',
                wrapT: WRAPS[this.wraps & 3] ?? 'repeat',
                blend: this.blend,
                cull,
                corners: [],
            };
            this.surfaces.set(key, surface);
        }
        for (const i of [x, y, z]) {
            const c = this.corners[i];
            guard(c !== undefined, 'a room draws a corner it never loaded');
            c.forEach((v, j) => surface.corners.push(j === 3 || j === 4 ? v - this.origin : v));
        }
    }

    private list(start: number, vertices: number, colours: number): void {
        /* which list the game draws first depends on where Joanna is, so none relies on another's */
        this.geometry = CULL_BACK;
        for (let at = start; ; at += 8) {
            const w0 = this.view.getUint32(at);
            const w1 = this.view.getUint32(at + 4);
            const offset = w1 & 0xffffff;
            switch (w0 >>> 24) {
                case 0xb8:
                    return;
                case 0x07:
                    this.coloursAt = colours + offset;
                    break;
                case 0x04: {
                    const count = Math.floor((w0 & 0xffff) / VERTEX_BYTES);
                    for (let i = 0; i < count; i++)
                        this.corners[((w0 >>> 16) & 15) + i] = this.corner(
                            vertices + offset + i * VERTEX_BYTES,
                        );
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
                    this.geometry &= ~w1;
                    break;
                case 0xb7:
                    this.geometry |= w1;
                    break;
                case 0xb9:
                    if ((w0 & 0xffff) === RENDER_MODE) this.blend = (w1 & FORCE_BLEND) !== 0;
                    break;
                case 0xbb:
                    this.scaleS = (w1 >>> 16) / 0x10000;
                    this.scaleT = (w1 & 0xffff) / 0x10000;
                    break;
                case 0xc0:
                    this.texture = w1 & 0xfff;
                    this.wraps = (w0 >>> 20) & 15;
                    this.origin =
                        ((w0 >>> 18) & 3) === 2 && !this.hasSmallerCopies(this.texture) ? 0.5 : 0;
                    break;
                default:
                /* the console's timing and combiner set-up: nothing a picture from above shows */
            }
        }
    }
}
/** Each room of a background file, or those `wanted`, one at a time: a level's whole mesh is large. */
export function* readRooms(
    file: Uint8Array,
    hasSmallerCopies: (texture: number) => boolean,
    wanted?: ReadonlySet<number>,
): Generator<Room> {
    const head = viewOf(file);
    const unpackedBytes = head.getUint32(0);
    const packedBytes = head.getUint32(8);
    const table = viewOf(unzipRare(file.subarray(HEADER_BYTES)));
    /* the rooms' addresses count from the unpacked table's start, the file holds it packed */
    const saved = unpackedBytes - packedBytes - HEADER_BYTES;
    const rooms = table.getUint32(ROOMS_AT) - SEGMENT;
    for (let i = 1; table.getUint32(rooms + i * ROOM_BYTES) !== 0; i++) {
        const at = rooms + i * ROOM_BYTES;
        const next = table.getUint32(at + ROOM_BYTES);
        if (next === 0 || (wanted && !wanted.has(i))) continue;
        const base = table.getUint32(at);
        const start = base - SEGMENT - saved;
        const unpacked = unzipRare(file.subarray(start, start + next - base + PADDING));
        const brightest = table.getUint8(at + BRIGHTEST_AT) / 255;
        yield {
            number: i,
            surfaces: new RoomReader(
                unpacked,
                base,
                [table.getFloat32(at + 4), table.getFloat32(at + 8), table.getFloat32(at + 12)],
                brightest,
                hasSmallerCopies,
            ).read(),
        };
    }
}
