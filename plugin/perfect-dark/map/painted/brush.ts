/*
 * Paints what a room is drawn with onto a map floor's picture, seen from straight above. What stands
 * over head height is cut away, and a ceiling, whose back is up, as the game's own camera leaves
 * it out. Written for the sandbox's interpreter: the inner loop unpacks nothing.
 */
import { PER_CORNER, type Surface } from '../rooms.js';
import { SQUARE, type Floor } from './floor.js';
import { eachRow, spotOf, twiceArea, type Page, type Spot, type Triangle } from './page.js';
import { texelAt, type TextureSizes } from './texture-sizes.js';

/** what is this far over the ground is cut away: over a head, or a wall's lamp (world units) */
export const HEAD = 150;
/* past the ground's edge, no more than a kerb: what is higher hangs on the wall there */
const KERB = 40;
/* on another room's ground, only what lies flush with it: higher is the slope of a room under this
 * one, poking through its floor */
const FLUSH = 5;
/* the drawn floor lies on its tile to the unit; a gutter or a grating's bed is a little under it */
const SINK = 120;
/* what is let through less than this isn't painted */
const FAINTEST = 0.03;

/* The game's light, raised most where there is least; full light leaves a texture as it is. */
const LEAST_LIGHT = 0.02;
const [KEPT, DARKEST, RAISED] = [0.4, 0.33, 0.54];
const LIGHT = Float32Array.from({ length: 256 }, (_, i) => {
    const bright = Math.max(LEAST_LIGHT, i / 255);
    return Math.min(1, bright * KEPT + DARKEST + RAISED * Math.sqrt(bright)) / bright;
});

type Three = readonly [number, number, number];

/** Whether anything of a triangle can be at the height of the ground near it. */
function isNearGround(page: Page, floor: Floor, spots: Triangle): boolean {
    const across = Math.ceil(page.width / SQUARE);
    const down = Math.ceil(page.height / SQUARE);
    const [a, b, c] = spots;
    const from = Math.max(0, Math.floor(Math.min(a.u, b.u, c.u) / SQUARE));
    const to = Math.min(across - 1, Math.floor(Math.max(a.u, b.u, c.u) / SQUARE));
    const last = Math.min(down - 1, Math.floor(Math.max(a.v, b.v, c.v) / SQUARE));
    const low = Math.min(a.y, b.y, c.y) - HEAD;
    const high = Math.max(a.y, b.y, c.y) + SINK;
    for (let y = Math.max(0, Math.floor(Math.min(a.v, b.v, c.v) / SQUARE)); y <= last; y++)
        for (let square = y * across + from; square <= y * across + to; square++)
            if (low <= (floor.highest[square] ?? 0) && high >= (floor.lowest[square] ?? 0))
                return true;
    return false;
}

/** How many texels a triangle has to a pixel, along the way it is squeezed most. */
function texelsAPixel(triangle: Triangle, s: Three, t: Three): number {
    const [a, b, c] = triangle;
    const along = (by: (at: Spot) => number): number =>
        Math.hypot(
            s[1] * (by(c) - by(a)) - s[2] * (by(b) - by(a)),
            t[1] * (by(c) - by(a)) - t[2] * (by(b) - by(a)),
        );
    return (
        Math.max(
            along(({ v }) => v),
            along(({ u }) => u),
        ) / Math.abs(twiceArea(triangle))
    );
}

/** A surface, the room that draws it and its texture. */
export interface Drawn {
    room: number;
    surface: Omit<Surface, 'corners'> & { corners: ArrayLike<number> };
    texture: TextureSizes;
}

/** Paints one surface of a room; the solid ones go before those seen through. */
export function paint(page: Page, floor: Floor, { room, surface, texture }: Drawn): void {
    const { corners, wrapS, wrapT, blend, cull } = surface;
    const { near, ground, rooms, painted, pixels } = floor;
    /* what is seen through may lie right on what is under it */
    const behind = blend ? 1 : 0;
    const spotAt = (at: number): Spot =>
        spotOf(page, { x: corners[at] ?? 0, y: corners[at + 1] ?? 0, z: corners[at + 2] ?? 0 });
    for (let at = 0; at < corners.length; at += 3 * PER_CORNER) {
        const spots = [spotAt(at), spotAt(at + PER_CORNER), spotAt(at + 2 * PER_CORNER)] as const;
        const area = twiceArea(spots);
        if (area === 0 || (cull && area > 0) || !isNearGround(page, floor, spots)) continue;
        /* the first corner's number, and how much more the second's and the third's are */
        const grown = (part: number): Three => {
            const first = corners[at + part] ?? 0;
            return [
                first,
                (corners[at + PER_CORNER + part] ?? 0) - first,
                (corners[at + 2 * PER_CORNER + part] ?? 0) - first,
            ];
        };
        const [y0, y1, y2] = grown(1);
        const s = grown(3);
        const t = grown(4);
        const [[s0, s1, s2], [t0, t1, t2]] = [s, t];
        const [[r0, r1, r2], [g0, g1, g2], [b0, b1, b2]] = [grown(5), grown(6), grown(7)];
        const [a0, a1, a2] = grown(8);
        const { width, height, rgba } = texture.forTexelsAPixel(texelsAPixel(spots, s, t));
        const shrunkS = width / texture.whole.width;
        const shrunkT = height / texture.whole.height;
        eachRow(page, spots, (from, to, shares) => {
            const byB = shares.bySecond;
            const byC = shares.byThird;
            let second = shares.second - byB;
            let third = shares.third - byC;
            for (let i = from; i <= to; i++) {
                second += byB;
                third += byC;
                const y = y0 + y1 * second + y2 * third;
                if (y <= (painted[i] ?? 0) - behind) continue;
                const stands = near[i] ?? 0;
                /* far from any ground that is NaN, and nothing is near it */
                if (!(y <= stands + HEAD) || y < stands - SINK) continue;
                if (y > stands + FLUSH) {
                    const over = Number.isNaN(ground[i]) ? KERB : rooms[i] === room ? HEAD : FLUSH;
                    if (y > stands + over) continue;
                }
                const texel =
                    (texelAt(wrapT, (t0 + t1 * second + t2 * third) * shrunkT, height) * width +
                        texelAt(wrapS, (s0 + s1 * second + s2 * third) * shrunkS, width)) *
                    4;
                const alpha = blend
                    ? ((rgba[texel + 3] ?? 0) / 255) * (a0 + a1 * second + a2 * third)
                    : 1;
                if (alpha < FAINTEST) continue;
                const red = r0 + r1 * second + r2 * third;
                const green = g0 + g1 * second + g2 * third;
                const blue = b0 + b1 * second + b2 * third;
                const bright = Math.floor(255 * (red * 0.3 + green * 0.5 + blue * 0.2));
                const light = LIGHT[Math.max(0, Math.min(255, bright))] ?? 1;
                const o = i * 4;
                const share = pixels[o + 3] ? alpha : 1;
                const kept = 1 - share;
                const by = light * share;
                pixels[o] = Math.min(255, (pixels[o] ?? 0) * kept + (rgba[texel] ?? 0) * red * by);
                pixels[o + 1] = Math.min(
                    255,
                    (pixels[o + 1] ?? 0) * kept + (rgba[texel + 1] ?? 0) * green * by,
                );
                pixels[o + 2] = Math.min(
                    255,
                    (pixels[o + 2] ?? 0) * kept + (rgba[texel + 2] ?? 0) * blue * by,
                );
                pixels[o + 3] = 255;
                if (y > (painted[i] ?? 0)) painted[i] = y;
            }
        });
    }
}
