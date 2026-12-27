import { describe, expect, it } from 'vitest';
import type { Vertex } from '../level-files.js';
import type { Surface } from '../rooms.js';
import { paint } from './brush.js';
import { floorOf, REACH, type Floor, type Tiles } from './floor.js';
import { finish, gainOf, lightOf } from './light.js';
import type { Page } from './page.js';
import { texelAt, TextureSizes } from './texture-sizes.js';

/* a page of one unit a pixel, made-up floors */
const N = 400;
const PAGE: Page = { width: N, height: N, scale: 1, left: 0, top: 0 };
const ROOM = 7;
type Box = readonly [x0: number, z0: number, x1: number, z1: number];
/** A square of ground or of a drawn face, its face up. */
const square = ([x0, z0, x1, z1]: Box, y: number): Vertex[] => [
    { x: x0, y, z: z0 },
    { x: x0, y, z: z1 },
    { x: x1, y, z: z1 },
    { x: x1, y, z: z0 },
];
const RED = [1, 0, 0] as const;
const GREEN = [0, 1, 0] as const;
const GREY = [0.5, 0.5, 0.5] as const;
function faces(rgb: readonly number[], ...quads: Vertex[][]): Surface {
    const corners: number[] = [];
    for (const [a, b, c, d] of quads)
        for (const v of [a, b, c, a, c, d]) if (v) corners.push(v.x, v.y, v.z, 0, 0, ...rgb, 1);
    return { texture: 1, wrapS: 'repeat', wrapT: 'repeat', blend: false, cull: true, corners };
}
const PLAIN = new TextureSizes({
    width: 1,
    height: 1,
    rgba: new Uint8Array([200, 200, 200, 255]),
});
const draw = (floor: Floor, surface: Surface, room = ROOM): void =>
    paint(PAGE, floor, { room, surface, texture: PLAIN });
const at = ({ pixels }: Floor, x: number, z: number): number[] => [
    ...pixels.subarray((z * N + x) * 4, (z * N + x) * 4 + 4),
];
const red = (floor: Floor, x: number, z: number): number => at(floor, x, z)[0] ?? 0;
const BOX: Box = [100, 100, 200, 200];
const WHOLE: Box = [0, 0, N, N];
const tilesOf = (...floors: Vertex[][][]): Tiles =>
    floors.map(tiles => tiles.map(vertices => ({ room: ROOM, vertices })));
const oneFloor = (): Floor => floorOf(PAGE, tilesOf([square(BOX, 0)]), 0);

describe('a map floor seen from straight above', () => {
    it('DRAWN-01: paints the ground where the outline has it, and nothing past a small margin', () => {
        const floor = oneFloor();
        draw(floor, faces(RED, square(WHOLE, 0)));
        expect(at(floor, 100, 150)[3]).toBe(255);
        expect(at(floor, 199 + REACH, 150)[3]).toBe(255);
        expect(at(floor, 201 + REACH, 150)).toEqual([0, 0, 0, 0]);
        finish(PAGE, floor, 1);
        expect(red(floor, 220, 150)).toBeLessThan(red(floor, 150, 150) / 2);
    });

    it('DRAWN-01: keeps the ground at one edge of the page off the other', () => {
        const floor = floorOf(PAGE, tilesOf([square([0, 100, 50, 200], 0)]), 0);
        draw(floor, faces(RED, square(WHOLE, 0)));
        finish(PAGE, floor, 1);
        expect(at(floor, 1, 150)[3]).toBe(255);
        for (const x of [0, N - 2, N - 1])
            for (const z of [149, 150, 151]) expect(at(floor, x, z)).toEqual([0, 0, 0, 0]);
    });

    it('DRAWN-04: paints the room somebody walks, not the roof over it, and the roof where nobody does', () => {
        const roof = { room: 8, vertices: square([100, 100, 300, 200], 300), isRoof: true };
        const walked = { room: ROOM, vertices: square(BOX, 0) };
        for (const tiles of [
            [roof, walked],
            [walked, roof],
        ]) {
            const floor = floorOf(PAGE, [tiles], 0);
            draw(floor, faces(GREEN, square([100, 100, 300, 200], 300)), 8);
            draw(floor, faces(RED, square(BOX, 0)));
            expect(red(floor, 150, 150)).toBeGreaterThan(100);
            expect(at(floor, 150, 150)[1]).toBe(0);
            expect(at(floor, 250, 150)[1]).toBeGreaterThan(100);
        }
        /* a balcony is walked too: seen from above it's what shows */
        const both = floorOf(PAGE, [[walked, { ...roof, isRoof: false }]], 0);
        draw(both, faces(GREEN, square([100, 100, 300, 200], 300)), 8);
        expect(at(both, 150, 150)[1]).toBeGreaterThan(100);
    });

    it('DRAWN-02: cuts away what is over head height, and a ceiling by its back', () => {
        const floor = oneFloor();
        draw(floor, faces(RED, square(BOX, 0)));
        draw(floor, faces(GREEN, square(BOX, 300)));
        draw(floor, faces(GREEN, square(BOX, 100).reverse()));
        expect(red(floor, 150, 150)).toBeGreaterThan(100);
        expect(at(floor, 150, 150)[1]).toBe(0);
        /* what a head clears is seen: a table */
        draw(floor, faces(GREEN, square(BOX, 90)));
        expect(at(floor, 150, 150)[1]).toBeGreaterThan(100);
    });

    it('DRAWN-02: lets a marking seen through lie on its floor', () => {
        const floor = oneFloor();
        draw(floor, faces(RED, square(BOX, 0)));
        const half = faces(GREEN, square(BOX, 0));
        half.corners.forEach((_, i) => {
            if (i % 9 === 8) half.corners[i] = 0.5;
        });
        /* off the line its two triangles share */
        const before = red(floor, 160, 130);
        draw(floor, { ...half, blend: true });
        expect(red(floor, 160, 130)).toBeCloseTo(before / 2, -1);
        expect(at(floor, 160, 130)[1]).toBeGreaterThan(50);
    });

    it('DRAWN-02: has a soft shadow at the foot of a fall, on the lower side alone', () => {
        const ledge = square([100, 100, 150, 200], 140);
        const ground = square([150, 100, 300, 200], 0);
        const floor = floorOf(PAGE, tilesOf([ledge, ground]), 0);
        draw(floor, faces(RED, ledge, ground));
        finish(PAGE, floor, 1);
        const open = red(floor, 290, 150);
        expect(red(floor, 151, 150)).toBeLessThan(open * 0.6);
        expect(red(floor, 200, 150)).toBeGreaterThan(red(floor, 151, 150));
        expect(red(floor, 200, 150)).toBeLessThan(open);
        expect(red(floor, 148, 150)).toBe(open);
    });

    it.each([
        ['repeat', [3, 0, 1, 3, 0]],
        ['clamp', [0, 0, 1, 3, 3]],
        ['mirror', [0, 0, 1, 3, 3, 2, 0, 0]],
    ] as const)('takes a texture past its side as %s has it', (wrap, texels) => {
        const places = [-0.5, 0.5, 1.5, 3.5, 4.5, 5.5, 7.5, 8.5];
        expect(places.slice(0, texels.length).map(place => texelAt(wrap, place, 4))).toEqual(
            texels,
        );
    });

    it('DRAWN-02: cuts away a lamp on the wall past the ground, and another room poking through', () => {
        const floor = oneFloor();
        const lamp: Box = [205, 140, 215, 160];
        draw(floor, faces(GREEN, square(lamp, 90)));
        expect(at(floor, 210, 150)[3]).toBe(0);
        draw(floor, faces(GREEN, square(BOX, 6)), ROOM + 1);
        expect(at(floor, 150, 150)[3]).toBe(0);
        /* its doorstep does show */
        draw(floor, faces(GREEN, square(BOX, 5)), ROOM + 1);
        expect(at(floor, 150, 150)[3]).toBe(255);
    });

    it('DRAWN-02: shows a lower floor darker, and never a higher one', () => {
        const upper = square([100, 100, 150, 200], 500);
        const lower = square(BOX, 0);
        const floors = [0, 1].map(shown => floorOf(PAGE, tilesOf([upper], [lower]), shown));
        for (const floor of floors) {
            draw(floor, faces(RED, upper, lower));
            finish(PAGE, floor, 1);
        }
        const [first, second] = floors;
        if (!first || !second) throw new Error('two floors were asked for');
        expect(red(first, 120, 150)).toBeGreaterThan(100);
        expect(red(first, 195, 105)).toBeGreaterThan(0);
        expect(red(first, 195, 105)).toBeLessThan(red(first, 105, 105) * 0.6);
        expect(at(second, 120, 150)).toEqual(at(second, 180, 150));
    });

    it('DRAWN-02: raises a dark level, one number for all its floors, and holds what is bright back', () => {
        const floor = oneFloor();
        draw(floor, faces([0.01, 0.01, 0.01], square(BOX, 0)));
        const dark = lightOf(floor);
        expect(dark.count).toBe(100 * 100);
        expect(gainOf([dark])).toBeGreaterThan(1.5);
        /* never darkened, and by the light of every floor */
        const lit = { sum: 200 * dark.count, count: dark.count };
        expect(gainOf([lit])).toBe(1);
        expect(gainOf([dark, lit])).toBeLessThan(gainOf([dark]));
        const raised = [GREY, [1, 1, 1]].map(rgb => {
            const lamp = oneFloor();
            draw(lamp, faces(rgb, square(BOX, 0)));
            const before = red(lamp, 150, 150);
            finish(PAGE, lamp, 2);
            return red(lamp, 150, 150) / before;
        });
        expect(raised[1]).toBeLessThan(raised[0] ?? 0);
        expect(raised[1]).toBeLessThan(1.2);
    });

    it('DRAWN-02: has no hole in the ground: a small gap is as the floor round it, a wide one dark', () => {
        const wide = floorOf(PAGE, tilesOf([square(WHOLE, 0)]), 0);
        /* a frame of red round the page, and a red island in it but for a gap */
        const island: Box[] = [
            [100, 100, 300, 140],
            [100, 160, 300, 300],
        ];
        draw(wide, faces(RED, ...island.map(box => square(box, 0))));
        finish(PAGE, wide, 1);
        expect(red(wide, 200, 150)).toBeGreaterThan(100);
        const bare = oneFloor();
        finish(PAGE, bare, 1);
        expect(at(bare, 150, 150)).toEqual([38, 41, 54, 255]);
    });
});
