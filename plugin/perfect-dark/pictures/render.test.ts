import { describe, expect, it } from 'vitest';
import type { Corner, Face, Material } from './model.js';
import { liftDark, renderFaces } from './render.js';

const SOLID: Material = {
    texture: null,
    wrapS: 'repeat',
    wrapT: 'repeat',
    blend: false,
    decal: false,
    writesDepth: true,
    cullBack: true,
};
type Colour = readonly [number, number, number, number];

/** Two faces making a rectangle turned to the viewer. */
function rect(
    [x0, y0, x1, y1]: readonly [number, number, number, number],
    {
        z = 0,
        colour = [1, 1, 1, 1],
        material = {},
        texels = 0,
    }: { z?: number; colour?: Colour; material?: Partial<Material>; texels?: number } = {},
): Face[] {
    const [r, g, b, a] = colour;
    const corner = (x: number, y: number): Corner => ({
        x,
        y,
        z,
        s: ((x - x0) / (x1 - x0)) * texels,
        t: 0,
        r,
        g,
        b,
        a,
    });
    const [p, q, s, t] = [corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)];
    return [
        { corners: [p, q, s], material: { ...SOLID, ...material } },
        { corners: [p, s, t], material: { ...SOLID, ...material } },
    ];
}
const SIZE = 32;
const draw = (faces: Face[], texture: Parameters<typeof renderFaces>[1] = () => null) =>
    renderFaces(faces, texture, SIZE);
const at = (picture: ReturnType<typeof draw>, x: number, y: number) => [
    ...(picture?.rgba.subarray((y * SIZE + x) * 4, (y * SIZE + x) * 4 + 4) ?? []),
];
const RED = [1, 0.5, 0.5, 1] as const;
const GREEN = [0.5, 1, 0.5, 1] as const;
const [red, green] = [
    [255, 128, 128, 255],
    [128, 255, 128, 255],
];

describe('renderFaces', () => {
    it('fills the picture with the item, up at the top, clear round it', () => {
        const wide = draw([
            ...rect([0, 0, 100, 25], { colour: RED }),
            ...rect([0, 25, 100, 50], { colour: GREEN }),
        ]);
        expect(at(wide, 16, 12)).toEqual(green);
        expect(at(wide, 16, 20)).toEqual(red);
        expect(at(wide, 2, 16)[3]).toBe(255);
        expect(at(wide, 0, 16)[3]).toBeLessThan(255);
        expect(at(wide, 16, 4)).toEqual([0, 0, 0, 0]);
    });

    it('shows the nearer surface whichever is drawn first, and none from behind', () => {
        const [near, far] = [
            rect([0, 0, 10, 10], { z: 5, colour: RED }),
            rect([0, 0, 10, 10], { z: 1, colour: GREEN }),
        ];
        expect(at(draw([...near, ...far]), 16, 16)).toEqual(red);
        expect(at(draw([...far, ...near]), 16, 16)).toEqual(red);
        const turned = near.map(f => ({
            ...f,
            corners: [f.corners[1], f.corners[0], f.corners[2]] as const,
        }));
        expect(at(draw([...far, ...turned]), 16, 16)).toEqual(green);
        const open = turned.map(f => ({ ...f, material: { ...SOLID, cullBack: false } }));
        expect(at(draw([...far, ...open]), 16, 16)).toEqual(red);
    });

    it('lays a see-through surface over what is behind it, and hides nothing by it', () => {
        const glass = { material: { blend: true, writesDepth: false } };
        const back = rect([0, 0, 10, 10], { colour: [1, 1, 1, 1] });
        const pane = rect([0, 0, 10, 10], { z: 9, colour: [0, 0, 0, 0.5], ...glass });
        expect(at(draw([...back, ...pane]), 16, 16)).toEqual([128, 128, 128, 255]);
        expect(at(draw([...pane, ...back]), 16, 16)).toEqual([255, 255, 255, 255]);
        const alone = draw(rect([0, 0, 10, 10], { colour: [1, 1, 1, 0.5], ...glass }));
        expect(at(alone, 16, 16)).toEqual([255, 255, 255, 128]);
    });

    it('draws a decal on the surface it lies on, not one far behind it', () => {
        const base = rect([0, 0, 100, 100], { colour: RED });
        const mark = (z: number) =>
            rect([0, 0, 100, 100], {
                z,
                colour: GREEN,
                material: { decal: true, writesDepth: false },
            });
        expect(at(draw([...base, ...mark(0)]), 16, 16)).toEqual(green);
        expect(at(draw([...base, ...mark(-20)]), 16, 16)).toEqual(red);
    });

    it.each([
        ['repeat', [true, false, true, false]],
        ['mirror', [true, false, false, true]],
        ['clamp', [true, false, false, false]],
    ] as const)('runs a texture past its edge: %s', (wrapS, lit) => {
        /* 4 texels, white then grey, drawn over 16 */
        const rgba = new Uint8Array(4 * 4).map((_, i) => (i < 8 || i % 4 === 3 ? 255 : 128));
        const picture = draw(rect([0, 0, 16, 16], { texels: 16, material: { wrapS } }), () => ({
            width: 4,
            height: 1,
            rgba,
        }));
        /* the middle of each of the first four pairs of texels */
        const seen = [0.5, 2.5, 4.5, 6.5].map(
            s => at(picture, Math.round(1 + (s / 16) * 30), 16)[0],
        );
        expect(seen.map(v => (v ?? 0) > 190)).toEqual(lit);
    });

    it('lights a dark item enough to be seen on the dark page, and leaves others as drawn', () => {
        const dark = draw(rect([0, 0, 10, 10], { colour: [0.05, 0.05, 0.05, 1] }));
        expect(at(dark, 16, 16)[0]).toBeGreaterThan(55);
        const glass = { size: 1, rgba: Uint8Array.of(10, 10, 10, 60) };
        liftDark(glass);
        expect(glass.rgba[0]).toBeGreaterThan(55);
        expect(glass.rgba[3]).toBe(60);
        const half = draw(rect([0, 0, 10, 10], { colour: [0.5, 0.5, 0.5, 1] }));
        expect(at(half, 16, 16)[0]).toBe(128);
        const clear = { size: 1, rgba: new Uint8Array(4) };
        liftDark(clear);
        expect([...clear.rgba]).toEqual([0, 0, 0, 0]);
    });

    /** A square with its own colour, texture place and depth at each corner. */
    const varied = (
        corners: Record<'topLeft' | 'topRight' | 'low', Partial<Corner>>,
        material: Partial<Material> = {},
    ): Face[] =>
        rect([0, 0, 10, 10], { material }).map(face => {
            const vary = (c: Corner): Corner => ({
                ...c,
                ...(c.y === 0 ? corners.low : c.x === 0 ? corners.topLeft : corners.topRight),
            });
            const [a, b, c] = face.corners;
            return { ...face, corners: [vary(a), vary(b), vary(c)] };
        });

    it('changes colour and depth down a face as well as across it', () => {
        const picture = draw(
            varied({
                topLeft: { r: 1, g: 0.5, b: 0.5 },
                topRight: { r: 0.5, g: 1, b: 0.5 },
                low: { r: 0.5, g: 0.5, b: 1 },
            }),
        );
        const strongest = (x: number, y: number) => {
            const [r = 0, g = 0, b = 0] = at(picture, x, y);
            return r > g && r > b ? 'red' : g > b ? 'green' : 'blue';
        };
        expect([strongest(4, 3), strongest(27, 3), strongest(4, 28), strongest(27, 28)]).toEqual([
            'red',
            'green',
            'blue',
            'blue',
        ]);
        /* a leaning face passes through an upright one half way down */
        const crossing = draw([
            ...rect([0, 0, 10, 10], { z: 5, colour: RED }),
            ...varied({
                topLeft: { z: 10, r: 0.5, b: 0.5 },
                topRight: { z: 10, r: 0.5, b: 0.5 },
                low: { z: 0, r: 0.5, b: 0.5 },
            }),
        ]);
        expect([at(crossing, 16, 8), at(crossing, 16, 24)]).toEqual([green, red]);
    });

    it('lays a texture down the face as well as across, wrapped each way by its own rule', () => {
        /* red, green over blue, white; the top of the face shows the texture's first row */
        const texels = [
            [255, 0, 0, 255],
            [0, 255, 0, 255],
            [0, 0, 255, 255],
            [255, 255, 255, 255],
        ];
        const texture = { width: 2, height: 2, rgba: Uint8Array.from(texels.flat()) };
        const spread = (size: number, material: Partial<Material>) =>
            draw(
                varied({ topLeft: { t: 0 }, topRight: { t: 0 }, low: { t: size } }, material).map(
                    face => {
                        const across = (c: Corner): Corner => ({ ...c, s: (c.x / 10) * 2 });
                        const [a, b, c] = face.corners;
                        return { ...face, corners: [across(a), across(b), across(c)] };
                    },
                ),
                () => texture,
            );
        const plain = spread(2, { wrapS: 'clamp', wrapT: 'clamp' });
        /* whole texels sit where s and t are whole: the start of each half */
        expect(at(plain, 1, 1)[0]).toBeGreaterThan(200);
        expect(at(plain, 17, 1)[1]).toBeGreaterThan(200);
        expect(at(plain, 1, 17)[2]).toBeGreaterThan(200);
        expect(Math.min(...at(plain, 17, 17))).toBeGreaterThan(200);
        /* half way between two texels across, their even mix */
        expect(at(plain, 8, 1).map(v => Math.round(v / 32))).toEqual([4, 4, 0, 8]);
        expect(at(plain, 1, 8).map(v => Math.round(v / 32))).toEqual([4, 0, 4, 8]);
        /* past its end down: from the start again, or its last row held */
        const deep = (wrapT: Material['wrapT']) => at(spread(4, { wrapS: 'clamp', wrapT }), 1, 17);
        const [red = 0, , blue = 0] = deep('repeat');
        expect(red).toBeGreaterThan(blue + 100);
        expect(deep('clamp')[2]).toBeGreaterThan(200);
    });

    it("tints a texture by the face's light, and lets it through by both their alphas", () => {
        const texture = { width: 1, height: 1, rgba: Uint8Array.of(200, 160, 120, 128) };
        const lit = { colour: [0.5, 1, 1, 0.5] as const };
        const glass = draw(
            rect([0, 0, 10, 10], { ...lit, material: { blend: true, writesDepth: false } }),
            () => texture,
        );
        expect(at(glass, 16, 16)).toEqual([100, 160, 120, 64]);
        expect(
            at(
                draw(rect([0, 0, 10, 10], lit), () => texture),
                16,
                16,
            ),
        ).toEqual([100, 160, 120, 255]);
    });

    it('lightens a nearly black item only so far', () => {
        const black = { size: 1, rgba: Uint8Array.of(2, 2, 2, 255) };
        liftDark(black);
        expect(black.rgba[0]).toBe(Math.round((2 / 255) ** 0.45 * 255));
    });

    it('is no picture when nothing shows', () => {
        expect(draw([])).toBeNull();
        const [face] = rect([0, 0, 10, 10]);
        const point = face && {
            ...face,
            corners: [face.corners[0], face.corners[0], face.corners[0]] as const,
        };
        expect(draw(point ? [point] : [])).toBeNull();
    });
});
