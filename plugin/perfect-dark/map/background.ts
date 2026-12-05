/* One background's map data: outlines, transform, floor layers and their drawings. */
import type { FloorplanDrawing } from '@gameslate/sdk';
import { pyFloat, pyRound, type PyFloat } from '../../py.js';
import { clusterFloors, type Cluster } from './clusters.js';
import {
    chooseCell,
    chooseTransform,
    collectFloorRooms,
    traceOutlines,
    type RoomOutline,
    type Transform,
} from './geometry.js';
import type { Vertex } from './level-files.js';
import { layerDrawing } from './drawing.js';

export interface Background {
    /** rooms in the tiles file, floor or not: room numbers run below it */
    roomCount: number;
    transform: Transform;
    /** [scale, 0, tx, 0, scale, ty] as written to the manifest. */
    affine: PyFloat[];
    outlines: Map<number, RoomOutline>;
    clusters: Cluster[];
    /** one per cluster, by the cluster's floorplan id */
    drawings: Array<{ id: string; drawing: FloorplanDrawing }>;
}

/** `rooms`: each room's floor tiles, by room number. */
export function extractBackground(bg: string, rooms: Vertex[][][]): Background {
    const { floors, bounds } = collectFloorRooms(bg, rooms);
    const cell = chooseCell(bg, bounds);
    const transform = chooseTransform(bg, bounds);
    const outlines = new Map<number, RoomOutline>();
    for (const [rnum, floor] of floors) {
        const loops = traceOutlines(floor.polys, cell);
        if (loops.length === 0) continue;
        outlines.set(rnum, {
            loops,
            medY: floor.medY,
            minY: floor.minY,
            maxY: floor.maxY,
            cx: pyRound(floor.cx, 1),
            cz: pyRound(floor.cz, 1),
        });
    }
    const clusters = clusterFloors(bg, outlines);
    const { scale, tx, ty } = transform;
    return {
        roomCount: rooms.length,
        transform,
        affine: [scale, pyFloat(0), tx, pyFloat(0), scale, ty],
        outlines,
        clusters,
        drawings: clusters.map(c => ({
            id: c.slug,
            drawing: layerDrawing(c, outlines, transform),
        })),
    };
}
