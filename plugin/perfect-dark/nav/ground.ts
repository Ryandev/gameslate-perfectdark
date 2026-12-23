/*
 * A background's ground and walls, asked one question: can someone walk straight from here to
 * there? Doors are the setup file's, not the background's, so a shut door is no wall here.
 */
import { extent } from '@gameslate/sdk';
import type { Vec3, Vertex, WalkTile } from '../map/level-files.js';

export interface FloorTile {
    room: number;
    vertices: Vertex[];
    middle: Vec3;
    /** its plane: height = a·x + b·z + c */
    plane: Vec3;
}
interface Wall {
    from: Vertex;
    to: Vertex;
    low: number;
    high: number;
}

/* world units; Joanna's eyes are about 160 up */
const CELL = 200;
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

function planeOf(vertices: readonly Vertex[]): Vec3 | null {
    const [p, q, r] = vertices;
    if (!p || !q || !r) return null;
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

/** Whether a point is in a tile, seen from above. */
export function isOver(vertices: readonly Vertex[], x: number, z: number): boolean {
    let inside = false;
    let before = vertices.at(-1);
    for (const v of vertices) {
        if (
            before &&
            v.z > z !== before.z > z &&
            x < ((before.x - v.x) * (z - v.z)) / (before.z - v.z) + v.x
        )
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

/** Things by the squares of ground they're over. */
class Squares<T> {
    private readonly held = new Map<number, T[]>();
    private static key(x: number, z: number): number {
        return (Math.floor(x / CELL) + 0x8000) * 0x10000 + Math.floor(z / CELL) + 0x8000;
    }
    add(thing: T, corners: readonly Vertex[]): void {
        const xs = extent(
            corners.map(v => Math.floor(v.x / CELL)),
            "a tile's corners",
        );
        const zs = extent(
            corners.map(v => Math.floor(v.z / CELL)),
            "a tile's corners",
        );
        for (let x = xs.min; x <= xs.max; x++)
            for (let z = zs.min; z <= zs.max; z++) {
                const key = Squares.key(x * CELL, z * CELL);
                const here = this.held.get(key);
                if (here) here.push(thing);
                else this.held.set(key, [thing]);
            }
    }
    at(x: number, z: number): readonly T[] {
        return this.held.get(Squares.key(x, z)) ?? [];
    }
}

export class Ground {
    readonly tiles: FloorTile[] = [];
    private readonly floors = new Squares<FloorTile>();
    private readonly walls = new Squares<Wall>();

    constructor(rooms: ReadonlyArray<readonly WalkTile[]>) {
        rooms.forEach((tiles, room) => {
            for (const { vertices, kind } of tiles) {
                if (kind === 'floor') this.addFloor(room, vertices);
                const wall = kind === 'wall' ? wallOf(vertices) : null;
                if (wall) this.walls.add(wall, [wall.from, wall.to]);
            }
        });
    }

    private addFloor(room: number, vertices: Vertex[]): void {
        const plane = planeOf(vertices);
        if (!plane) return;
        const tile = { room, vertices, plane, middle: middleOf(vertices, plane) };
        this.tiles.push(tile);
        this.floors.add(tile, vertices);
    }

    /** The highest floor under a point, no more than `up` above it and `down` below; else null. */
    under([x, y, z]: Vec3, up: number, down: number): { tile: FloorTile; height: number } | null {
        let best: { tile: FloorTile; height: number } | null = null;
        for (const tile of this.floors.at(x, z)) {
            const [a, b, c] = tile.plane;
            const height = a * x + b * z + c;
            if (height > y + up || height < y - down || (best && height <= best.height)) continue;
            if (isOver(tile.vertices, x, z)) best = { tile, height };
        }
        return best;
    }

    private isWalledOff(x0: number, z0: number, x1: number, z1: number, y: number): boolean {
        /* a point just on a line counts as on its one side, so a stride that ends on a wall doesn't
         * slip through it, nor one between two walls that meet */
        const parted = (p: number, q: number) => p > 0 !== q > 0;
        const crosses = ({ from: f, to: t, low, high }: Wall) =>
            high >= y + KNEE &&
            low <= y + CHEST &&
            parted(cross(f.x, f.z, t.x, t.z, x0, z0), cross(f.x, f.z, t.x, t.z, x1, z1)) &&
            parted(cross(x0, z0, x1, z1, f.x, f.z), cross(x0, z0, x1, z1, t.x, t.z));
        return this.walls.at(x0, z0).some(crosses) || this.walls.at(x1, z1).some(crosses);
    }

    /** Whether a straight walk between two points on the ground stays on it and meets no wall. */
    canWalk(from: Vec3, to: Vec3): boolean {
        const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
        const strides = Math.max(1, Math.ceil(Math.hypot(dx, dz) / STRIDE));
        let [x, y, z] = from;
        let crack = 0;
        for (let i = 1; i <= strides; i++) {
            const [nextX, nextZ] = [from[0] + (dx * i) / strides, from[2] + (dz * i) / strides];
            const floor = this.under([nextX, y, nextZ], MOST_STEP, MOST_STEP);
            crack = floor ? 0 : crack + STRIDE;
            if (crack > WIDEST_CRACK || this.isWalledOff(x, z, nextX, nextZ, y)) return false;
            [x, y, z] = [nextX, floor?.height ?? y, nextZ];
        }
        return Math.abs(y - to[1]) < SAME_LEVEL;
    }
}
