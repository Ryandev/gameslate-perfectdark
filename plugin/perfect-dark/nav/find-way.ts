/*
 * For tests (never bundled): whether the walk graphs lead from one place to another, and through
 * what. The app has its own planner; this only follows the links.
 */
import type { NavGraph } from '@mabelguide/sdk';
import type { Vec3 } from '../map/level-files.js';
import { isOver } from './ground.js';

export type Graphs = Readonly<Record<string, NavGraph>>;
export type Spot = readonly [layer: string, at: Vec3];

/** The areas a point is over, on a layer. */
export const areasAt = (graphs: Graphs, layer: string, [x, , z]: Vec3): number[] =>
    (graphs[layer]?.areas ?? []).flatMap(({ loops }, i) =>
        loops.some(loop => {
            const corners = Array.from({ length: loop.length / 2 }, (_, k) => ({
                x: loop[k * 2] ?? 0,
                y: 0,
                z: loop[k * 2 + 1] ?? 0,
            }));
            return isOver(corners, x, z);
        })
            ? [i]
            : [],
    );

/** The area a point stands for, as the app picks it: of those it's over, the nearest in height. */
function areaAt(graphs: Graphs, [layer, at]: Spot): number | undefined {
    const gap = (i: number) => Math.abs((graphs[layer]?.areas[i]?.floor ?? 0) - at[1]);
    return areasAt(graphs, layer, at).sort((a, b) => gap(a) - gap(b))[0];
}

/** How far a point is in height from the area it stands for; over none, infinitely. */
export function gapAt(graphs: Graphs, spot: Spot): number {
    const area = areaAt(graphs, spot);
    const floor = area === undefined ? undefined : graphs[spot[0]]?.areas[area]?.floor;
    return floor === undefined ? Infinity : Math.abs(floor - spot[1][1]);
}

/** The openings of the way with the fewest links between two points, or null: no way. */
export function way(graphs: Graphs, from: Spot, to: Spot): string[] | null {
    const [start, goal] = [areaAt(graphs, from), areaAt(graphs, to)];
    if (start === undefined || goal === undefined) return null;
    const outOf = new Map<string, NavGraph['links']>();
    for (const [layer, { links }] of Object.entries(graphs))
        for (const link of links) {
            const key = `${layer} ${link.from}`;
            outOf.set(key, [...(outOf.get(key) ?? []), link]);
        }
    const seen = new Set([`${from[0]} ${start}`]);
    const queue = [{ layer: from[0], area: start, through: new Array<string>() }];
    for (const { layer, area, through } of queue) {
        if (layer === to[0] && area === goal) return through;
        for (const { kind, a, b, to: next, toLayer = layer } of outOf.get(`${layer} ${area}`) ??
            []) {
            const key = `${toLayer} ${next}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const opening = `${kind} ${(a[0] + b[0]) / 2},${(a[1] + b[1]) / 2}`;
            queue.push({ layer: toLayer, area: next, through: [...through, opening] });
        }
    }
    return null;
}
