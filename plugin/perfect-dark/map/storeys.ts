/*
 * A background's floors cut by storey. The rooms' own heights (clusters.ts) make two or three floors
 * of any level, and dataDyne's tower then has six storeys in one, each hiding the one under it. Where
 * a floor lies over itself like that, the whole background is cut again at the heights that part the
 * most of its ground from ground under it, until no floor hides much of its own (HEIGHTS-06).
 */
import { extent } from '@gameslate/sdk';
import { isOver, type FloorTile, type Ground } from '../nav/ground.js';
import type { Background } from './background.js';
import { heightsOverGaps, isInStorey, type Cluster, type Storey } from './clusters.js';
import { at } from './geometry.js';

/* ground this much over other ground is another storey; world units, a hundred to a metre */
const STOREY = 200;
/* a floor of today's this much of which lies over itself has the background cut again */
const HIDES_ITSELF = 0.25;
/* and then every floor is, down to this */
const HIDES_LITTLE = 0.15;
/* a cut that parts less than this share of a floor from what is under it isn't worth a button */
const LEAST_GAIN = 0.1;
/* a lift's shaft is no pile of floors: a floor has this many rooms at least */
const LEAST_ROOMS = 3;
/* the ground is looked at in this many spots along the background's longer side */
const SPOTS_ALONG = 160;
/* where a cut may go: under each of these steps of height, so that storey's ground is over it */
const STEP = 25;
const UNDER_GROUND = 20;
/* a cut has a stair of no more than this right under it: Joanna's eyes would be over it there */
const EYES = 159;
/* The app tells a floor by the height of Joanna's eyes or a character's middle, not of the ground:
 * this far over a cut is lower than either is for anyone who stands above it. */
const TOLD_BY = 60;
const OUTER_PAD = 150;

/** The heights of the ground at each spot of a grid that has any. */
function columnsOf(tiles: readonly FloorTile[]): number[][] {
    const across = extent(
        tiles.flatMap(({ reach: { x } }) => [x.min, x.max]),
        'the ground',
    );
    const along = extent(
        tiles.flatMap(({ reach: { z } }) => [z.min, z.max]),
        'the ground',
    );
    const size = Math.max(across.max - across.min, along.max - along.min) / SPOTS_ALONG;
    const columns = new Map<number, number[]>();
    for (const { reach, vertices, plane } of tiles)
        for (let i = Math.floor((reach.x.min - across.min) / size); i <= SPOTS_ALONG; i++) {
            const x = across.min + (i + 0.5) * size;
            if (x > reach.x.max) break;
            for (let k = Math.floor((reach.z.min - along.min) / size); k <= SPOTS_ALONG; k++) {
                const z = along.min + (k + 0.5) * size;
                if (z > reach.z.max) break;
                if (!isOver(vertices, x, z)) continue;
                const key = i * (SPOTS_ALONG + 1) + k;
                const column = columns.get(key) ?? [];
                columns.set(key, column);
                column.push(plane[0] * x + plane[1] * z + plane[2]);
            }
        }
    return [...columns.values()].map(heights => heights.sort((a, b) => a - b));
}

interface Pile {
    /** spots with ground */
    spots: number;
    /** of those, spots with a storey over another */
    stacked: number;
    /** storeys over the lowest, over all the spots */
    over: number;
}

/** How the ground within a range of heights lies over itself. */
function pileOf(columns: readonly (readonly number[])[], range: Storey): Pile {
    const pile = { spots: 0, stacked: 0, over: 0 };
    for (const column of columns) {
        let storey: number | null = null;
        let over = 0;
        for (const y of column) {
            if (!isInStorey(range, y)) continue;
            if (storey === null) storey = y;
            else if (y - storey > STOREY) {
                over++;
                storey = y;
            }
        }
        if (storey === null) continue;
        pile.spots++;
        pile.over += over;
        if (over > 0) pile.stacked++;
    }
    return pile;
}

/** The heights to cut a range at, so that no part hides much of itself. `rooms`: each room's height. */
function cutsWithin(
    range: Storey,
    columns: readonly (readonly number[])[],
    rooms: readonly number[],
): number[] {
    const whole = pileOf(columns, range);
    if (whole.stacked <= whole.spots * HIDES_LITTLE) return [];
    const [from, below] = range;
    const roomsIn = (part: Storey): number => rooms.filter(y => isInStorey(part, y)).length;
    const steps = new Set(columns.flat().map(y => Math.round(y / STEP) * STEP - UNDER_GROUND));
    let best = { cut: 0, gain: 0, score: -Infinity };
    for (const cut of [...steps].sort((a, b) => a - b)) {
        if (cut <= from || cut >= below) continue;
        const [upper, lower]: [Storey, Storey] = [
            [cut, below],
            [from, cut],
        ];
        if (roomsIn(upper) < LEAST_ROOMS || roomsIn(lower) < LEAST_ROOMS) continue;
        const gain = whole.over - pileOf(columns, upper).over - pileOf(columns, lower).over;
        const score = gain - pileOf(columns, [Math.max(from, cut - EYES), cut]).spots;
        if (score > best.score) best = { cut, gain, score };
    }
    if (best.gain < whole.spots * LEAST_GAIN) return [];
    return [
        ...cutsWithin([from, best.cut], columns, rooms),
        best.cut,
        ...cutsWithin([best.cut, below], columns, rooms),
    ];
}

const middleOf = (sorted: readonly number[]): number => at(sorted, Math.floor(sorted.length / 2));

/* What a tile covers of the page, twice over. */
const coverOf = ({ vertices }: FloorTile): number =>
    Math.abs(
        vertices.reduce((sum, v, i) => {
            const next = at(vertices, (i + 1) % vertices.length);
            return sum + v.x * next.z - next.x * v.z;
        }, 0),
    );

/*
 * A note the player put on a floor names it by its id. So a storey that has most of one of the floors
 * there were keeps that one's; a storey that has most of two, that of the one it has more of. The
 * others' ids are new, and none a floor had: a note is never shown on a storey it may well not be on.
 */
function keptSlugs(
    { clusters }: Background,
    tiles: readonly FloorTile[],
    storeys: readonly Storey[],
): Map<Storey, string> {
    const kept = new Map<Storey, { slug: string; cover: number }>();
    for (const { slug, rooms } of clusters) {
        const listed = new Set(rooms);
        const own = tiles.filter(tile => listed.has(tile.room));
        const cover = (of: readonly FloorTile[]): number =>
            of.reduce((sum, tile) => sum + coverOf(tile), 0);
        const whole = cover(own);
        for (const storey of storeys) {
            const has = cover(own.filter(tile => isInStorey(storey, tile.middle[1])));
            if (has > whole / 2 && has > (kept.get(storey)?.cover ?? 0))
                kept.set(storey, { slug, cover: has });
        }
    }
    return new Map([...kept].map(([storey, { slug }]) => [storey, slug]));
}

/** The background's floors, upper first: as they were, or cut by storey where one hides much of itself. */
export function floorsByStorey(bg: string, bgi: Background, ground: Ground): Cluster[] {
    const tiles = ground.tiles.filter(tile => bgi.outlines.has(tile.room));
    const hidesItself = bgi.clusters.some(({ rooms }) => {
        const own = new Set(rooms);
        const columns = columnsOf(tiles.filter(tile => own.has(tile.room)));
        const { spots, stacked } = pileOf(columns, [-Infinity, Infinity]);
        return stacked >= spots * HIDES_ITSELF;
    });
    if (!hidesItself) return bgi.clusters;

    const heights = new Map<number, number[]>();
    for (const { room, middle } of tiles)
        heights.set(room, [...(heights.get(room) ?? []), middle[1]]);
    const rooms = [...heights.values()].map(ys => middleOf(ys.sort((a, b) => a - b)));
    const columns = columnsOf(tiles);
    const gaps = heightsOverGaps(bgi.outlines).map(y => y - UNDER_GROUND);
    const bounds = [-Infinity, ...gaps, Infinity];
    const cuts = bounds
        .slice(1)
        .flatMap((below, i) => [
            ...cutsWithin([at(bounds, i), below], columns, rooms),
            ...(below === Infinity ? [] : [below]),
        ]);
    const edges = [-Infinity, ...cuts, Infinity];
    const reach = extent(
        tiles.flatMap(({ reach: { y } }) => [y.min, y.max]),
        "the ground's heights",
    );
    const storeys = edges.slice(1).map((below, i): Storey => [at(edges, i), below]);
    const kept = keptSlugs(bgi, tiles, storeys);
    return storeys
        .map((storey, i): Cluster => {
            const [, below] = storey;
            return {
                slug: kept.get(storey) ?? `${bg}-s${i + 1}`,
                name: `Level ${i + 1}`,
                /* one with ground on two floors, a stair's, is on both: its height tells which */
                rooms: [...heights]
                    .filter(([, ys]) => ys.some(y => isInStorey(storey, y)))
                    .map(([room]) => room)
                    .sort((a, b) => a - b),
                yRange: [
                    i === 0 ? reach.min - OUTER_PAD : storey[0] + TOLD_BY,
                    below === Infinity ? reach.max + EYES + OUTER_PAD : below + TOLD_BY,
                ],
                storey,
            };
        })
        .reverse();
}
