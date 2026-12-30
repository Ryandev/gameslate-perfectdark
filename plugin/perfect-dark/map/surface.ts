/*
 * A background's own ground and walls as the map's shading draws them: which floors of the map show
 * each tile, the ground's outline, and the walls that stand on it (HEIGHTS-01 to HEIGHTS-04).
 */
import { extent } from '@mabelguide/sdk';
import type { FloorTile, Ground, Wall } from '../nav/ground.js';
import { isInStorey, type Cluster } from './clusters.js';
import { at, type RoomOutline } from './geometry.js';
import type { Vertex } from './level-files.js';

/** A line seen from above. */
export type Segment = readonly [from: Vertex, to: Vertex];

/** A stretch of wall over ground, and the lowest map floor (by its place, upper first) with it. */
export interface StandingWall {
    line: Segment;
    low: number;
    high: number;
    floor: number;
}

/** A tile, and the lowest map floor that shows it: every floor above that one does too. */
interface ShownTile {
    tile: FloorTile;
    floor: number;
}

export interface Surface {
    tiles: ShownTile[];
    walls: StandingWall[];
    /** the outline of what lies over a map floor: none where the inside is over ground too */
    outlineAbove: (floor: number) => Segment[];
}

/* ground this little under where the next map floor starts is that floor's: a dip, not a stair */
const STEP = 50;
/* edges and walls are looked at in stretches of about this (world units, a hundred to a metre) */
const STRETCH = 100;
/* a crack narrower than this between two tiles is no edge */
const PAST_EDGE = 15;
/* where a wall is asked for its ground: this far to either side of it */
const BESIDE_WALL = 30;
/* a wall is what stands in someone's way at this height over the ground, not a kerb or a lintel */
const WAIST = 100;

/* Where each map floor ends: half-way from its highest room to the lowest of the floor above it. */
function topsOf(clusters: readonly Cluster[], outlines: ReadonlyMap<number, RoomOutline>) {
    const reaches = clusters.map(({ slug, rooms }) =>
        extent(
            rooms.flatMap(room => outlines.get(room)?.medY ?? []),
            `${slug}'s room heights`,
        ),
    );
    return reaches.map(({ max }, i) => (i === 0 ? Infinity : (max + at(reaches, i - 1).min) / 2));
}

/* The stretches of a line whose middles pass a test, by what the test says; neighbours joined. */
function stretches<T>([a, b]: Segment, test: (x: number, z: number) => T | null) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / STRETCH));
    const along = (k: number): Vertex => ({
        x: a.x + ((b.x - a.x) * k) / n,
        y: a.y + ((b.y - a.y) * k) / n,
        z: a.z + ((b.z - a.z) * k) / n,
    });
    const found: Array<{ line: Segment; is: T }> = [];
    let start = 0;
    let is: T | null = null;
    for (let i = 0; i <= n; i++) {
        const middle = along(i + 0.5);
        const next = i < n ? test(middle.x, middle.z) : null;
        if (next === is) continue;
        if (is !== null) found.push({ line: [along(start), along(i)], is });
        [start, is] = [i, next];
    }
    return found;
}

/* A step of `far` to one side of a line. */
function sideways([a, b]: Segment, far: number): readonly [dx: number, dz: number] {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    return [((b.z - a.z) * far) / length, ((a.x - b.x) * far) / length];
}

const sidesOf = (vertices: readonly Vertex[]): Segment[] =>
    vertices.flatMap((to, i) => {
        const from = at(vertices, (i || vertices.length) - 1);
        return from.x === to.x && from.z === to.z ? [] : [[from, to] as const];
    });

const keyOf = (corners: readonly Vertex[]): string =>
    corners
        .map(v => `${v.x},${v.y},${v.z}`)
        .sort()
        .join(' ');

/** The sides of tiles no other of them shares: one a storey higher is another side. */
export function looseSides(tiles: readonly FloorTile[]): Segment[] {
    const sides = new Map<string, Segment | null>();
    /* the game's files hold some tiles twice, whose every side would count as shared */
    const seen = new Set<string>();
    for (const { vertices } of tiles) {
        const corners = keyOf(vertices);
        if (seen.has(corners)) continue;
        seen.add(corners);
        for (const side of sidesOf(vertices)) {
            const key = keyOf(side);
            sides.set(key, sides.has(key) ? null : side);
        }
    }
    return [...sides.values()].filter(side => side !== null);
}

/** `ground` must be of the background the clusters are of; its rooms with no outline are left out. */
export function surfaceOf(
    clusters: readonly Cluster[],
    outlines: ReadonlyMap<number, RoomOutline>,
    ground: Ground,
): Surface {
    const tops = topsOf(clusters, outlines);
    const lowestFloor = ({ room, reach, middle }: FloorTile): number => {
        const cut = clusters.findIndex(({ storey }) => storey && isInStorey(storey, middle[1]));
        if (cut >= 0) return cut;
        const shows = clusters.map(
            (c, i) => c.rooms.includes(room) || reach.y.min < at(tops, i) - STEP,
        );
        return shows.lastIndexOf(true);
    };
    const tiles = ground.tiles
        .filter(tile => outlines.has(tile.room))
        .map(tile => ({ tile, floor: lowestFloor(tile) }));
    const floorOf = new Map(tiles.map(({ tile, floor }) => [tile, floor]));

    /* the lowest map floor with ground a wall stands on, beside a spot of it */
    const standsOn = (x: number, z: number, { low, high }: Wall): number | null => {
        let lowest: number | null = null;
        let from = high - WAIST;
        for (;;) {
            const under = ground.under([x, from, z], 0, from - (low - WAIST));
            if (!under) return lowest;
            const floor = floorOf.get(under.tile);
            if (floor !== undefined) lowest = Math.max(lowest ?? 0, floor);
            from = under.height - 1;
        }
    };
    const walls = ground.walls.flatMap(wall => {
        const line: Segment = [wall.from, wall.to];
        const [dx, dz] = sideways(line, BESIDE_WALL);
        return stretches(line, (x, z) => {
            const left = standsOn(x + dx, z + dz, wall);
            const right = standsOn(x - dx, z - dz, wall);
            return left === null || right === null ? (left ?? right) : Math.max(left, right);
        }).map(({ line, is }) => ({ line, low: wall.low, high: wall.high, floor: is }));
    });

    const heights = extent(
        tiles.flatMap(({ tile: { reach } }) => [reach.y.min, reach.y.max]),
        "the ground's heights",
    );
    const outlineAbove = (floor: number): Segment[] => {
        const isAbove = (tile: FloorTile) => (floorOf.get(tile) ?? floor) < floor;
        const above = tiles.flatMap(({ tile }) => (isAbove(tile) ? [tile] : []));
        return looseSides(above).flatMap(side => {
            const [dx, dz] = sideways(side, PAST_EDGE);
            const isInside = (x: number, z: number) => {
                const top = ground.under([x, heights.max, z], 0, heights.max - heights.min);
                return top !== null && isAbove(top.tile);
            };
            return stretches(side, (x, z) =>
                isInside(x + dx, z + dz) && isInside(x - dx, z - dz) ? null : true,
            ).map(({ line }) => line);
        });
    };
    return { tiles, walls, outlineAbove };
}
