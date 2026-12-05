/* Schematic floorplan of one layer: the layer's rooms bright, the other layers ghosted. */
import type { FloorplanDrawing } from '@gameslate/sdk';
import { num, pyRound, pyStr } from '../../py.js';
import type { Cluster } from './clusters.js';
import type { Point, RoomOutline, Transform } from './geometry.js';

const WIDTH = 1000;
const HEIGHT = 950;
const GRID_START = 50;
const GRID_STEP = 75;

const COLOURS = {
    background: '#090d16',
    grid: '#131c2e',
    /* the ghost rooms were #0e1624 at half opacity over the background: blended here, since a
     * drawing's fills are opaque */
    ghostFill: '#0c121d',
    ghostStroke: '#1c2a42',
    roomFill: '#13263e',
    roomStroke: '#38bdf8',
};
const GHOST_OPACITY = 0.5;
const ROOM_STROKE_WIDTH = 1.5;

function gridPaths(): string[] {
    const paths: string[] = [];
    for (let g = GRID_START; g < WIDTH; g += GRID_STEP) paths.push(`M${g},0 L${g},${HEIGHT}`);
    for (let g = GRID_START; g < HEIGHT; g += GRID_STEP) paths.push(`M0,${g} L${WIDTH},${g}`);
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

export function layerDrawing(
    cluster: Cluster,
    outlines: Map<number, RoomOutline>,
    t: Transform,
): FloorplanDrawing {
    const layerRooms = new Set(cluster.rooms);
    const ghosts = [...outlines.keys()].filter(r => !layerRooms.has(r)).sort((a, b) => a - b);
    const ghostPaths = roomPaths(ghosts, outlines, t);
    const paths = roomPaths(cluster.rooms, outlines, t);
    return {
        width: WIDTH,
        height: HEIGHT,
        background: COLOURS.background,
        layers: [
            { stroke: COLOURS.grid, strokeWidth: 1, paths: gridPaths() },
            { fill: COLOURS.ghostFill, paths: ghostPaths },
            {
                stroke: COLOURS.ghostStroke,
                strokeWidth: 1,
                strokeOpacity: GHOST_OPACITY,
                paths: ghostPaths,
            },
            { fill: COLOURS.roomFill, paths },
            { stroke: COLOURS.roomStroke, strokeWidth: ROOM_STROKE_WIDTH, lineCap: 'round', paths },
        ],
    };
}
