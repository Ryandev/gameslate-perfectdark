import type { Waypoint } from '../map/level-files.js';
import type { FloorTile, Ground } from './ground.js';

/* how far past a tile's side the next one is looked for (world units) */
const PAST_SIDE = 5;
/* and how much higher or lower */
const A_STEP = 50;

/* where along a side: its middle alone can be where two of the tiles past it meet */
const ALONG = [0.25, 0.5, 0.75];

/**
 * The ground the game's characters walk: what is under a waypoint, and all that can be walked to from
 * there. The rest is a roof or the top of a wall, as a rule, which the game marks as floor all the same.
 */
export function walkedGround(ground: Ground, waypoints: readonly Waypoint[]): Set<FloorTile> {
    const walked = new Set<FloorTile>();
    for (const { at } of waypoints) {
        const floor = ground.underPad(at);
        if (floor) walked.add(floor.tile);
    }
    /* Over each side of a tile to the one past it. Not told by the corners two tiles share: a long side
     * often has two short ones along it. A Set hands out what is added while it's gone through. */
    for (const { vertices, middle } of walked)
        vertices.forEach((a, i) => {
            const b = vertices[(i + 1) % vertices.length] ?? a;
            for (const share of ALONG) {
                const y = a.y + (b.y - a.y) * share;
                const dx = a.x + (b.x - a.x) * share - middle[0];
                const dz = a.z + (b.z - a.z) * share - middle[2];
                const by = 1 + PAST_SIDE / Math.max(1, Math.hypot(dx, dz));
                const [x, z] = [middle[0] + dx * by, middle[2] + dz * by];
                const next = ground.under([x, y, z], A_STEP, A_STEP);
                if (!next || walked.has(next.tile)) continue;
                if (ground.canWalk(middle, [x, next.height, z])) walked.add(next.tile);
            }
        });
    return walked;
}
