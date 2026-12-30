/*
 * One floor of a background's map. The app shades its ground, and the floors' below, by height
 * relative to the player (the core's MAP-65 to MAP-92); a floor above is only an outline. An app or
 * a device that can't shade draws the floor's rooms bright over the others, ghosted.
 */
import { encodeHeights, type FloorplanDrawingOutput, type FloorplanLayer } from '@mabelguide/sdk';
import { num, pyRound, pyStr } from '../../py.js';
import type { Cluster } from './clusters.js';
import type { Background } from './background.js';
import type { Point, RoomOutline, Transform } from './geometry.js';
import type { Vertex } from './level-files.js';
import { looseSides, surfaceOf, type Segment, type Surface } from './surface.js';
import type { Ground } from '../nav/ground.js';

export const PAGE_WIDTH = 1000;
export const PAGE_HEIGHT = 950;
const GRID_START = 50;
const GRID_STEP = 75;
/*
 * The height difference where the shaded ground's grey stops changing (world units, a hundred to a
 * metre): a flight of stairs, about 3 m, is then half the way from the mid grey to the lightest.
 */
const HEIGHTS_REACH = 2000;
/* The player's height is read at her eyes (player.c, vv_eyeheight), so the ground is given this
 * much higher: what she stands on is then at her height, the mid grey. */
const EYES_OVER_GROUND = 159;

const COLOURS = {
    background: '#090d16',
    grid: '#131c2e',
    /* the ghost rooms were #0e1624 at half opacity over the background: blended here, since a
     * drawing's fills are opaque */
    ghostFill: '#0c121d',
    ghostStroke: '#1c2a42',
    roomFill: '#13263e',
    roomStroke: '#38bdf8',
    /* under the shaded ground, whose darkest grey it keeps apart from the page */
    shadedEdge: '#6e7586',
    /* a floor above, where nothing lies under it */
    aboveEdge: '#3a4354',
};
const GHOST_OPACITY = 0.5;
const ROOM_STROKE_WIDTH = 1.5;

function gridPaths(): string[] {
    const paths: string[] = [];
    for (let g = GRID_START; g < PAGE_WIDTH; g += GRID_STEP)
        paths.push(`M${g},0 L${g},${PAGE_HEIGHT}`);
    for (let g = GRID_START; g < PAGE_HEIGHT; g += GRID_STEP)
        paths.push(`M0,${g} L${PAGE_WIDTH},${g}`);
    return paths;
}

/* Each loop as a closed path, corners at one decimal as the registry's SVG polygons had them. */
function roomPaths(rooms: number[], outlines: Map<number, RoomOutline>, t: Transform): string[] {
    const toUv = ([x, z]: Point): string =>
        `${pyStr(pyRound(t.scale.value * num(x) + t.tx.value, 1))},${pyStr(pyRound(t.scale.value * num(z) + t.ty.value, 1))}`;
    return rooms.flatMap(r =>
        (outlines.get(r)?.loops ?? []).map(loop => `M${loop.map(toUv).join(' L')} Z`),
    );
}

const toMap = (t: Transform, { x, z }: Vertex): readonly [u: number, v: number] => [
    t.scale.value * x + t.tx.value,
    t.scale.value * z + t.ty.value,
];

const linePaths = (lines: readonly Segment[], t: Transform): string[] => {
    const uv = (v: Vertex) =>
        toMap(t, v)
            .map(n => n.toFixed(1))
            .join();
    return lines.length === 0 ? [] : [lines.map(([a, b]) => `M${uv(a)}L${uv(b)}`).join('')];
};

/* The layers an app that shades by height draws from the drawing's heights instead. */
const asGround = (layers: readonly FloorplanLayer[]): FloorplanLayer[] =>
    layers.map(l => ({ ...l, ground: true }));

type Shown = Pick<Surface, 'tiles' | 'walls'>;

/* What a floor of the map shows, as triangles and walls at the player's height over the ground. */
function heightsOf({ tiles, walls }: Shown, t: Transform): Uint8Array {
    const corner = (v: Vertex) => [...toMap(t, v), v.y + EYES_OVER_GROUND];
    return encodeHeights({
        /* a tile is convex: a fan from its first corner */
        triangles: tiles.flatMap(({ tile: { vertices } }) => {
            const [first, ...rest] = vertices.map(corner);
            return rest.flatMap((to, i) => {
                const from = rest[i - 1];
                return first && from ? [[...first, ...from, ...to]] : [];
            });
        }),
        walls: walls.map(({ line: [a, b], low, high }) => [
            ...toMap(t, a),
            ...toMap(t, b),
            low + EYES_OVER_GROUND,
            high + EYES_OVER_GROUND,
        ]),
    });
}

function layerDrawing(
    cluster: Cluster,
    { outlines, transform: t }: Background,
    shown: Shown,
    above: readonly Segment[],
): FloorplanDrawingOutput {
    const layerRooms = new Set(cluster.rooms);
    const ghosts = [...outlines.keys()].filter(r => !layerRooms.has(r)).sort((a, b) => a - b);
    const ghostPaths = roomPaths(ghosts, outlines, t);
    const paths = roomPaths(cluster.rooms, outlines, t);
    /* the sides inside the ground are under it */
    const edges = looseSides(shown.tiles.map(({ tile }) => tile));
    return {
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
        background: COLOURS.background,
        layers: [
            { stroke: COLOURS.grid, strokeWidth: 1, paths: gridPaths() },
            { stroke: COLOURS.aboveEdge, strokeWidth: 1, paths: linePaths(above, t) },
            {
                stroke: COLOURS.shadedEdge,
                strokeWidth: 2,
                lineCap: 'round',
                paths: linePaths(edges, t),
            },
            ...asGround([
                { fill: COLOURS.ghostFill, paths: ghostPaths },
                {
                    stroke: COLOURS.ghostStroke,
                    strokeWidth: 1,
                    strokeOpacity: GHOST_OPACITY,
                    paths: ghostPaths,
                },
                { fill: COLOURS.roomFill, paths },
                {
                    stroke: COLOURS.roomStroke,
                    strokeWidth: ROOM_STROKE_WIDTH,
                    lineCap: 'round',
                    paths,
                },
            ]),
        ],
        heights: { data: heightsOf(shown, t), reach: HEIGHTS_REACH },
    };
}

/** A floor's drawing, by the id it is stored under (`maps/<id>.svg`). */
export interface LayerDrawing {
    id: string;
    drawing: FloorplanDrawingOutput;
}

/** One drawing per floor of a background's map; `ground` is the same background's. */
export function layerDrawings(bgi: Background, ground: Ground): LayerDrawing[] {
    const surface = surfaceOf(bgi.clusters, bgi.outlines, ground);
    return bgi.clusters.map((cluster, i) => ({
        id: cluster.slug,
        drawing: layerDrawing(
            cluster,
            bgi,
            {
                tiles: surface.tiles.filter(({ floor }) => floor >= i),
                walls: surface.walls.filter(({ floor }) => floor >= i),
            },
            surface.outlineAbove(i),
        ),
    }));
}
