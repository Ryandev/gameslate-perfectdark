import { describe, expect, it } from 'vitest';
import {
    faces,
    load,
    matrix,
    plainModel,
    setColours,
    square,
    squareFaces,
    syntheticModel,
    type Command,
    type SyntheticNode,
} from '../synthetic-model.js';
import { poseOf } from './item-models.js';
import { readModel, readModelFaces, type Rotation } from './model.js';

const STRAIGHT: Rotation = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
];
/* the one texture of these models that has smaller copies */
const WITH_COPIES = 6;
const read = (bytes: Uint8Array, hiddenParts: readonly number[] = [], pose = STRAIGHT) =>
    readModelFaces(bytes, { pose, hiddenParts, hasSmallerCopies: id => id === WITH_COPIES });
const WHITE = [255, 255, 255, 255] as const;

/** One square under a root that sets matrix 0. */
const drawing = (solid: readonly Command[], more: Partial<SyntheticNode> = {}): SyntheticNode => ({
    kind: 'gun',
    vertices: square(),
    colours: [WHITE],
    solid: [setColours, matrix(0), load(0, 4), ...solid],
    ...more,
});
const under = (...children: SyntheticNode[]): SyntheticNode => ({
    kind: 'position',
    matrix: 0,
    children,
});
const withModes = (...commands: Command[]) =>
    read(syntheticModel(under(drawing([...commands, squareFaces]))))[0];

describe('readModelFaces', () => {
    it('reads the corners of each face, in texels and 0 to 1, from a gun and a prop alike', () => {
        for (const kind of ['gun', 'prop'] as const) {
            const node = drawing([squareFaces], { kind, colours: [[255, 51, 0, 102]] });
            const [first, second, ...rest] = read(syntheticModel(under(node)));
            expect(rest).toEqual([]);
            expect(first?.corners.map(c => [c.x, c.y, c.z])).toEqual([
                [0, 0, 0],
                [100, 0, 0],
                [100, 100, 0],
            ]);
            expect(second?.corners[2]).toEqual({
                x: 0,
                y: 100,
                z: 0,
                s: 0,
                t: 10,
                r: 1,
                g: 0.2,
                b: 0,
                a: 0.4,
            });
        }
    });

    it("places a node by its parents, and ignores the root's own place as the menu does", () => {
        const model = syntheticModel({
            kind: 'position',
            matrix: 0,
            at: [1000, 1000, 1000],
            children: [
                {
                    kind: 'position',
                    matrix: 1,
                    at: [10, 20, 30],
                    children: [
                        {
                            kind: 'position',
                            matrix: 2,
                            at: [1, 2, 3],
                            children: [drawing([squareFaces, matrix(2), load(0, 4), squareFaces])],
                        },
                    ],
                },
            ],
        });
        const corners = read(model).map(f => f.corners[0]);
        expect(corners.map(c => [c.x, c.y, c.z])).toEqual([
            [0, 0, 0],
            [0, 0, 0],
            [11, 22, 33],
            [11, 22, 33],
        ]);
    });

    it('CHARPICS-01: turns a joint with all beyond it, and stands a head on the neck', () => {
        const arm = {
            kind: 'position' as const,
            matrix: 3,
            at: [10, 0, 0] as const,
            children: [drawing([matrix(3), load(0, 4), squareFaces])],
        };
        const body = syntheticModel({
            kind: 'root',
            matrix: 1,
            children: [
                { ...arm, matrix: 0, at: [0, 50, 0], children: [{ kind: 'headspot' }, arm] },
            ],
        });
        const quarter: Rotation = [
            [0, -1, 0],
            [1, 0, 0],
            [0, 0, 1],
        ];
        /* every joint of the made-up body is joint 0: both turn, a half turn at the hand */
        const { faces: drawn, headspot } = readModel(body, {
            pose: STRAIGHT,
            hiddenParts: [],
            hasSmallerCopies: () => false,
            joints: new Map([[0, quarter]]),
        });
        expect(headspot).toEqual({ at: [0, 50, 0], turned: quarter });
        const [first, across] = drawn[0]?.corners ?? [];
        expect([first?.x, first?.y]).toEqual([0, 60]);
        expect([across?.x, across?.y]).toEqual([-100, 60]);

        /* skin blended over a turned joint isn't drawn, so it is refused; a held part has none */
        const turnedBy = (node: SyntheticNode) =>
            readModel(syntheticModel({ kind: 'root', matrix: 1, children: [node] }), {
                pose: STRAIGHT,
                hiddenParts: [],
                hasSmallerCopies: () => false,
                joints: new Map([[0, quarter]]),
            }).faces[0]?.corners[1].y;
        expect(() => turnedBy({ ...arm, moreMatrices: [2, -1] })).toThrow('blends its skin');
        expect(
            turnedBy({ ...arm, kind: 'held', matrix: 0, children: [drawing([squareFaces])] }),
        ).toBe(0);

        /* a head file sets no matrix of its own: it draws by its body's neck */
        const head = syntheticModel({ ...drawing([squareFaces]) });
        const onNeck = { at: [0, 50, 0] as const, turned: STRAIGHT };
        const [face] = readModel(head, {
            pose: STRAIGHT,
            hiddenParts: [],
            hasSmallerCopies: () => false,
            base: onNeck,
        }).faces;
        expect([face?.corners[0].x, face?.corners[0].y]).toEqual([0, 50]);
        expect(() => read(head)).toThrow('matrix 0, which no node sets');
    });

    it('sets every matrix a node lists, and the one of a held part', () => {
        const at = (index: number) =>
            read(
                syntheticModel({
                    kind: 'position',
                    matrix: 0,
                    children: [
                        {
                            kind: 'position',
                            matrix: 1,
                            moreMatrices: [2, 3],
                            at: [10, 0, 0],
                            children: [
                                {
                                    kind: 'held',
                                    matrix: 4,
                                    at: [5, 0, 0],
                                    children: [drawing([matrix(index), load(0, 4), squareFaces])],
                                },
                            ],
                        },
                    ],
                }),
            )[0]?.corners[0].x;
        expect([1, 2, 3, 4].map(at)).toEqual([10, 10, 10, 15]);
    });

    it("gives each corner its own colour, wherever it's loaded, after an odd count of them", () => {
        const colours = [
            [255, 0, 0, 255],
            [0, 255, 0, 255],
            [0, 0, 255, 255],
        ] as const;
        for (const kind of ['gun', 'prop'] as const) {
            const vertices = square()
                .slice(0, 3)
                .map(([x, y, z, s, t], i) => [x, y, z, s, t, i] as const);
            const solid = [setColours, matrix(0), load(4, 3), faces([4, 5, 6])];
            const [face] = read(syntheticModel(under({ kind, vertices, colours, solid })));
            expect(face?.corners.map(c => [c.r, c.g, c.b])).toEqual([
                [1, 0, 0],
                [0, 1, 0],
                [0, 0, 1],
            ]);
        }
    });

    it("takes a character's root too (the CamSpy's)", () => {
        const node = { ...under(drawing([squareFaces])), kind: 'root' as const };
        expect(read(syntheticModel(node))).toHaveLength(2);
    });

    it('leaves out a hidden part with all under it, and draws the near version of a pair', () => {
        const model = syntheticModel(
            under(
                { kind: 'toggle', part: 0x2a, children: [under(drawing([squareFaces]))] },
                { kind: 'toggle', part: 0x2b, children: [drawing([faces([0, 1, 2])])] },
                { kind: 'far', children: [drawing([squareFaces, squareFaces])] },
                { kind: 'near', children: [drawing([squareFaces, squareFaces, squareFaces])] },
            ),
        );
        expect(read(model)).toHaveLength(2 + 1 + 6);
        expect(read(model, [0x2a])).toHaveLength(1 + 6);
        expect(read(model, [0x2b, 0x99])).toHaveLength(2 + 6);
    });

    it('carries the loaded corners and texture into the next list, as the RC-P120 needs', () => {
        const texture: Command = [0xc0000002, 77];
        const model = syntheticModel(
            under(drawing([texture, squareFaces]), { kind: 'gun', solid: [squareFaces] }),
        );
        const all = read(model);
        expect(all).toHaveLength(4);
        expect(all[2]?.corners).toEqual(all[0]?.corners);
        expect(all[2]?.material.texture).toEqual({ from: 'bank', id: 77 });
    });

    it('draws a solid list solid and the list over it see-through, unless they say otherwise', () => {
        const node = drawing([squareFaces], { blended: [squareFaces] });
        const modes = (mode: number) =>
            read(syntheticModel(under({ ...node, mode }))).map(f => [
                f.material.blend,
                f.material.writesDepth,
            ]);
        const [solid, seeThrough] = [
            [false, true],
            [true, false],
        ];
        expect(modes(3)).toEqual([solid, solid, seeThrough, seeThrough]);
        expect(modes(0)).toEqual([solid, solid, solid, solid]);
    });

    it.each([
        ['see-through', 0x00504b50, { blend: true, decal: false, writesDepth: false }],
        ['a see-through decal', 0x0c184dd8, { blend: true, decal: true, writesDepth: false }],
        ['a solid decal', 0x0c192d58, { blend: false, decal: true, writesDepth: false }],
    ])('reads a render mode: %s', (_, word, expected) => {
        expect(withModes([0xb900031d, word])?.material).toMatchObject(expected);
        /* the alpha test's half of the same word is no render mode */
        expect(withModes([0xb9000002, word])?.material).toMatchObject({
            blend: false,
            decal: false,
            writesDepth: true,
        });
    });

    it('reads which faces show from behind', () => {
        expect(withModes()?.material.cullBack).toBe(true);
        expect(withModes([0xb6000000, 0x3000])?.material.cullBack).toBe(false);
        expect(withModes([0xb6000000, 0x3000], [0xb7000000, 0x2000])?.material.cullBack).toBe(true);
    });

    it("reads a bank texture's number, edges and half-texel start", () => {
        const plain = withModes([0xc0000002, 0xabc123]);
        expect(plain?.material).toMatchObject({
            texture: { from: 'bank', id: 0x123 },
            wrapS: 'repeat',
            wrapT: 'repeat',
        });
        expect(plain?.corners[2].s).toBe(10);
        const edged = withModes([0xc0000002 | (1 << 22) | (2 << 20) | (2 << 18), 5]);
        expect(edged?.material).toMatchObject({ wrapS: 'clamp', wrapT: 'mirror' });
        expect(edged?.corners[2].s).toBe(9.5);
        const copied = withModes([0xc0000002 | (2 << 18), WITH_COPIES]);
        expect(copied?.corners[2].s).toBe(10);
    });

    it("scales texture places by the list's own scale", () => {
        const model = syntheticModel(
            under(drawing([[0xbb002801, 0x80004000], load(0, 4), squareFaces])),
        );
        const corner = read(model)[0]?.corners[2];
        expect([corner?.s, corner?.t]).toEqual([5, 2.5]);
    });

    it("lights a face by the menu's light, and slides a shine over it by where it looks", () => {
        const lit = (normal: readonly [number, number, number, number], pose = STRAIGHT) => {
            const list: Command[] = [
                [0xb7000000, 0x60000],
                [0xbb002801, 0x08000400],
                load(0, 4),
                squareFaces,
            ];
            return read(syntheticModel(under(drawing(list, { colours: [normal] }))), [], pose)[0]
                ?.corners[0];
        };
        const [grey, cos] = [0x96 / 255, 0x2e / Math.hypot(0x4e, 0x4d, 0x2e)];
        expect(lit([0, 0, 127, 128])).toMatchObject({
            r: expect.closeTo(grey + cos, 5),
            a: 128 / 255,
            /* a quarter of the scale, in texels */
            s: 16,
            t: 8,
        });
        /* turned away from the light: the grey alone */
        expect(lit([0, 0, -127, 255])?.r).toBeCloseTo(grey, 5);
        /* the light stays put while the model turns */
        expect(lit([0, 0, 127, 255], poseOf({ file: '', tilt: 0, yaw: 180 }))?.r).toBeCloseTo(
            grey,
            5,
        );
        expect(lit([127, 0, 0, 255])).toMatchObject({ s: 32, t: 8 });
        expect(lit([0, 127, 0, 255])).toMatchObject({ s: 16, t: 16 });
        /* from up and left, not from below or the right */
        expect(lit([0, 127, 0, 255])?.r).toBeGreaterThan(grey + 0.2);
        expect(lit([-127, 0, 0, 255])?.r).toBeGreaterThan(grey + 0.2);
        expect(lit([0, -127, 0, 255])?.r).toBeCloseTo(grey, 5);
        expect(lit([127, 0, 0, 255])?.r).toBeCloseTo(grey, 5);
    });

    it("reads a texture the model carries, by its tile's word over its own entry", () => {
        const own = { width: 32, height: 16, format: 0, depth: 2, bytes: Array<number>(8).fill(7) };
        const node = drawing([]);
        /* the first take() after the header is the texture list, then the texture */
        const at = 0x05000030;
        const solid: Command[] = [
            ...(node.solid ?? []),
            [0xfd100000, at],
            [0xf3000000, 0],
            [0xf0300000, 0x06340000],
            /* 4-bit palette indices, mirrored across and clamped down */
            [0xf5000400, 0x00080100],
            [0xf5000400, 0x01000000],
            [0xf2002002, 0x0007e03e],
            squareFaces,
        ];
        const [face] = read(syntheticModel(under({ ...node, solid }), [own]));
        expect(face?.material).toMatchObject({
            texture: {
                from: 'model',
                config: { at: 0x30, width: 32, height: 16, format: 0, depth: 0, paletteAt: 0x1b0 },
            },
            wrapS: 'mirror',
            wrapT: 'clamp',
        });
        expect(face?.corners[2].s).toBe(9.5);
    });

    it('stops on what it does not know rather than draw it wrong', () => {
        const broken =
            (...solid: Command[]) =>
            () =>
                read(syntheticModel(under(drawing(solid))));
        expect(broken([0xaa000000, 0])).toThrow('command 0xaa');
        expect(broken(matrix(9))).toThrow('matrix 9');
        expect(broken(faces([7, 8, 9]))).toThrow('no corner');
        expect(broken([0xfd100000, 0x05000000])).toThrow('does not list');
        expect(broken([0x04000000 | 12, 0x03000000])).toThrow('segment 3');
    });

    it('tilts first, then turns about the upright', () => {
        const quarter = { file: '', tilt: Math.PI / 2, yaw: 90 };
        const [face] = read(plainModel(WHITE), [], poseOf(quarter));
        /* (100, 100, 0): tilted, up becomes towards the viewer; turned, that becomes right */
        const c = face?.corners[2];
        expect([c?.x, c?.y, c?.z].map(n => Math.round(n ?? NaN) + 0)).toEqual([30, 0, -100]);
    });
});
