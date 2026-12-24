import {
    decodeHeights,
    isValidAssetOutput,
    type FloorplanDrawingOutput,
    type HeightsData,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { Ground } from '../nav/ground.js';
import { extractBackground } from './background.js';
import { layerDrawings } from './drawing.js';
import { readTiles, readWalkTiles } from './level-files.js';
import {
    DEADLY,
    flagged,
    FLOOR,
    square,
    tilesFile,
    wall,
    type SyntheticTile,
} from './synthetic-level.js';

/* Joanna's eyes, where the game reads her height, over the ground she stands on */
const EYES = 159;
const UPPER = 600;
const floor = (x: number, z: number, y: number, flags = FLOOR) =>
    flagged(square(x, z, 200, y), flags);

/* Four rooms low, four high: the first high one right over the first low one, the rest beside. */
const PLACES = [
    ...[0, 400, 800, 1200].map(x => ({ x, z: 0, y: 0 })),
    { x: 0, z: 0, y: UPPER },
    ...[400, 800, 1200].map(x => ({ x, z: 600, y: UPPER })),
];
function level(extra: Readonly<Record<number, readonly SyntheticTile[]>> = {}) {
    const file = tilesFile(
        PLACES.map(({ x, z, y }, room) => [floor(x, z, y), ...(extra[room] ?? [])]),
    );
    const bgi = extractBackground('tst', readTiles(file));
    const drawings = layerDrawings(bgi, new Ground(readWalkTiles(file)));
    const drawingOf = (id: string): FloorplanDrawingOutput => {
        const found = drawings.find(d => d.id === id);
        if (!found) throw new Error(`no drawing ${id}`);
        return found.drawing;
    };
    const { scale, tx, ty } = bgi.transform;
    const toWorld = (u: number, v: number) => [
        Math.round((u - tx.value) / scale.value),
        Math.round((v - ty.value) / scale.value),
    ];
    const heightsOf = (id: string): HeightsData => {
        const heights = drawingOf(id).heights;
        if (!heights) throw new Error(`no heights for ${id}`);
        return decodeHeights(heights.data);
    };
    return {
        drawings,
        drawingOf,
        /** each triangle's corners, "x,z,height" in the level's own units */
        triangles: (id: string) =>
            rowsOf(heightsOf(id).triangles, 9).map(t =>
                rowsOf(t, 3).map(([u = NaN, v = NaN, y = NaN]) => [...toWorld(u, v), y].join()),
            ),
        walls: (id: string) =>
            rowsOf(heightsOf(id).walls, 6)
                .map(([u0 = NaN, v0 = NaN, u1 = NaN, v1 = NaN, low = NaN, high = NaN]) => ({
                    ends: [toWorld(u0, v0).join(), toWorld(u1, v1).join()].sort(),
                    low,
                    high,
                }))
                .sort((a, b) => a.ends.join().localeCompare(b.ends.join())),
        /** the ends of a layer's lines, "x,z x,z" in the level's own units, near enough */
        lines: (id: string, stroke: string) =>
            (drawingOf(id).layers.find(l => l.stroke === stroke)?.paths ?? []).flatMap(path =>
                [...path.matchAll(/M([-\d.]+),([-\d.]+)L([-\d.]+),([-\d.]+)/g)].map(m => {
                    const [u0 = NaN, v0 = NaN, u1 = NaN, v1 = NaN] = m.slice(1).map(Number);
                    return [toWorld(u0, v0).join(), toWorld(u1, v1).join()].sort().join(' ');
                }),
            ),
    };
}
const rowsOf = (all: ArrayLike<number>, size: number): number[][] =>
    Array.from({ length: all.length / size }, (_, i) =>
        Array.from({ length: size }, (_, k) => all[i * size + k] ?? NaN),
    );
const ABOVE_EDGE = '#3a4354';
/* the four sides of a floor() at a place */
const sides = (x: number, z: number): string[] =>
    [
        [`${x},${z}`, `${x + 200},${z}`],
        [`${x + 200},${z}`, `${x + 200},${z + 200}`],
        [`${x + 200},${z + 200}`, `${x},${z + 200}`],
        [`${x},${z + 200}`, `${x},${z}`],
    ].map(ends => ends.sort().join(' '));

describe('layerDrawings', () => {
    it("HEIGHTS-05: keeps the flat map for a device that can't shade: the floor's rooms bright over the others' ghosts and a grid", () => {
        const { drawings, drawingOf } = level();
        expect(drawings.map(d => d.id)).toEqual(['tst-l2', 'tst-l1']);
        for (const d of drawings)
            expect(isValidAssetOutput({ kind: 'floorplan', ...d })).toBe(true);
        const upper = drawingOf('tst-l2');
        const [ghostFill, ghostStroke, fill, stroke] = upper.layers.filter(l => l.ground);
        const [grid] = upper.layers;
        /* 13 columns and 12 rows, as the registry SVGs had */
        expect(grid?.paths).toHaveLength(25);
        expect(grid?.paths[0]).toBe('M50,0 L50,950');
        /* one closed loop per room */
        expect(fill?.paths).toHaveLength(4);
        expect(stroke).toMatchObject({ stroke: '#38bdf8', strokeWidth: 1.5, lineCap: 'round' });
        expect(stroke?.paths).toEqual(fill?.paths);
        expect(ghostFill?.paths).toHaveLength(4);
        expect(ghostStroke).toMatchObject({ strokeOpacity: 0.5, paths: ghostFill?.paths });
        expect(fill?.paths[0]).toMatch(/^M[\d.]+,[\d.]+( L[\d.]+,[\d.]+){3,} Z$/);
        expect(new Set(fill?.paths).size).toBe(4);
        /* but for the room right over another */
        expect(fill?.paths.filter(p => ghostFill?.paths.includes(p))).toHaveLength(1);
        /* the lines that go with the shading lie under all of it */
        expect(upper.layers.map(l => l.ground === true)).toEqual([
            ...[false, false, false],
            ...[true, true, true, true],
        ]);
    });

    it("HEIGHTS-01: gives a floor its ground and all that's lower, each at the height of someone standing there", () => {
        const { triangles, drawingOf } = level();
        /* each floor tile two triangles, its corners at its own place */
        expect(triangles('tst-l1')).toHaveLength(8);
        expect(triangles('tst-l1').slice(0, 2)).toEqual([
            [`0,0,${EYES}`, `200,0,${EYES}`, `200,200,${EYES}`],
            [`0,0,${EYES}`, `200,200,${EYES}`, `0,200,${EYES}`],
        ]);
        expect(triangles('tst-l1').flat()).not.toContain(`0,0,${UPPER + EYES}`);
        expect(triangles('tst-l2')).toHaveLength(16);
        expect(triangles('tst-l2').flat()).toContain(`0,0,${UPPER + EYES}`);
        expect(triangles('tst-l2').flat()).toContain(`0,0,${EYES}`);
        /* a flight of stairs, 3 m, is told apart, and so is a storey further */
        const reach = drawingOf('tst-l1').heights?.reach ?? 0;
        expect(reach).toBeGreaterThan(1000);
        expect(reach).toBeLessThan(4000);
    });

    it('HEIGHTS-01: shows a stair of the next floor up from below, but not what is wholly up there', () => {
        const stair = flagged(
            [
                [600, UPPER, 600],
                [700, UPPER, 600],
                [700, 0, 200],
                [600, 0, 200],
            ],
            FLOOR,
        );
        const { triangles } = level({ 5: [stair] });
        expect(triangles('tst-l1')).toHaveLength(10);
        expect(triangles('tst-l1').flat()).toContain(`600,600,${UPPER + EYES}`);
    });

    it('HEIGHTS-02: outlines a floor above where nothing lies under it, its inside left empty', () => {
        /* a second tile makes the last high room one floor of two, half as deep where they meet */
        const beside = flagged(
            [
                [1400, UPPER, 650],
                [1500, UPPER, 650],
                [1500, UPPER, 750],
                [1400, UPPER, 750],
            ],
            FLOOR,
        );
        const { lines } = level({ 7: [beside] });
        const above = lines('tst-l1', ABOVE_EDGE);
        for (const side of [...sides(400, 600), ...sides(800, 600)]) expect(above).toContain(side);
        /* where the two tiles meet there is no line of the smaller one's */
        expect(above).not.toContain('1400,650 1400,750');
        expect(above).toContain('1500,650 1500,750');
        /* the shaded ground is drawn over the lines of what lies above it */
        const [, first, second] = level().drawingOf('tst-l1').layers;
        expect([first?.stroke, first?.ground, second?.ground]).toEqual([
            ABOVE_EDGE,
            undefined,
            undefined,
        ]);
        expect(lines('tst-l2', ABOVE_EDGE)).toEqual([]);
    });

    it('HEIGHTS-02: outlines two storeys above that share a side', () => {
        const { lines } = level({ 6: [floor(800, 600, UPPER + 300)] });
        for (const side of sides(800, 600)) expect(lines('tst-l1', ABOVE_EDGE)).toContain(side);
    });

    it('HEIGHTS-03: leaves out ceilings and ground that kills', () => {
        const { triangles } = level({
            1: [floor(400, 0, 250, 0)],
            2: [floor(800, 300, 0, FLOOR | DEADLY)],
        });
        expect(triangles('tst-l1')).toEqual(level().triangles('tst-l1'));
    });

    it('HEIGHTS-04: draws the walls that stand on the ground, not kerbs, lintels or a floor above', () => {
        const { walls } = level({
            0: [
                wall([0, 0], [200, 0], [0, 300]),
                /* a kerb, and a lintel over a door */
                wall([0, 0], [0, 200], [0, 40]),
                wall([200, 0], [200, 200], [200, 300]),
            ],
            /* twice as long as its room */
            1: [wall([400, 200], [800, 200], [0, 300])],
            /* over no ground */
            2: [wall([700, 400], [700, 500], [0, 300])],
            5: [wall([400, 600], [600, 600], [UPPER, UPPER + 300])],
        });
        const low = { low: EYES, high: 300 + EYES };
        const below = [
            { ends: ['0,0', '200,0'], ...low },
            { ends: ['400,200', '600,200'], ...low },
        ];
        expect(walls('tst-l1')).toEqual(below);
        expect(walls('tst-l2')).toEqual([
            ...below,
            { ends: ['400,600', '600,600'], low: UPPER + EYES, high: UPPER + 300 + EYES },
        ]);
    });

    it('HEIGHTS-04: draws a wall two storeys high on both floors', () => {
        const { walls } = level({ 0: [wall([0, 0], [200, 0], [0, 900])] });
        const tall = [{ ends: ['0,0', '200,0'], low: EYES, high: 900 + EYES }];
        expect(walls('tst-l1')).toEqual(tall);
        expect(walls('tst-l2')).toEqual(tall);
    });
});
