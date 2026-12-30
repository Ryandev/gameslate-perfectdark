import { navGraphProblems } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { readWalkTiles, type Vec3, type Waypoint } from '../map/level-files.js';
import {
    flagged,
    FLOOR,
    square,
    tilesFile,
    wall,
    type SyntheticTile,
} from '../map/synthetic-level.js';
import { stageNavs, type NavLayer } from './graph.js';
import { areasAt, way } from './find-way.js';
import { Ground } from './ground.js';

const floor = (x: number, z: number, size = 200, y = 0) => flagged(square(x, z, size, y), FLOOR);
const waypoint = (at: Vec3, ways: number[], rest: Partial<Waypoint> = {}): Waypoint => ({
    at,
    room: 0,
    lift: false,
    ways: ways.map(to => ({ to, drop: false })),
    ...rest,
});
const ONE: NavLayer[] = [{ id: 'one', rooms: [0, 1, 2] }];

function navs(
    rooms: SyntheticTile[][],
    waypoints: Waypoint[],
    { layers = ONE, pins = [] }: { layers?: NavLayer[]; pins?: Vec3[] } = {},
) {
    const ground = new Ground(readWalkTiles(tilesFile(rooms)));
    const graphs = Object.fromEntries(
        stageNavs(
            layers,
            ground,
            waypoints,
            pins.map(at => ({ layer: 'one', at })),
        ),
    );
    expect(navGraphProblems(graphs)).toEqual([]);
    return graphs;
}

/* an L: along x, then along z, with a wall across the inside of the corner */
const CORNER = [
    [
        floor(0, 0),
        floor(200, 0),
        floor(400, 0),
        floor(400, 200),
        floor(400, 400),
        wall([390, 0], [390, 20]),
    ],
];

describe('stageNavs', () => {
    it('ROUTES-01: leads round a corner by the waypoints, from the ground to the ground', () => {
        const graphs = navs(CORNER, [
            waypoint([100, 0, 100], [1]),
            waypoint([500, 0, 100], [0, 2]),
            waypoint([500, 0, 500], [1]),
        ]);
        expect(way(graphs, ['one', [20, 0, 20]], ['one', [580, 0, 580]])).toEqual([
            'walk 500,100',
            'walk 500,100',
        ]);
        /* the straight line between the ends is never a link: no area joins the two */
        const ends = [
            areasAt(graphs, 'one', [20, 0, 20])[0],
            areasAt(graphs, 'one', [580, 0, 580])[0],
        ];
        expect(ends[0]).not.toBe(ends[1]);
    });

    it('ROUTES-01: joins ground only to waypoints that see each other, so no route cuts through a wall', () => {
        /* a wide hall with a wall across half of it: the middle tile sees both, they don't */
        const hall = [
            [
                floor(0, 0, 200),
                floor(200, 0, 200),
                floor(400, 0, 200),
                floor(200, 200, 200),
                wall([300, -10], [300, 90]),
            ],
        ];
        const graphs = navs(hall, [waypoint([100, 0, 50], []), waypoint([500, 0, 50], [])]);
        expect(way(graphs, ['one', [20, 0, 20]], ['one', [580, 0, 20]])).toBeNull();
    });

    it('ROUTES-01: goes by the waypoint between two arms that both see only it', () => {
        const graphs = navs(CORNER, [waypoint([500, 0, 100], [])]);
        expect(way(graphs, ['one', [20, 0, 100]], ['one', [500, 0, 580]])).toEqual([
            'walk 500,100',
            'walk 500,100',
        ]);
    });

    it('ROUTES-01: leads nowhere, not to the floor below, from ground no way comes to', () => {
        const graphs = navs([[floor(0, 0), floor(0, 0, 200, 300)]], [waypoint([100, 0, 100], [])]);
        expect(way(graphs, ['one', [20, 0, 20]], ['one', [150, 0, 150]])).not.toBeNull();
        expect(way(graphs, ['one', [20, 0, 20]], ['one', [150, 300, 150]])).toBeNull();
    });

    it("ROUTES-01: starts from the ground Joanna's on, not a ledge nearer her eyes", () => {
        const graphs = navs(
            [[floor(0, 0, 400), floor(0, 0, 200, 200)]],
            [waypoint([300, 0, 300], [])],
        );
        const eyes = 159;
        expect(way(graphs, ['one', [50, eyes, 50]], ['one', [390, 0, 390]])).not.toBeNull();
        expect(way(graphs, ['one', [50, 200 + eyes, 50]], ['one', [390, 0, 390]])).toBeNull();
    });

    it('ROUTES-01: leads to a pin on a shelf from the ground beside it', () => {
        const pins: Vec3[] = [[290, 90, 50]];
        const shelf = floor(270, 30, 40, 90);
        const graphs = navs([[floor(0, 0, 400), shelf]], [waypoint([100, 0, 100], [])], { pins });
        const to = ['one', [290, 90, 50]] as const;
        expect(way(graphs, ['one', [20, 0, 20]], to)).not.toBeNull();
        expect(way(graphs, to, ['one', [20, 0, 20]])).not.toBeNull();
    });

    it('ROUTES-01: goes one way down a ledge, and rides a lift', () => {
        const graphs = navs(
            [[floor(0, 0, 200, 400), floor(400, 0), floor(800, 0, 200, 900)]],
            [
                { ...waypoint([100, 400, 100], []), ways: [{ to: 1, drop: true }] },
                waypoint([500, 0, 100], [2], { lift: true }),
                waypoint([900, 900, 100], [1], { lift: true }),
            ],
        );
        const [top, foot, up]: Vec3[] = [
            [50, 400, 50],
            [450, 0, 50],
            [850, 900, 50],
        ];
        if (!top || !foot || !up) throw new Error('three places');
        expect(way(graphs, ['one', top], ['one', foot])).toEqual([
            'walk 100,100',
            'drop 500,100',
            'walk 500,100',
        ]);
        expect(way(graphs, ['one', foot], ['one', top])).toBeNull();
        expect(way(graphs, ['one', foot], ['one', up])).toContain('lift 900,100');
    });

    it('ROUTES-01: changes map layer where the way does, and keeps a way through a room no layer draws', () => {
        const layers = [
            { id: 'low', rooms: [0] },
            { id: 'high', rooms: [2] },
        ];
        const graphs = navs(
            [[floor(0, 0)], [floor(400, 0, 200, 260)], [floor(800, 0, 200, 300)]],
            [
                waypoint([100, 0, 100], [1]),
                waypoint([500, 260, 100], [0, 2], { room: 1 }),
                waypoint([900, 300, 100], [1], { room: 2 }),
            ],
            { layers },
        );
        expect(way(graphs, ['low', [50, 0, 50]], ['high', [850, 300, 50]])).toHaveLength(5);
        expect(areasAt(graphs, 'high', [500, 260, 100])).toEqual([]);
    });

    it('reaches ground round a corner from every waypoint by the edge it shares', () => {
        const graphs = navs(CORNER, [waypoint([100, 0, 100], [])]);
        const through = way(graphs, ['one', [20, 0, 20]], ['one', [500, 0, 550]]);
        expect(through?.at(-1)).toBe('walk 500,200');
        const back = way(graphs, ['one', [500, 0, 550]], ['one', [20, 0, 20]]);
        expect(back?.at(0)).toBe('walk 500,200');
        /* not across an edge with a wall along it */
        const shut = navs(
            [[...(CORNER[0] ?? []), wall([400, 400], [600, 400])]],
            [waypoint([100, 0, 100], [])],
        );
        expect(way(shut, ['one', [20, 0, 20]], ['one', [500, 0, 550]])).toBeNull();
    });

    it('gives tiles over each other areas of their own', () => {
        const graphs = navs(
            [[floor(0, 0), flagged(square(0, 0, 200), FLOOR)]],
            [waypoint([100, 0, 100], [])],
        );
        expect(areasAt(graphs, 'one', [50, 0, 50])).toHaveLength(2);
    });

    it('says how high each area is, and parts two at different heights', () => {
        /* two storeys, a waypoint on each; then a stair whose steps one waypoint sees */
        const storeys = navs(
            [[floor(0, 0), floor(0, 0, 200, 300)]],
            [waypoint([100, 0, 100], []), waypoint([100, 300, 100], [])],
        );
        const heights = (graphs: typeof storeys, at: Vec3) =>
            areasAt(graphs, 'one', at).map(i => graphs.one?.areas[i]?.floor);
        expect(heights(storeys, [50, 0, 50])).toEqual([80, 380]);
        const steps = [0, 40, 80, 120].map((y, i) => floor(i * 200, 0, 200, y));
        const stair = navs([steps], [waypoint([300, 40, 100], [])]);
        expect([100, 300, 500, 700].map(x => heights(stair, [x, 0, 50]))).toEqual([
            [80],
            [120],
            [120],
            [200],
        ]);
    });

    it('puts ground two layers show on both', () => {
        const layers = [...ONE, { id: 'two', rooms: [0] }];
        const graphs = navs([[floor(0, 0)]], [waypoint([100, 0, 100], [])], { layers });
        expect(areasAt(graphs, 'two', [50, 0, 50])).toHaveLength(1);
    });

    it('ROUTES-01: leads to a pin with no ground under it from the ground beside it', () => {
        const pins: Vec3[] = [
            [250, 60, 100],
            [900, 0, 900],
            [100, 0, 100],
        ];
        const graphs = navs([[floor(0, 0)]], [waypoint([100, 0, 100], [])], { pins });
        expect(way(graphs, ['one', [20, 0, 20]], ['one', [250, 60, 100]])).toEqual([
            'walk 195,123',
        ]);
        expect(way(graphs, ['one', [250, 60, 100]], ['one', [20, 0, 20]])).not.toBeNull();
        /* too far from any ground, an area joined to nothing; and one on it, reached there */
        expect(areasAt(graphs, 'one', [900, 0, 900])).toHaveLength(1);
        expect(way(graphs, ['one', [20, 0, 20]], ['one', [900, 0, 900]])).toBeNull();
        expect(way(graphs, ['one', [20, 0, 20]], ['one', [100, 0, 100]])).toEqual(['walk 100,100']);
    });

    it("ROUTES-01: leads to a pin on the pin's own layer, from ground another one draws", () => {
        const layers = [
            { id: 'one', rooms: [0] },
            { id: 'two', rooms: [1] },
        ];
        const pins: Vec3[] = [[250, 60, 100]];
        const graphs = navs([[], [floor(0, 0)]], [waypoint([100, 0, 100], [], { room: 1 })], {
            layers,
            pins,
        });
        expect(way(graphs, ['two', [20, 0, 20]], ['one', [250, 60, 100]])).toEqual([
            'walk 195,123',
        ]);
        /* floor one has no ground here to mark a way off it on (ROUTES-03) */
        expect(way(graphs, ['one', [250, 60, 100]], ['two', [20, 0, 20]])).toBeNull();
    });

    describe('ROUTES-03: a way to another floor is marked where it leaves the ground of its own', () => {
        const LOW_HIGH = [
            { id: 'low', rooms: [0] },
            { id: 'high', rooms: [1] },
        ];
        const marks = (graphs: ReturnType<typeof navs>, layer: string) => [
            ...new Set(
                (graphs[layer]?.links ?? [])
                    .filter(l => l.toLayer !== undefined)
                    .map(({ a, b, toLayer, kind }) => {
                        const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
                        return `${kind} to ${toLayer ?? ''} at ${x},${z}`;
                    }),
            ),
        ];

        it('at the edge both share, not at the waypoint far over the other', () => {
            const rooms = [
                [floor(0, 0, 200), floor(200, 0, 200)],
                [floor(400, 0), floor(600, 0)],
            ];
            const waypoints = [
                waypoint([50, 0, 100], [1]),
                waypoint([750, 0, 100], [0], { room: 1 }),
            ];
            const graphs = navs(rooms, waypoints, { layers: LOW_HIGH });
            const xs = (layer: string) =>
                marks(graphs, layer).map(m => Number(/at (\d+)/.exec(m)?.[1]));
            expect(xs('low').length).toBeGreaterThan(0);
            expect(xs('high').length).toBeGreaterThan(0);
            for (const x of xs('low')) expect(x).toBeLessThanOrEqual(400);
            for (const x of xs('high')) expect(x).toBeGreaterThanOrEqual(400);
            /* and each comes out on the other's ground */
            for (const { dest, toLayer } of graphs.low?.links ?? [])
                if (toLayer) expect(dest?.[0]).toBeGreaterThanOrEqual(400);
            expect(way(graphs, ['low', [20, 0, 20]], ['high', [780, 0, 20]])).not.toBeNull();
            expect(way(graphs, ['high', [780, 0, 20]], ['low', [20, 0, 20]])).not.toBeNull();
        });

        it('where someone gets on a lift, with no mark on a floor the lift only passes', () => {
            const layers = [...LOW_HIGH, { id: 'passed', rooms: [2] }];
            const lift = { lift: true, room: 9 };
            const graphs = navs(
                [[floor(0, 0)], [floor(0, 0, 200, 900)], [floor(1000, 0, 200, 450)]],
                [
                    waypoint([100, 0, 100], [1]),
                    waypoint([400, 0, 100], [0, 2], lift),
                    waypoint([400, 450, 100], [1, 3], lift),
                    waypoint([400, 900, 100], [2, 4], lift),
                    waypoint([100, 900, 100], [3], { room: 1 }),
                    waypoint([1100, 450, 100], [], { room: 2 }),
                ],
                { layers },
            );
            expect(marks(graphs, 'passed')).toEqual([]);
            const [up, ...more] = marks(graphs, 'low');
            expect(more).toEqual([]);
            expect(up).toMatch(/^lift to high at (1\d\d|200),100$/);
            expect(marks(graphs, 'high').join()).toMatch(/^lift to low at (1\d\d|200),100$/);
            expect(way(graphs, ['low', [20, 0, 20]], ['high', [20, 900, 20]])).not.toBeNull();
        });
    });

    it('ROUTES-01: leads to a pin on a wall from its own side, not from the room behind', () => {
        /* two rooms with a wall between them, the pin in the wall's foot, nearer the far room */
        const rooms = [[floor(0, 0), floor(240, 0), wall([225, -50], [225, 250])]];
        const graphs = navs(rooms, [waypoint([100, 0, 100], []), waypoint([340, 0, 100], [])], {
            pins: [[222, 100, 100]],
        });
        expect(way(graphs, ['one', [20, 0, 20]], ['one', [222, 100, 100]])).not.toBeNull();
        expect(way(graphs, ['one', [420, 0, 20]], ['one', [222, 100, 100]])).toBeNull();
    });

    it('has a graph for every layer, and stops when no waypoint is on any', () => {
        expect(
            Object.keys(navs([[floor(0, 0)]], [], { layers: [...ONE, { id: 'two', rooms: [] }] })),
        ).toEqual(['one', 'two']);
        expect(() =>
            navs([[floor(0, 0)]], [waypoint([1, 0, 1], [])], { layers: [{ id: 'x', rooms: [7] }] }),
        ).toThrow('no waypoint stands on a map layer');
    });
});
