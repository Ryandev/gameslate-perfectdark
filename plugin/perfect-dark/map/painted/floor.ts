/*
 * The ground of one map floor as a picture has it, pixel by pixel: what the brush (brush.ts) paints
 * is judged by its height over it, and the light (light.ts) by which floor it belongs to.
 */
import type { FloorTile } from '../../nav/ground.js';
import { eachRow, spotOf, type Page } from './page.js';

/** a picture goes this far past the ground's edge (world units): its kerbs and gutters */
export const REACH = 60;
/** the ground's heights are kept by squares of this many pixels too, so most faces are told at once */
export const SQUARE = 16;

export interface Floor {
    /** the pixels with ground, then those near it */
    readonly cells: Int32Array;
    /** how many of them have ground */
    readonly walkable: number;
    /** each pixel's height of ground; NaN with none */
    readonly ground: Float32Array;
    /** the same, and past the ground's edge the height of the ground beside */
    readonly near: Float32Array;
    /** how many map floors under this one the ground is */
    readonly under: Uint8Array;
    /** the room the ground is of */
    readonly rooms: Uint16Array;
    /** the heights `near` has in each square of pixels */
    readonly highest: Float32Array;
    readonly lowest: Float32Array;
    /** the height of what is painted so far */
    readonly painted: Float32Array;
    /** RGBA; no alpha where nothing is painted */
    readonly pixels: Uint8Array;
}

/** The map's floors, upper first, each with the tiles that are its own. */
export type Tiles = ReadonlyArray<ReadonlyArray<Pick<FloorTile, 'room' | 'vertices'>>>;

/** The pixels beside one, up, down and across; none off the page. */
export function besides({ width, height }: Page, i: number): number[] {
    const across = i % width;
    return [
        ...(across > 0 ? [i - 1] : []),
        ...(across < width - 1 ? [i + 1] : []),
        ...(i >= width ? [i - width] : []),
        ...(i < width * (height - 1) ? [i + width] : []),
    ];
}

/** The highest ground of a floor and of those under it, which show where it has none of its own. */
export function floorOf(page: Page, floors: Tiles, shown: number): Floor {
    const size = page.width * page.height;
    const ground = new Float32Array(size).fill(NaN);
    const under = new Uint8Array(size);
    const rooms = new Uint16Array(size);
    const cells = new Int32Array(size);
    let count = 0;
    floors.slice(shown).forEach((tiles, depth) => {
        for (const { room, vertices } of tiles) {
            const [a, ...rest] = vertices.map(v => spotOf(page, v));
            rest.forEach((c, q) => {
                const b = rest[q - 1];
                if (!a || !b) return;
                eachRow(page, [a, b, c], (from, to, [atB, atC, byB, byC]) => {
                    for (let i = from; i <= to; i++) {
                        const n = i - from;
                        const y =
                            a.y + (b.y - a.y) * (atB + n * byB) + (c.y - a.y) * (atC + n * byC);
                        const was = ground[i] ?? NaN;
                        if (y <= was) continue;
                        if (Number.isNaN(was)) cells[count++] = i;
                        ground[i] = y;
                        under[i] = depth;
                        rooms[i] = room;
                    }
                });
            });
        }
    });
    const near = Float32Array.from(ground);
    const walkable = count;
    let edge: number[] = [];
    for (let c = 0; c < walkable; c++) {
        const i = cells[c] ?? 0;
        if (besides(page, i).some(j => Number.isNaN(near[j]))) edge.push(i);
    }
    for (let step = Math.max(1, Math.round(REACH * page.scale)); step > 0; step--) {
        const next: number[] = [];
        for (const i of edge)
            for (const j of besides(page, i)) {
                if (!Number.isNaN(near[j])) continue;
                near[j] = near[i] ?? NaN;
                under[j] = under[i] ?? 0;
                rooms[j] = rooms[i] ?? 0;
                cells[count++] = j;
                next.push(j);
            }
        edge = next;
    }
    return {
        cells: cells.slice(0, count),
        walkable,
        ground,
        near,
        under,
        rooms,
        ...reachBySquare(page, near, cells.subarray(0, count)),
        painted: new Float32Array(size).fill(-Infinity),
        pixels: new Uint8Array(size * 4),
    };
}

function reachBySquare({ width, height }: Page, near: Float32Array, cells: Int32Array) {
    const across = Math.ceil(width / SQUARE);
    const highest = new Float32Array(across * Math.ceil(height / SQUARE)).fill(-Infinity);
    const lowest = new Float32Array(highest.length).fill(Infinity);
    for (const i of cells) {
        const y = near[i] ?? NaN;
        const square =
            Math.floor(Math.floor(i / width) / SQUARE) * across + Math.floor((i % width) / SQUARE);
        if (y > (highest[square] ?? 0)) highest[square] = y;
        if (y < (lowest[square] ?? 0)) lowest[square] = y;
    }
    return { highest, lowest };
}
