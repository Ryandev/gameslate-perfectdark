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

/** A piece of a floor's ground. */
export interface GroundTile extends Pick<FloorTile, 'room' | 'vertices'> {
    /** nobody walks there: a roof, that hides no ground of its floor somebody does walk */
    isRoof?: boolean;
}
/** The map's floors, upper first, each with the tiles that are its own. */
export type Tiles = ReadonlyArray<ReadonlyArray<GroundTile>>;

/** What to add to a pixel's number for the one on its left, right, upper and lower side. */
export const sidesOf = ({ width }: Page): readonly number[] => [-1, 1, -width, width];

/* Fills the page's outermost pixels. */
function edge(of: Float32Array, width: number, value: number): void {
    of.fill(value, 0, width);
    of.fill(value, of.length - width);
    for (let i = width; i < of.length; i += width) of[i] = of[i - 1] = value;
}

/**
 * The highest ground of a floor, a roof only where nobody walks under it, and of the floors under it,
 * which show where it has none of its own.
 */
export function floorOf(page: Page, floors: Tiles, shown: number): Floor {
    const size = page.width * page.height;
    const ground = new Float32Array(size).fill(NaN);
    const under = new Uint8Array(size);
    const rooms = new Uint16Array(size);
    const cells = new Int32Array(size);
    let count = 0;
    /* the pixels with ground of the floor in hand that somebody walks, by its number, from 1 */
    const walked = new Uint8Array(size);
    floors.slice(shown).forEach((tiles, depth) => {
        const roofs = tiles.filter(tile => tile.isRoof);
        const own = depth + 1;
        for (const { room, vertices, isRoof = false } of [
            ...tiles.filter(tile => !tile.isRoof),
            ...roofs,
        ]) {
            const [a, ...rest] = vertices.map(v => spotOf(page, v));
            rest.forEach((c, q) => {
                const b = rest[q - 1];
                if (!a || !b) return;
                const up = b.y - a.y;
                const along = c.y - a.y;
                eachRow(page, [a, b, c], (from, to, { second, third, bySecond, byThird }) => {
                    for (let i = from; i <= to; i++) {
                        const n = i - from;
                        const y =
                            a.y + up * (second + n * bySecond) + along * (third + n * byThird);
                        const was = ground[i] ?? 0;
                        if (y <= was || (isRoof && walked[i] === own)) continue;
                        if (was !== was) cells[count++] = i;
                        ground[i] = y;
                        under[i] = depth;
                        rooms[i] = room;
                        if (!isRoof) walked[i] = own;
                    }
                });
            });
        }
    });
    /* The page's outermost pixels are no ground, so all that is has a pixel on each of its sides, which
     * nobody has to check. Nothing spreads to them, over the page's edge, nor is painted there: it would
     * be endlessly far under the ground. The outlines leave a margin many times as wide. */
    edge(ground, page.width, NaN);
    const near = Float32Array.from(ground);
    edge(near, page.width, Infinity);
    const inside = cells.subarray(0, count).filter(i => !Number.isNaN(ground[i]));
    cells.set(inside);
    count = inside.length;
    const walkable = count;
    const sides = sidesOf(page);
    /* Ring by ring past the edge: each ring is the stretch of `cells` the one before it added. Of the
     * ground itself, most has ground all round, which one sum tells. */
    let first = 0;
    for (let step = Math.max(1, Math.round(REACH * page.scale)); step > 0; step--) {
        const end = count;
        for (; first < end; first++) {
            const i = cells[first] ?? 0;
            const round =
                (near[i - 1] ?? 0) +
                (near[i + 1] ?? 0) +
                (near[i - page.width] ?? 0) +
                (near[i + page.width] ?? 0);
            if (!Number.isNaN(round)) continue;
            for (const side of sides) {
                const j = i + side;
                if (!Number.isNaN(near[j])) continue;
                near[j] = near[i] ?? 0;
                under[j] = under[i] ?? 0;
                rooms[j] = rooms[i] ?? 0;
                cells[count++] = j;
            }
        }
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
    for (let c = 0; c < cells.length; c++) {
        const i = cells[c] ?? 0;
        const y = near[i] ?? 0;
        const row = (i / width) | 0;
        const square = ((row / SQUARE) | 0) * across + (((i - row * width) / SQUARE) | 0);
        if (y > (highest[square] ?? 0)) highest[square] = y;
        if (y < (lowest[square] ?? 0)) lowest[square] = y;
    }
    return { highest, lowest };
}
