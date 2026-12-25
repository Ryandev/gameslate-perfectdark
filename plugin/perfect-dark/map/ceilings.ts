/*
 * The game marks a room's ceiling as floor in its tiles file: it asks the same tiles what is over
 * someone's head as what is under their feet (`cdFindClosestVertical`), and nobody gets on top of
 * one. Seen from above a ceiling is wound the other way round from ground, but so are a few
 * catwalks (the Institute's hangar), so what the room draws there settles it (HEIGHTS-03).
 */
import { isOver } from '../nav/ground.js';
import type { Vertex, WalkTile } from './level-files.js';
import { readRoomFaces, type Corners, type Face } from './room-faces.js';

/* the drawn floor lies on its tile to the unit; a tile of four corners isn't quite flat */
const NEAR = 5;

/** Whether a flat shape has its back up: wound clockwise seen from above, z down the page. */
function isBackUp(vertices: readonly Vertex[]): boolean {
    let twiceArea = 0;
    vertices.forEach((v, i) => {
        const next = vertices[(i + 1) % vertices.length] ?? v;
        twiceArea += v.x * next.z - next.x * v.z;
    });
    return twiceArea > 0;
}

function heightOver([a, b, c]: Corners, x: number, z: number): number {
    const area = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
    const toB = ((x - a.x) * (c.z - a.z) - (z - a.z) * (c.x - a.x)) / area;
    const toC = ((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x)) / area;
    return a.y + toB * (b.y - a.y) + toC * (c.y - a.y);
}

/* Whether the room draws something seen from above at the middle of a tile. */
function isSeenFromAbove(vertices: readonly Vertex[], faces: readonly Face[]): boolean {
    const mean = (of: (v: Vertex) => number): number =>
        vertices.reduce((sum, v) => sum + of(v), 0) / vertices.length;
    const [x, y, z] = [mean(v => v.x), mean(v => v.y), mean(v => v.z)];
    return faces.some(
        ({ corners, bothSides }) =>
            (bothSides || !isBackUp(corners)) &&
            isOver(corners, x, z) &&
            Math.abs(heightOver(corners, x, z) - y) < NEAR,
    );
}

/** The same rooms, with the ceilings among their floor tiles no floor. `background`: the file the rooms are drawn from. */
export function withoutCeilings(
    rooms: ReadonlyArray<readonly WalkTile[]>,
    background: () => Uint8Array,
): WalkTile[][] {
    const isSuspect = ({ kind, vertices }: WalkTile): boolean =>
        kind === 'floor' && isBackUp(vertices);
    const suspects = new Set(rooms.flatMap((tiles, room) => (tiles.some(isSuspect) ? [room] : [])));
    if (suspects.size === 0) return rooms.map(tiles => [...tiles]);
    const drawn = readRoomFaces(background(), suspects);
    return rooms.map((tiles, room) =>
        tiles.map(tile =>
            isSuspect(tile) && !isSeenFromAbove(tile.vertices, drawn.get(room) ?? [])
                ? { ...tile, kind: 'other' }
                : tile,
        ),
    );
}
