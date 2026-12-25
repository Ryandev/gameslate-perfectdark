/*
 * A stage's walk graphs, one per map layer, for the Map's routes. The ways are the game's own: the
 * waypoints its characters walk by. The ground is cut into areas by which waypoints someone on it
 * can walk straight to, so a route leaves for the best of those, follows the waypoints, and leaves
 * the last one straight for its pin.
 */
import type { NavArea, NavGraph, NavLink } from '@gameslate/sdk';
import type { Vec3, Vertex, Waypoint } from '../map/level-files.js';
import { isInStorey, type Storey } from '../map/clusters.js';
import { isOver, type FloorTile, type Ground } from './ground.js';

export interface NavLayer {
    id: string;
    rooms: readonly number[];
    /** the heights the app takes for the layer's, of Joanna's eyes */
    yRange?: readonly [from: number, to: number] | undefined;
    /** the heights of its ground, where the map's floors were cut by storey */
    storey?: Storey | undefined;
}

/** A place routes lead to. */
export interface NavPin {
    layer: string;
    at: Vec3;
}

/* how many waypoints a piece of ground is joined to, of how many tried */
const JOINED = 4;
const TRIED = 12;
/* ground whose heights differ less than this is one area (world units) */
const HEIGHT_BAND = 60;
/* half the size of the area a pin gets */
const PIN_HALF = 15;

type Place = { layer: string; area: number };
type XZ = readonly [number, number];

class Graphs {
    readonly byLayer = new Map<string, { areas: NavArea[]; links: NavLink[] }>();
    constructor(layers: readonly NavLayer[]) {
        for (const { id } of layers) this.byLayer.set(id, { areas: [], links: [] });
    }
    private graph(layer: string) {
        const graph = this.byLayer.get(layer);
        if (!graph) throw new Error(`no map layer ${layer}`);
        return graph;
    }
    add(layer: string, area: NavArea): Place {
        const { areas } = this.graph(layer);
        return { layer, area: areas.push(area) - 1 };
    }
    /** One way from place to place, through the opening from `a` to `b`. */
    link(from: Place, to: Place, [a, b]: readonly [XZ, XZ], kind: NavLink['kind'] = 'walk'): void {
        const link: NavLink = { from: from.area, to: to.area, a: [...a], b: [...b], kind };
        if (to.layer !== from.layer) {
            link.toLayer = to.layer;
            link.dest = [round((a[0] + b[0]) / 2), round((a[1] + b[1]) / 2)];
        }
        this.graph(from.layer).links.push(link);
    }
}

const round = (n: number) => Math.round(n);
/* The app stands a point on the area nearest it in height. Joanna's is read at her eyes, 159 up,
 * and a pin's lies on the ground, so an area's height is given half-way: given the ground's, she
 * was taken for standing on the floor above at 6 places in 100, and now at about 1. */
const HALF_BODY = 80;
const EYES = 159;
const heightOf = ([, y]: Vec3) => round(y + HALF_BODY);
const flat = ([x, , z]: Vec3): XZ => [round(x), round(z)];
const edgeXZ = (a: Vertex, b: Vertex): readonly [XZ, XZ] => [
    [a.x, a.z],
    [b.x, b.z],
];
const point = (p: XZ): readonly [XZ, XZ] => [p, p];

interface Stand {
    at: Vec3;
    place: Place;
}

/* Each waypoint on the floor under it, as an area of no ground: only its links lead there. One in
 * a room no layer draws (a lift's shaft) goes on the layer of the waypoint nearest in height, or
 * the way through it would be cut. */
function standAll(waypoints: readonly Waypoint[], { ground, layersOf, graphs }: Parts): Stand[] {
    const found = waypoints.map(({ at, room }) => {
        const floor = ground.underPad(at);
        const y = floor?.height ?? at[1];
        const layer = (floor ? layersOf(floor.tile.room, y) : [])[0] ?? layersOf(room, y)[0];
        return { at: [at[0], y, at[2]] satisfies Vec3, layer };
    });
    const drawn = found.flatMap(({ at, layer }) => (layer === undefined ? [] : [{ at, layer }]));
    const nearestLayer = ([, y]: Vec3): string => {
        const [first, ...rest] = drawn;
        if (!first) throw new Error('no waypoint stands on a map layer');
        const gap = (d: { at: Vec3 }) => Math.abs(d.at[1] - y);
        return rest.reduce((best, d) => (gap(d) < gap(best) ? d : best), first).layer;
    };
    return found.map(({ at, layer }) => ({
        at,
        place: graphs.add(layer ?? nearestLayer(at), { floor: heightOf(at), loops: [] }),
    }));
}

function linkWaypoints(
    waypoints: readonly Waypoint[],
    stands: readonly Stand[],
    graphs: Graphs,
): void {
    waypoints.forEach(({ lift, ways }, i) => {
        const from = stands[i];
        for (const { to, drop } of ways) {
            const next = stands[to];
            if (!from || !next) continue;
            const onLift = lift && waypoints[to]?.lift === true;
            const kind = onLift ? 'lift' : drop ? 'drop' : 'walk';
            graphs.link(from.place, next.place, point(flat(next.at)), kind);
        }
    });
}

/** Whether two waypoints see each other over open ground, each pair walked once. */
function openBetween(ground: Ground): (a: Stand, b: Stand) => boolean {
    const known = new Map<Stand, Map<Stand, boolean>>();
    return (a, b) => {
        const from = known.get(a) ?? new Map<Stand, boolean>();
        known.set(a, from);
        const open =
            from.get(b) ??
            known.get(b)?.get(a) ??
            (ground.canWalk(a.at, b.at) && ground.canWalk(b.at, a.at));
        from.set(b, open);
        return open;
    };
}

/* The nearest waypoints someone in the middle of a tile can walk straight to. Only ones that see
 * each other: a route may pass from one to another by way of the tile, and it's drawn straight. */
function inReach(
    { middle }: FloorTile,
    { stands, across }: { stands: readonly Stand[]; across: Float64Array },
    ground: Ground,
    isOpen: ReturnType<typeof openBetween>,
): Stand[] {
    const nearest: Array<{ stand: Stand; far: number }> = [];
    const [x, y, z] = middle;
    let farthest = Infinity;
    /* over a million pairs on the largest stage: by index, and east to west alone tells most of
     * them, as the sandbox's interpreter takes many times as long to unpack an array */
    for (let i = 0; i < stands.length; i++) {
        const dx = (across[i] ?? 0) - x;
        if (dx * dx >= farthest) continue;
        const stand = stands[i];
        if (!stand) continue;
        const dy = stand.at[1] - y;
        const dz = stand.at[2] - z;
        const far = dx * dx + dy * dy + dz * dz;
        if (far >= farthest) continue;
        const at = nearest.findIndex(n => far < n.far);
        nearest.splice(at < 0 ? nearest.length : at, 0, { stand, far });
        nearest.length = Math.min(nearest.length, TRIED);
        farthest = nearest[TRIED - 1]?.far ?? Infinity;
    }
    const reached: Stand[] = [];
    for (const { stand } of nearest) {
        if (reached.length === JOINED) break;
        if (reached.every(r => isOpen(r, stand)) && ground.canWalk(middle, stand.at))
            reached.push(stand);
    }
    return reached;
}

interface Piece {
    tiles: FloorTile[];
    place: Place;
    area: NavArea;
    /** a waypoint leads to it, by itself or by its neighbours */
    isJoined: boolean;
}

const loopOf = (vertices: readonly Vertex[]) => vertices.flatMap(v => [v.x, v.z]);
/* one area's outlines cancel where they overlap, so tiles over each other go to different ones */
const overlaps = (a: FloorTile, b: FloorTile) =>
    isOver(a.vertices, b.middle[0], b.middle[2]) || isOver(b.vertices, a.middle[0], a.middle[2]);

/** The areas of ground, and which of them each tile is in. */
class Pieces {
    private readonly byKey = new Map<string, Piece[]>();
    readonly of = new Map<FloorTile, Piece[]>();
    constructor(private readonly parts: Parts) {}

    /** Puts a tile on a layer; `key` says what it's joined to. True when that made a new area. */
    add(tile: FloorTile, layer: string, key: string): { piece: Piece; made: boolean } {
        const full = `${layer} ${key} ${Math.round(tile.middle[1] / HEIGHT_BAND)}`;
        const alike = this.byKey.get(full) ?? [];
        this.byKey.set(full, alike);
        const old = alike.find(p => this.isOneRoom(p, tile));
        const piece = old ?? this.start(tile, layer);
        if (old) {
            old.tiles.push(tile);
            old.area.loops.push(loopOf(tile.vertices));
        } else alike.push(piece);
        this.of.set(tile, [...(this.of.get(tile) ?? []), piece]);
        return { piece, made: !old };
    }

    /* a route inside one area is a straight line, so all of its ground has to see the rest */
    private isOneRoom({ tiles }: Piece, tile: FloorTile): boolean {
        const { ground } = this.parts;
        return tiles.every(t => !overlaps(t, tile) && ground.canWalk(t.middle, tile.middle));
    }

    private start(tile: FloorTile, layer: string): Piece {
        const area = { floor: heightOf(tile.middle), loops: [loopOf(tile.vertices)] };
        const place = this.parts.graphs.add(layer, area);
        return { tiles: [tile], area, place, isJoined: false };
    }
}

type Reach = Readonly<Record<'min' | 'max', number>>;

interface Parts {
    ground: Ground;
    graphs: Graphs;
    /** the layers someone on a room's ground at a height is shown on, its own first */
    layersOf: (room: number, y: number, reach?: Reach) => readonly string[];
}

/* All the ground, each piece joined to the waypoints it sees. Ground that sees none is an area
 * too: left out, someone on it would be taken for standing on the floor above or below. */
function joinGround(stands: readonly Stand[], parts: Parts): Pieces {
    const { ground, graphs, layersOf } = parts;
    const pieces = new Pieces(parts);
    const isOpen = openBetween(ground);
    const across = Float64Array.from(stands, ({ at }) => at[0]);
    for (const tile of ground.tiles) {
        const layers = layersOf(tile.room, tile.middle[1], tile.reach.y);
        const reached = layers.length > 0 ? inReach(tile, { stands, across }, ground, isOpen) : [];
        const key = reached.map(s => `${s.place.layer}:${s.place.area}`).join();
        for (const layer of layers) {
            const { piece, made } = pieces.add(tile, layer, key);
            if (!made) continue;
            piece.isJoined = reached.length > 0;
            for (const { at, place } of reached) {
                graphs.link(piece.place, place, point(flat(at)));
                graphs.link(place, piece.place, point(flat(at)));
            }
        }
    }
    return pieces;
}

const edgesOf = ({ vertices }: FloorTile) =>
    vertices.map((a, i) => {
        const b = vertices[(i + 1) % vertices.length] ?? a;
        const [p, q] = [`${a.x},${a.y},${a.z}`, `${b.x},${b.y},${b.z}`];
        return { key: p < q ? `${p} ${q}` : `${q} ${p}`, a, b };
    });

/* Joins areas side by side across the edges they share, a joined one passing that on. */
function joinNeighbours(pieces: Pieces, { ground, graphs }: Parts): void {
    const joined = new Set<string>();
    const seesWaypoint = new Set([...pieces.of.values()].flat().filter(p => p.isJoined));
    const beside = new Map<Piece, Set<Piece>>();
    const join = (from: Piece, to: Piece, edge: readonly [XZ, XZ]) => {
        const pair = [from, to].map(({ place }) => `${place.layer}:${place.area}`).join(' ');
        if (from === to || joined.has(pair) || (seesWaypoint.has(from) && seesWaypoint.has(to)))
            return;
        joined.add(pair);
        graphs.link(from.place, to.place, edge);
        beside.set(from, (beside.get(from) ?? new Set()).add(to));
    };
    const first = new Map<string, FloorTile>();
    for (const [tile, own] of pieces.of)
        for (const { key, a, b } of edgesOf(tile)) {
            const next = first.get(key);
            first.set(key, tile);
            if (!next) continue;
            const middle: Vec3 = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
            if (!ground.canWalk(tile.middle, middle) || !ground.canWalk(middle, next.middle))
                continue;
            for (const here of own)
                for (const there of pieces.of.get(next) ?? []) {
                    join(here, there, edgeXZ(a, b));
                    join(there, here, edgeXZ(a, b));
                }
        }
    const reached = new Set([...beside.keys()].filter(piece => piece.isJoined));
    for (const piece of reached) {
        piece.isJoined = true;
        for (const next of beside.get(piece) ?? []) reached.add(next);
    }
}

const joinedOf = (pieces: Pieces, tile: FloorTile) =>
    (pieces.of.get(tile) ?? []).filter(piece => piece.isJoined);

/* Every pin gets a small area of its own on its layer, at its own height, so the app can't take it
 * for one on a floor above or below: joined to the ground under it, or beside it (on a shelf, a
 * wall, in the air). With neither, the area stands alone and no route leads there. */
function joinPins(pins: readonly NavPin[], pieces: Pieces, { ground, graphs }: Parts): void {
    for (const { layer, at: pin } of pins) {
        const [x, z] = flat(pin);
        const [w, e, n, s] = [x - PIN_HALF, x + PIN_HALF, z - PIN_HALF, z + PIN_HALF];
        const own = graphs.add(layer, { floor: round(pin[1]), loops: [[w, n, e, n, e, s, w, s]] });
        const found = ground.beside(pin, tile => joinedOf(pieces, tile).length > 0);
        if (!found) continue;
        const opening = point(flat(found.at));
        const beside = joinedOf(pieces, found.tile);
        const onLayer = beside.filter(({ place }) => place.layer === layer);
        for (const { place } of onLayer.length > 0 ? onLayer : beside) {
            graphs.link(place, own, opening);
            graphs.link(own, place, opening);
        }
    }
}

/** Every layer's walk graph, by layer id. `pins`: where routes lead to. */
export function stageNavs(
    layers: readonly NavLayer[],
    ground: Ground,
    waypoints: readonly Waypoint[],
    pins: readonly NavPin[],
): Map<string, NavGraph> {
    const graphs = new Graphs(layers);
    const layersOf = (room: number, y: number, reach: Reach = { min: y, max: y }): string[] => {
        const listing = layers.filter(l => l.rooms.includes(room));
        const own = listing.filter(({ storey }) => !storey || isInStorey(storey, y));
        /* wherever she is on it: at the top of a flight her eyes are on the floor it leads to */
        const seen = listing.filter(
            l =>
                l.storey &&
                l.yRange &&
                !own.includes(l) &&
                reach.max + EYES >= l.yRange[0] &&
                reach.min + EYES < l.yRange[1],
        );
        return [...own, ...seen].map(l => l.id);
    };
    const parts: Parts = { ground, graphs, layersOf };
    const stands = standAll(waypoints, parts);
    linkWaypoints(waypoints, stands, graphs);
    const pieces = joinGround(stands, parts);
    joinNeighbours(pieces, parts);
    joinPins(pins, pieces, parts);
    return new Map(
        [...graphs.byLayer].map(([id, graph]) => [id, { schemaVersion: 1, ...graph } as const]),
    );
}
