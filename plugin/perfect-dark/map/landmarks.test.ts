import { describe, expect, it } from 'vitest';
import { num, PyFloat } from '../../py.js';
import type { Background } from './background.js';
import type { Point } from './geometry.js';
import { pickLandmarks } from './landmarks.js';

describe('pickLandmarks', () => {
    /* the sandbox refuses a call of more than 65535 arguments: a push(...corners) did */
    it('calibrates from the corners of a room with 300,000 of them', () => {
        const corners: Point[] = Array.from({ length: 300_000 }, (_, i) => [
            100 + (i % 800),
            100 + (Math.floor(i / 800) % 700),
        ]);
        const bgi: Background = {
            roomCount: 1,
            transform: { scale: new PyFloat(1), tx: new PyFloat(0), ty: new PyFloat(0) },
            affine: [],
            /* the centre is out of view, so only the corners can calibrate */
            outlines: new Map([
                [
                    0,
                    {
                        loops: [corners],
                        medY: 0,
                        minY: 0,
                        maxY: 0,
                        cx: new PyFloat(-5000),
                        cz: new PyFloat(-5000),
                    },
                ],
            ]),
            clusters: [],
            drawings: [],
        };
        const landmarks = pickLandmarks(bgi, [0], undefined);
        expect(landmarks.map(l => l.world.map(num))).toEqual([
            [100, 0, 100],
            [899, 0, 100],
            [100, 0, 474],
        ]);
        /* a slow synchronous test, not a budget: room for a loaded machine (testing.md) */
    }, 60_000);
});
