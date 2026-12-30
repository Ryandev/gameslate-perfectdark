import { selectMapLayer, type MapLayer } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { STAGES } from '../data/stages.js';
import { stageNavs } from '../nav/graph.js';
import { Ground } from '../nav/ground.js';
import { extractBackground, type Background } from './background.js';
import { readTiles, readWalkTiles } from './level-files.js';
import { stageMap } from './location.js';
import type { Pin } from './pins.js';
import { floorsByStorey, pileOf, worthOf } from './storeys.js';
import { surfaceOf } from './surface.js';
import { flagged, FLOOR, square, tilesFile, type SyntheticTile } from './synthetic-level.js';

const EYES = 159;
const HIGH = 300;
const STOREYS = [0, 1, 2, 3, 4].map(n => n * HIGH);
const floor = (x: number, z: number, y: number) => flagged(square(x, z, 400, y), FLOOR);
/* four rooms a storey, each storey right over the last */
const tower = STOREYS.flatMap(y =>
    [0, 400, 800, 1200].map((x): SyntheticTile[] => [floor(x, 0, y)]),
);
/* a stair from the lowest storey to the one over it, in a room of its own: its number is 20 */
const stair = [0, 100, 200, 300].map((y, i): SyntheticTile =>
    flagged(square(1600 + i * 100, 0, 100, y), FLOOR),
);

function cut(rooms: SyntheticTile[][]): { bgi: Background; ground: Ground; today: Background } {
    const file = tilesFile(rooms);
    const today = extractBackground('tst', readTiles(file));
    const ground = new Ground(readWalkTiles(file));
    return { today, ground, bgi: { ...today, clusters: floorsByStorey('tst', today, ground) } };
}

const [stage] = STAGES;
const mapOf = ({ bgi, ground }: ReturnType<typeof cut>, pins: Pin[] = []) => {
    if (!stage) throw new Error('no stage to stand in for');
    return stageMap(stage, {
        bgi,
        pins,
        spawn: undefined,
        pickups: [],
        placed: new Map(),
        groundAt: ([x, y, z]) => ground.standsOnStorey([Number(x), Number(y), Number(z)]),
    });
};

/** The floor the app shows Joanna on, standing on a room's ground. */
function floorShown(map: ReturnType<typeof mapOf>, x: number, y: number, roomId: number): string {
    const at = { x, y: y + EYES, z: 50, headingDeg: 0, roomId };
    const { layerId } = selectMapLayer(map, at, null, 0);
    return map.layers.find(l => l.id === layerId)?.name ?? '';
}

describe('floorsByStorey', () => {
    it('HEIGHTS-06: gives each storey of a tower a floor of its own, lowest "Level 1"', () => {
        const { bgi, today } = cut(tower);
        expect(today.clusters.length).toBeLessThan(STOREYS.length);
        expect(bgi.clusters.map(c => [c.name, c.rooms])).toEqual(
            [4, 3, 2, 1, 0].map(n => [`Level ${n + 1}`, [0, 1, 2, 3].map(r => n * 4 + r)]),
        );
        /* a floor shows its own ground and the lower ones', never what lies over it */
        const { tiles } = surfaceOf(bgi.clusters, bgi.outlines, cut(tower).ground);
        for (const { tile, floor } of tiles) expect(floor).toBe(4 - tile.middle[1] / HIGH);
    });

    it('HEIGHTS-06: weighs every cut at once as the piles over and under each say', () => {
        /* up to six heights a spot, some a storey apart and some a step, and some right on a cut */
        const columns = Array.from({ length: 200 }, (_, i) =>
            Array.from({ length: i % 7 }, (_, k) => ((i * 37 + k * k * 53) % 48) * 25 - 20).sort(
                (a, b) => a - b,
            ),
        );
        const range = [55, 1105] as const;
        const cuts = Array.from({ length: 40 }, (_, i) => 80 + i * 25);
        const { gain, stairs } = worthOf(range, columns, cuts);
        const over = (from: number, below: number) => pileOf(columns, [from, below]).over;
        expect(gain).toEqual(
            cuts.map(cut => over(...range) - over(cut, range[1]) - over(range[0], cut)),
        );
        expect(new Set(gain).size).toBeGreaterThan(10);
        expect(stairs).toEqual(
            cuts.map(cut => pileOf(columns, [Math.max(range[0], cut - EYES), cut]).spots),
        );
    });

    it('HEIGHTS-06: leaves a level whose floors hide little of their own ground as it was', () => {
        const apart = [0, 1, 2, 3, 4, 5, 6, 7].map((i): SyntheticTile[] => [
            floor(i * 400, 0, i < 4 ? 0 : 600),
        ]);
        const { bgi, today } = cut(apart);
        expect(today.clusters).toHaveLength(2);
        expect(bgi.clusters).toBe(today.clusters);
    });

    it('HEIGHTS-06: keeps the id of a floor only on the storey with nearly all of it, for the notes put there', () => {
        /* the lowest storey far under the rest: today's floors are it, the topmost and the three between */
        const deep = tower.map((tiles, room) => (room < 4 ? [floor(room * 400, 0, -1000)] : tiles));
        const { bgi, today } = cut(deep);
        const [top, between, lowest] = today.clusters;
        expect(today.clusters.map(c => c.rooms.length)).toEqual([4, 12, 4]);
        const slugs = bgi.clusters.map(c => c.slug);
        expect(slugs).toHaveLength(STOREYS.length);
        expect([slugs[0], slugs.at(-1)]).toEqual([top?.slug, lowest?.slug]);
        expect(slugs).not.toContain(between?.slug);
        expect(new Set(slugs).size).toBe(slugs.length);
    });

    it('HEIGHTS-06: gives no storey the id of a floor it has only four fifths of', () => {
        /* four rooms at each height, and as today's floors one of eight and one of twelve */
        const { bgi, ground, today } = cut(tower);
        const rooms = (from: number, below: number) =>
            tower.map((_, room) => room).slice(from, below);
        const [first, second] = today.clusters;
        if (!first || !second) throw new Error('the tower has two floors today');
        const parted = {
            ...today,
            clusters: [
                { ...first, slug: 'upper', rooms: rooms(15, 20) },
                { ...second, slug: 'lower', rooms: rooms(0, 15) },
            ],
        };
        const slugs = floorsByStorey('tst', parted, ground).map(c => c.slug);
        expect(bgi.clusters).toHaveLength(STOREYS.length);
        expect(slugs).toHaveLength(STOREYS.length);
        /* the top storey has four of upper's five rooms: most of it, and not nearly all */
        expect(slugs).not.toContain('upper');
        expect(slugs).not.toContain('lower');
    });

    it('HEIGHTS-06: shows Joanna on the storey she stands on, and on a stair the one it leads to at its top', () => {
        const map = mapOf(cut([...tower, stair]));
        STOREYS.forEach((y, n) =>
            expect(floorShown(map, 50, y, n * 4), `storey ${n}`).toBe(`Level ${n + 1}`),
        );
        expect(floorShown(map, 1650, 0, 20)).toBe('Level 1');
        expect(floorShown(map, 1950, 300, 20)).toBe('Level 2');
        /* listed on both, as it has ground on both */
        const listing = map.layers.filter(l => l.rooms.includes(20)).map(l => l.name);
        expect(listing).toEqual(['Level 2', 'Level 1']);
    });

    it('HEIGHTS-06, ROUTES-01: puts a pin on the storey of the ground under it, and on no other', () => {
        const pin = (id: string, y: number, room: number | null, x = 50): Pin => ({
            id,
            label: id,
            world: [x, y, 50],
            room,
            kind: 'objective',
            spoilerFree: false,
        });
        /* one on the ground, one on a shelf nearer the storey over it, one its room says nothing of */
        const pins = [pin('ground', 600, 8), pin('shelf', 780, 8), pin('loose', 900, null)];
        /* and one a step off the ledge of the storey it is on, over the one below */
        pins.push(pin('off_ledge', 340, null, 1640));
        const map = mapOf(cut([...tower, [floor(1600, 0, 0)]]), pins);
        const named = ({ landmarks }: MapLayer) =>
            landmarks.filter(l => l.kind === 'objective').map(l => l.id);
        expect(map.layers.map(l => [l.name, named(l)])).toEqual([
            ['Level 5', []],
            ['Level 4', ['loose']],
            ['Level 3', ['ground', 'shelf']],
            ['Level 2', ['off_ledge']],
            ['Level 1', []],
        ]);
    });

    it('HEIGHTS-06, ROUTES-01: has walkable ground on whichever floor she is shown on', () => {
        const level = cut([...tower, stair]);
        const map = mapOf(level);
        const navs = stageNavs(
            map.layers.map((l, i) => ({ ...l, storey: level.bgi.clusters[i]?.storey })),
            level.ground,
            [{ at: [50, 0, 50], room: 0, lift: false, ways: [] }],
            [],
        );
        const under = (name: string, x: number) => {
            const id = map.layers.find(l => l.name === name)?.id ?? '';
            return (navs.get(id)?.areas ?? []).some(({ loops }) =>
                loops.some(
                    loop =>
                        Math.min(...loop.filter((_, i) => i % 2 === 0)) <= x &&
                        Math.max(...loop.filter((_, i) => i % 2 === 0)) >= x,
                ),
            );
        };
        for (const [i, y] of [0, 100, 200, 300].entries()) {
            const x = 1650 + i * 100;
            expect(under(floorShown(map, x, y, 20), x), `step ${i}`).toBe(true);
        }
        /* the lowest step is the lowest storey's alone */
        expect(under('Level 2', 1650)).toBe(false);
    });
});
