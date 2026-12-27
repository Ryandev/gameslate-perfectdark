import { describe, expect, it } from 'vitest';
import { readWalkTiles, type Waypoint } from '../map/level-files.js';
import { flagged, FLOOR, square, tilesFile } from '../map/synthetic-level.js';
import { Ground } from './ground.js';
import { walkedGround } from './walked.js';

const floor = (x: number, z: number, size = 200, y = 0) => flagged(square(x, z, size, y), FLOOR);

describe('walkedGround', () => {
    it('DRAWN-04: is all the ground the characters can walk to, and not the roof over it', () => {
        /* a floor, a stair off its side in steps half as wide, a balcony at its top, and a roof apart */
        const steps = [0, 1, 2, 3, 4].map(i => floor(200 + i * 100, 0, 100, 40 * (i + 1)));
        const tiles = [floor(0, 0), ...steps, floor(700, 0, 200, 240), floor(0, 0, 200, 300)];
        const ground = new Ground(readWalkTiles(tilesFile([tiles])));
        const at: Waypoint = { at: [100, 0, 100], room: 0, lift: false, ways: [] };
        const heights = [...walkedGround(ground, [at])].map(t => t.middle[1]).sort((a, b) => a - b);
        expect(heights).toEqual([0, 40, 80, 120, 160, 200, 240]);
        expect(walkedGround(ground, []).size).toBe(0);
    });
});
