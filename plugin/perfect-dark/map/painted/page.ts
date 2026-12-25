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

/** The shares a triangle's second and third corners have of a pixel, and what each grows by a pixel. */
export interface Shares {
    second: number;
    third: number;
    bySecond: number;
    byThird: number;
}

/**
 * Some of a row of a triangle's pixels: `from` to `to`, both of the triangle, and the shares at the
 * first of them. The shares are the same object for every row: a visit may grow them as it goes.
 */
export type Row = (from: number, to: number, shares: Shares) => void;

/* where the side between two spots is at a height of the page; NaN when it doesn't reach it */
function crossing(a: Spot, b: Spot, v: number): number {
    if (a.v === b.v || (a.v < b.v ? v < a.v || v > b.v : v < b.v || v > a.v)) return NaN;
    return a.u + ((v - a.v) / (b.v - a.v)) * (b.u - a.u);
}

/** Twice the area of a triangle on the page: over 0 when its corners go round clockwise. */
export function twiceArea(triangle: Triangle): number {
    const a = triangle[0];
    const b = triangle[1];
    const c = triangle[2];
    return (b.u - a.u) * (c.v - a.v) - (c.u - a.u) * (b.v - a.v);
}

/** Visits the pixels whose middles are in a triangle, row by row. Nothing is unpacked, for the sandbox. */
export function eachRow(page: Page, triangle: Triangle, visit: Row): void {
    const a = triangle[0];
    const b = triangle[1];
    const c = triangle[2];
    const area = twiceArea(triangle);
    if (area === 0) return;
    const bySecond = (c.v - a.v) / area;
    const byThird = (a.v - b.v) / area;
    const shares = { second: 0, third: 0, bySecond, byThird };
    const last = Math.min(page.height - 1, Math.floor(Math.max(a.v, b.v, c.v) - 0.5));
    for (let row = Math.max(0, Math.ceil(Math.min(a.v, b.v, c.v) - 0.5)); row <= last; row++) {
        const v = row + 0.5;
        const ab = crossing(a, b, v);
        const bc = crossing(b, c, v);
        const ca = crossing(c, a, v);
        let left = Infinity;
        let right = -Infinity;
        /* a side that isn't there is NaN, which is neither under nor over */
        if (ab < left) left = ab;
        if (ab > right) right = ab;
        if (bc < left) left = bc;
        if (bc > right) right = bc;
        if (ca < left) left = ca;
        if (ca > right) right = ca;
        const from = Math.max(0, Math.ceil(left - 0.5));
        const to = Math.min(page.width - 1, Math.floor(right - 0.5));
        if (from > to) continue;
        const du = from + 0.5 - a.u;
        const dv = v - a.v;
        const start = row * page.width;
        shares.second = (du * (c.v - a.v) - (c.u - a.u) * dv) / area;
        shares.third = ((b.u - a.u) * dv - du * (b.v - a.v)) / area;
        visit(start + from, start + to, shares);
    }
}
