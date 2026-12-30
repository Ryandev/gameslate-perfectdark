/*
 * A background's ground and walls, asked one question: can someone walk straight from here to
 * there? Doors are the setup file's, not the background's, so a shut door is no wall here.
 */
import { extent } from '@mabelguide/sdk';
import type { Vec3, Vertex, WalkTile } from '../map/level-files.js';

type Extent = ReturnType<typeof extent>;
type Reach = Readonly<Record<'x' | 'y' | 'z', Extent>>;

export interface FloorTile {
    room: number;
    vertices: Vertex[];
    middle: Vec3;
    /** how far it reaches, seen from above: most of the tiles near a point aren't over it */
    reach: Reach;
    /** its plane: height = a·x + b·z + c */
    plane: Vec3;
}
/** An upright tile: seen from above, a line. */
export interface Wall {
    from: Vertex;
    to: Vertex;
    low: number;
    high: number;
}

/* a pad floats a little over its floor, or stands over a lift's shaft */
const PAD_ABOVE = 40;
const PAD_BELOW = 400;
/* a thing on a desk or a wall stands off the ground: how far round it to look for some, how far
 * above it and below */
const FARTHEST_GROUND = 240;
const GROUND_STEP = 20;
const DIRECTIONS = 16;
const BESIDE_ABOVE = 60;
const BESIDE_BELOW = 250;
/* a desk's side may reach a little over what lies on it */
const DESK_EDGE = 20;
/* world units; Joanna's eyes are about 160 up */
const CELL = 100;
/* cells to either side of nought: more than a 16-bit corner's 328 */
const HALF_SPAN = 512;
const STRIDE = 12;
/* the most one stride climbs or falls: a stair, a kerb, a steep ramp */
const MOST_STEP = 50;
/* a crack between two tiles no foot falls through */
const WIDEST_CRACK = 30;
/* a wall blocks someone when it stands across them between the knee and the chest: a kerb is
 * stepped over, a lintel walked under */
const KNEE = 50;
const CHEST = 120;
const SAME_LEVEL = 80;
const LEAST_SLOPE_Y = 1e-6;

const cross = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number) =>
    (bx - ax) * (cz - az) - (bz - az) * (cx - ax);

/* The plane through a tile's first corner and the two after it that lie least along one line, seen
 * from above: its first three can. */
function planeOf(vertices: readonly Vertex[]): Vec3 | null {
    const [p, ...rest] = vertices;
    let widest = 0;
    let ends: [Vertex, Vertex] | null = null;
    rest.forEach((to, i) => {
        const from = rest[i - 1];
        if (!p || !from) return;
        const wide = Math.abs(cross(p.x, p.z, from.x, from.z, to.x, to.z));
        if (wide > widest) [widest, ends] = [wide, [from, to]];
    });
    if (!p || !ends) return null;
    const [q, r]: [Vertex, Vertex] = ends;
    const nx = (q.y - p.y) * (r.z - p.z) - (q.z - p.z) * (r.y - p.y);
    const ny = (q.z - p.z) * (r.x - p.x) - (q.x - p.x) * (r.z - p.z);
    const nz = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    if (Math.abs(ny) < LEAST_SLOPE_Y) return null;
    return [-nx / ny, -nz / ny, p.y + (nx * p.x + nz * p.z) / ny];
}

function middleOf(vertices: readonly Vertex[], [a, b, c]: Vec3): Vec3 {
    const x = vertices.reduce((sum, v) => sum + v.x, 0) / vertices.length;
    const z = vertices.reduce((sum, v) => sum + v.z, 0) / vertices.length;
    return [x, a * x + b * z + c, z];
}

/** Whether a point is in a tile, seen from above. By index: asked most of all in the sandbox. */
export function isOver(vertices: readonly Vertex[], x: number, z: number): boolean {
    let inside = false;
    let before = vertices[vertices.length - 1];
    for (let i = 0; i < vertices.length; i++) {
        const v = vertices[i];
        if (!v || !before) continue;
        if (v.z > z !== before.z > z && x < ((before.x - v.x) * (z - v.z)) / (before.z - v.z) + v.x)
            inside = !inside;
        before = v;
    }
    return inside;
}

/* a wall stands upright, so from above it is the line between its two corners farthest apart */
function wallOf(vertices: readonly Vertex[]): Wall | null {
    let longest = 0;
    let ends: [Vertex, Vertex] | null = null;
    for (const from of vertices)
        for (const to of vertices) {
            const length = Math.hypot(to.x - from.x, to.z - from.z);
            if (length > longest) [longest, ends] = [length, [from, to]];
        }
    if (!ends) return null;
    const { min, max } = extent(
        vertices.map(v => v.y),
        "a wall's heights",
    );
    return { from: ends[0], to: ends[1], low: min, high: max };
}

const reachOf = (vertices: readonly Vertex[]): Reach => ({
    x: extent(
        vertices.map(v => v.x),
        "a tile's corners",
    ),
    y: extent(
        vertices.map(v => v.y),
        "a tile's corners",
    ),
    z: extent(
        vertices.map(v => v.z),
        "a tile's corners",
    ),
});
/* A walk looks for walls a stride at a time, so it can step over a cube's corner: a wall is held a
 * stride wider than it is. */
const widened = ({ x, y, z }: Reach): Reach => ({
    x: { min: x.min - STRIDE, max: x.max + STRIDE },
    y,
    z: { min: z.min - STRIDE, max: z.max + STRIDE },
});
/* walls are asked for whatever their height: all in one storey of cubes */
const FLAT: Extent = { min: 0, max: 0 };

const cellOf = (n: number) => Math.floor(n / CELL);

/* a slope is only in the cubes it passes through: a hillside's whole box would be thousands */
function heightsIn({ plane: [a, b, c], reach }: FloorTile, i: number, k: number): Extent {
    const { x, y, z } = reach;
    /* a tile of four corners isn't quite flat, so its plane runs a little past them; a nearly
     * upright one's plane runs to the sky */
    const [least, most] = [y.min - CELL, y.max + CELL];
    const [west, east] = [Math.max(x.min, i * CELL), Math.min(x.max, (i + 1) * CELL)];
    const [north, south] = [Math.max(z.min, k * CELL), Math.min(z.max, (k + 1) * CELL)];
    return {
        min: Math.max(least, Math.min(a * west, a * east) + Math.min(b * north, b * south) + c),
        max: Math.min(most, Math.max(a * west, a * east) + Math.max(b * north, b * south) + c),
    };
}

/** Things by the cubes of space they reach into. */
class Cubes<T> {
    private readonly held = new Map<number, T[]>();
    /* Corners are 16-bit, so a cell's number fits in 10 bits and a key in 30. Past 31 bits the
     * sandbox's interpreter keeps a number as a fraction, and its Map finds those far slower. */
    private static key(x: number, y: number, z: number): number {
        return (((y + HALF_SPAN) << 20) | ((x + HALF_SPAN) << 10)) + z + HALF_SPAN;
    }
    /** `heights`: how high it reaches within one square of ground, by the square's cell numbers. */
    add(thing: T, { x, z }: Reach, heights: (i: number, k: number) => Extent): void {
        for (let i = cellOf(x.min); i <= cellOf(x.max); i++)
            for (let k = cellOf(z.min); k <= cellOf(z.max); k++) {
                const y = heights(i, k);
                for (let j = cellOf(y.min); j <= cellOf(y.max); j++) {
                    const key = Cubes.key(i, j, k);
                    const here = this.held.get(key);
                    if (here) here.push(thing);
                    else this.held.set(key, [thing]);
                }
            }
    }
    /** What is in one cube, by cell numbers. */
    at(x: number, y: number, z: number): readonly T[] | undefined {
        const isInside =
            Math.abs(x) < HALF_SPAN && Math.abs(y) < HALF_SPAN && Math.abs(z) < HALF_SPAN;
        return isInside ? this.held.get(Cubes.key(x, y, z)) : undefined;
    }
}

/** What a place stands on: the floor's room, and its height there. */
export interface Standing {
    room: number;
    height: number;
}

export class Ground {
    readonly tiles: FloorTile[] = [];
    private readonly floors = new Cubes<FloorTile>();
    readonly walls: Wall[] = [];
    private readonly wallsNear = new Cubes<Wall>();

    constructor(rooms: ReadonlyArray<readonly WalkTile[]>) {
        rooms.forEach((tiles, room) => {
            for (const { vertices, kind } of tiles) {
                if (kind === 'floor') this.addFloor(room, vertices);
                const wall = kind === 'wall' ? wallOf(vertices) : null;
                if (!wall) continue;
                this.walls.push(wall);
                this.wallsNear.add(wall, widened(reachOf([wall.from, wall.to])), () => FLAT);
            }
        });
    }

    private addFloor(room: number, vertices: Vertex[]): void {
        const plane = planeOf(vertices);
        if (!plane) return;
        const reach = reachOf(vertices);
        const tile = { room, vertices, plane, reach, middle: middleOf(vertices, plane) };
        this.tiles.push(tile);
        this.floors.add(tile, reach, (i, k) => heightsIn(tile, i, k));
    }

    /** The highest floor under a point, no more than `up` above it and `down` below; else null. */
    under([x, y, z]: Vec3, up: number, down: number): { tile: FloorTile; height: number } | null {
        const low = y - down;
        const high = y + up;
        const i = cellOf(x);
        const k = cellOf(z);
        let best: FloorTile | null = null;
        let bestHeight = low;
        const top = cellOf(high);
        for (let j = cellOf(low); j <= top; j++) {
            const here = this.floors.at(i, j, k);
            if (!here) continue;
            /* asked at every stride of every walk: by index, not unpacked, for the sandbox */
            for (let n = 0; n < here.length; n++) {
                const tile = here[n];
                if (!tile) continue;
                const plane = tile.plane;
                const height = plane[0] * x + plane[1] * z + plane[2];
                if (height > high || height < bestHeight || tile === best) continue;
                if (best && height === bestHeight) continue;
                const across = tile.reach.x;
                if (x < across.min || x > across.max) continue;
                const along = tile.reach.z;
                if (z < along.min || z > along.max) continue;
                if (!isOver(tile.vertices, x, z)) continue;
                best = tile;
                bestHeight = height;
            }
        }
        return best && { tile: best, height: bestHeight };
    }

    /** The floor under a pad, in reach of one that floats or hangs over a shaft. */
    underPad = (at: Vec3) => this.under(at, PAD_ABOVE, PAD_BELOW);

    /**
     * The floor under a point, or the nearest beside it, among those `suits` takes; else null. A
     * thing on a wall has floor behind the wall too: that counts only when there is no other.
     */
    beside(
        [x, y, z]: Vec3,
        suits: (tile: FloorTile) => boolean,
    ): { at: Vec3; tile: FloorTile } | null {
        let behind: { at: Vec3; tile: FloorTile } | null = null;
        for (let far = 0; far <= FARTHEST_GROUND; far += GROUND_STEP)
            for (let i = 0; i < DIRECTIONS; i++) {
                const turn = (i / DIRECTIONS) * 2 * Math.PI;
                const at: Vec3 = [x + Math.cos(turn) * far, y, z + Math.sin(turn) * far];
                const floor = this.under(at, BESIDE_ABOVE, BESIDE_BELOW);
                if (!floor || !suits(floor.tile)) continue;
                if (!this.isBehindWall(at, [x, y, z])) return { at, tile: floor.tile };
                behind ??= { at, tile: floor.tile };
            }
        return behind;
    }

    /* Whether a wall stands between two points at their height and above: not a desk's side,
     * which ends under what lies on it. */
    private isBehindWall(from: Vec3, to: Vec3): boolean {
        const strides = Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / STRIDE);
        return this.crossed(from, to, Math.max(1, strides)).some(
            ({ wall }) => wall.low <= to[1] && wall.high > to[1] + DESK_EDGE,
        );
    }

    /** The floor a place stands on or beside: its room and height there; undefined with none near it. */
    standsAt = (at: Vec3): Standing | undefined => this.standsUnder(at) ?? this.standsBeside(at);

    /**
     * The same for a level cut into storeys, where the floor far under a place just off a ledge is the
     * storey below: a floor beside it goes before one so far down.
     */
    standsOnStorey = (at: Vec3): Standing | undefined => {
        const under = this.standsUnder(at);
        const isNear = under !== undefined && at[1] - under.height <= BESIDE_BELOW;
        return isNear ? under : (this.standsBeside(at) ?? under);
    };

    private standsUnder(at: Vec3): Standing | undefined {
        const under = this.underPad(at);
        return under ? { room: under.tile.room, height: under.height } : undefined;
    }

    private standsBeside(at: Vec3): Standing | undefined {
        const beside = this.beside(at, () => true);
        if (!beside) return undefined;
        const [byX, byZ, over] = beside.tile.plane;
        return { room: beside.tile.room, height: byX * beside.at[0] + byZ * beside.at[2] + over };
    }

    /* The walls the line between two points crosses, and how far along it (0 to 1). Found for the
     * whole walk at once: asked at every stride, it was most of a stage's build in the sandbox. */
    private crossed([x0, , z0]: Vec3, [x1, , z1]: Vec3, strides: number) {
        const hits: Array<{ wall: Wall; along: number }> = [];
        const looked = new Set<Wall>();
        let atX = NaN;
        let atZ = NaN;
        for (let i = 0; i <= strides; i++) {
            const cellX = Math.floor((x0 + ((x1 - x0) * i) / strides) / CELL);
            const cellZ = Math.floor((z0 + ((z1 - z0) * i) / strides) / CELL);
            if (cellX === atX && cellZ === atZ) continue;
            atX = cellX;
            atZ = cellZ;
            const near = this.wallsNear.at(cellX, 0, cellZ);
            if (!near) continue;
            for (const wall of near) {
                if (looked.has(wall)) continue;
                looked.add(wall);
                const { from: f, to: t } = wall;
                /* a point just on a line counts as on its one side, so a stride that ends on a wall
                 * doesn't slip through it, nor a walk between two walls that meet */
                const acrossX = t.x - f.x;
                const acrossZ = t.z - f.z;
                const here = acrossX * (z0 - f.z) - acrossZ * (x0 - f.x);
                const there = acrossX * (z1 - f.z) - acrossZ * (x1 - f.x);
                if (here > 0 === there > 0) continue;
                if (cross(x0, z0, x1, z1, f.x, f.z) > 0 === cross(x0, z0, x1, z1, t.x, t.z) > 0)
                    continue;
                hits.push({ wall, along: here / (here - there) });
            }
        }
        return hits;
    }

    /** The floors someone at a height may step to in one square of ground, by cell numbers. */
    private stepsIn(i: number, k: number, low: number, high: number): readonly FloorTile[] {
        const lowest = this.floors.at(i, low, k) ?? [];
        let all = lowest;
        for (let j = low + 1; j <= high; j++) {
            const more = this.floors.at(i, j, k);
            if (more) all = all.length > 0 ? all.concat(more) : more;
        }
        return all;
    }

    /**
     * The ground's height at every stride of a straight walk that stays on it, the start's first; null
     * when it doesn't. What `under` finds for each, but most strides are in the same cubes as the one
     * before, and this is most of a stage's build in the sandbox: nothing is unpacked or made anew.
     */
    private heightsAlong(from: Vec3, to: Vec3, strides: number): number[] | null {
        const x0 = from[0];
        const z0 = from[2];
        const dx = to[0] - x0;
        const dz = to[2] - z0;
        let y = from[1];
        const heights = [y];
        let crack = 0;
        let near: readonly FloorTile[] = [];
        let [atX, atZ, atLow, atHigh] = [NaN, NaN, NaN, NaN];
        for (let i = 1; i <= strides; i++) {
            const x = x0 + (dx * i) / strides;
            const z = z0 + (dz * i) / strides;
            const cellX = Math.floor(x / CELL);
            const cellZ = Math.floor(z / CELL);
            const low = Math.floor((y - MOST_STEP) / CELL);
            const high = Math.floor((y + MOST_STEP) / CELL);
            if (cellX !== atX || cellZ !== atZ || low !== atLow || high !== atHigh) {
                atX = cellX;
                atZ = cellZ;
                atLow = low;
                atHigh = high;
                near = this.stepsIn(cellX, cellZ, low, high);
            }
            const height = stepAt(near, x, z, y);
            if (Number.isNaN(height)) {
                crack += STRIDE;
                if (crack > WIDEST_CRACK) return null;
            } else {
                crack = 0;
                y = height;
            }
            heights.push(y);
        }
        return heights;
    }

    /**
     * The last place on a straight walk that is on a floor `suits` takes: where it leaves it. The walk
     * ends where the ground does. Undefined when no such floor is under it.
     */
    lastOn(from: Vec3, to: Vec3, suits: (tile: FloorTile) => boolean): Vec3 | undefined {
        const strides = Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / STRIDE);
        let y = from[1];
        let crack = 0;
        let last: Vec3 | undefined;
        for (let i = 0; i <= strides; i++) {
            const share = strides === 0 ? 0 : i / strides;
            const x = from[0] + (to[0] - from[0]) * share;
            const z = from[2] + (to[2] - from[2]) * share;
            const floor = this.under([x, y, z], MOST_STEP, MOST_STEP);
            crack = floor ? 0 : crack + STRIDE;
            if (crack > WIDEST_CRACK) break;
            if (!floor) continue;
            y = floor.height;
            if (suits(floor.tile)) last = [x, y, z];
        }
        return last;
    }

    /** Whether a straight walk between two points on the ground stays on it and meets no wall. */
    canWalk(from: Vec3, to: Vec3): boolean {
        const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
        const strides = Math.max(1, Math.ceil(length / STRIDE));
        const heights = this.heightsAlong(from, to, strides);
        if (!heights || Math.abs((heights[strides] ?? NaN) - to[1]) >= SAME_LEVEL) return false;
        return this.crossed(from, to, strides).every(({ wall, along }) => {
            /* the height at the start of the stride that meets the wall */
            const y = heights[Math.max(1, Math.ceil(along * strides)) - 1] ?? NaN;
            return wall.high < y + KNEE || wall.low > y + CHEST;
        });
    }
}

/* The highest of some floors at a spot that one stride from height `y` reaches; NaN with none. */
function stepAt(tiles: readonly FloorTile[], x: number, z: number, y: number): number {
    const low = y - MOST_STEP;
    const high = y + MOST_STEP;
    let best = NaN;
    for (let n = 0; n < tiles.length; n++) {
        const tile = tiles[n];
        if (!tile) continue;
        const across = tile.reach.x;
        if (x < across.min || x > across.max) continue;
        const along = tile.reach.z;
        if (z < along.min || z > along.max) continue;
        const plane = tile.plane;
        const height = plane[0] * x + plane[1] * z + plane[2];
        if (height > high || height < low || height <= best) continue;
        if (isOver(tile.vertices, x, z)) best = height;
    }
    return best;
}
