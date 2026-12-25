import type { Vertex } from '../level-files.js';

/** A picture's size in pixels, and where the world lies on it: the frame its outline has, finer. */
export interface Page {
    readonly width: number;
    readonly height: number;
    /** pixels to a world unit, a hundred of which are a metre */
    readonly scale: number;
    readonly left: number;
    readonly top: number;
}

/** The part of a page some places of the world are in, and `past` units of the world round them. */
export function cropTo(page: Page, places: Iterable<Vertex>, past: number): Crop {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const place of places) {
        const { u, v } = spotOf(page, place);
        left = Math.min(left, u);
        right = Math.max(right, u);
        top = Math.min(top, v);
        bottom = Math.max(bottom, v);
    }
    const margin = Math.ceil(past * page.scale) + 1;
    const x = Math.max(0, Math.floor(left) - margin);
    const y = Math.max(0, Math.floor(top) - margin);
    return {
        ...page,
        width: Math.max(1, Math.min(page.width, Math.ceil(right) + margin) - x),
        height: Math.max(1, Math.min(page.height, Math.ceil(bottom) + margin) - y),
        left: page.left - x,
        top: page.top - y,
        x,
        y,
    };
}

/** A part of a page as a page of its own, and where its corner is on the whole one. */
export interface Crop extends Page {
    readonly x: number;
    readonly y: number;
}

/** A place on the page, in pixels, and its height in the world. */
export interface Spot {
    readonly u: number;
    readonly v: number;
    readonly y: number;
}

export type Triangle = readonly [Spot, Spot, Spot];

export const spotOf = (page: Page, { x, y, z }: Vertex): Spot => ({
    u: page.scale * x + page.left,
    v: page.scale * z + page.top,
    y,
});

/**
 * Some of a row of a triangle's pixels: `from` to `to`, both of the triangle, and the shares its
 * second and third corners have of the first of them, and how much those grow by a pixel.
 */
export type Row = (
    from: number,
    to: number,
    [second, third, bySecond, byThird]: readonly [number, number, number, number],
) => void;

/* where the side between two spots is at a height of the page, if it reaches it */
function crossing(a: Spot, b: Spot, v: number): number | null {
    if (a.v === b.v || v < Math.min(a.v, b.v) || v > Math.max(a.v, b.v)) return null;
    return a.u + ((v - a.v) / (b.v - a.v)) * (b.u - a.u);
}

/** Twice the area of a triangle on the page: over 0 when its corners go round clockwise. */
export const twiceArea = ([a, b, c]: Triangle): number =>
    (b.u - a.u) * (c.v - a.v) - (c.u - a.u) * (b.v - a.v);

/** Visits the pixels whose middles are in a triangle, row by row. */
export function eachRow(page: Page, triangle: Triangle, visit: Row): void {
    const [a, b, c] = triangle;
    const area = twiceArea(triangle);
    if (area === 0) return;
    const bySecond = (c.v - a.v) / area;
    const byThird = (a.v - b.v) / area;
    const last = Math.min(page.height - 1, Math.floor(Math.max(a.v, b.v, c.v) - 0.5));
    for (let row = Math.max(0, Math.ceil(Math.min(a.v, b.v, c.v) - 0.5)); row <= last; row++) {
        const v = row + 0.5;
        let [left, right] = [Infinity, -Infinity];
        for (const u of [crossing(a, b, v), crossing(b, c, v), crossing(c, a, v)]) {
            if (u === null) continue;
            if (u < left) left = u;
            if (u > right) right = u;
        }
        const from = Math.max(0, Math.ceil(left - 0.5));
        const to = Math.min(page.width - 1, Math.floor(right - 0.5));
        if (from > to) continue;
        const du = from + 0.5 - a.u;
        const dv = v - a.v;
        const start = row * page.width;
        visit(start + from, start + to, [
            (du * (c.v - a.v) - (c.u - a.u) * dv) / area,
            ((b.u - a.u) * dv - du * (b.v - a.v)) / area,
            bySecond,
            byThird,
        ]);
    }
}
