import { navGraphProblems } from '@gameslate/sdk';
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
    const graphs = Object.fromEntries(stageNavs(layers, ground, waypoints, pins));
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

    it('joins ground only to waypoints that see each other, so no route cuts through a wall', () => {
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

    it('goes one way down a ledge, and rides a lift', () => {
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

    it('changes map layer where the way does, and keeps a way through a room no layer draws', () => {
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
        expect(graphs.low?.links).toContainEqual({
            from: 0,
            to: 0,
            toLayer: 'high',
            a: [500, 100],
            b: [500, 100],
            dest: [500, 100],
            kind: 'walk',
        });
        expect(way(graphs, ['low', [50, 0, 50]], ['high', [850, 300, 50]])).toHaveLength(4);
        expect(areasAt(graphs, 'high', [500, 260, 100])).toEqual([]);
    });

    it('reaches ground round a corner from every waypoint by the edge it shares', () => {
        const graphs = navs(CORNER, [waypoint([100, 0, 100], [])]);
        const through = way(graphs, ['one', [20, 0, 20]], ['one', [500, 0, 550]]);
        expect(through?.at(-1)).toBe('walk 500,400');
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

    it('leads to a pin with no ground under it from the ground beside it', () => {
        const pins: Vec3[] = [
            [250, 60, 100],
            [900, 0, 900],
            [100, 0, 100],
        ];
        const graphs = navs([[floor(0, 0)]], [waypoint([100, 0, 100], [])], { pins });
        expect(way(graphs, ['one', [20, 0, 20]], ['one', [250, 60, 100]])).toEqual([
            'walk 195,123',
        ]);
        /* too far from any ground, and one that stands on it: no area made */
        expect(areasAt(graphs, 'one', [900, 0, 900])).toEqual([]);
        expect(areasAt(graphs, 'one', [100, 0, 100])).toHaveLength(1);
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
