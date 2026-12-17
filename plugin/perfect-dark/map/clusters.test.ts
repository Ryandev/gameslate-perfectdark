import { describe, expect, it } from 'vitest';
import { PyFloat } from '../../py.js';
import { clusterFloors } from './clusters.js';
import type { RoomOutline } from './geometry.js';

const outline = (y: number): RoomOutline => ({
    loops: [],
    medY: y,
    minY: y - 10,
    maxY: y + 10,
    cx: new PyFloat(0),
    cz: new PyFloat(0),
});

describe('clusterFloors', () => {
    /* the sandbox refuses a call of more than 65535 arguments: a Math.min(...heights) did */
    it('folds the heights of a layer of 150,000 rooms', () => {
        const outlines = new Map<number, RoomOutline>();
        for (let r = 0; r < 300_000; r++) outlines.set(r, outline(r < 150_000 ? 0 : 1000));
        const clusters = clusterFloors('big', outlines);
        expect(clusters.map(c => [c.slug, c.rooms.length, c.yRange])).toEqual([
            ['big-l2', 150_000, [840, 1160]],
            ['big-l1', 150_000, [-160, 160]],
        ]);
        /* a slow synchronous test, not a budget: room for a loaded machine (testing.md) */
    }, 60_000);
});
