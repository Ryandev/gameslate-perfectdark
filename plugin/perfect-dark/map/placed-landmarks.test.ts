import { describe, expect, it } from 'vitest';
import { num } from '../../py.js';
import type { Vec3 } from './level-files.js';
import { placeLandmarks, type PlacedLandmarkSpec } from './placed-landmarks.js';
import type { StageSetup } from './setup.js';

const setup: StageSetup = {
    objectives: [],
    tagPads: new Map([[0x0a, 2]]),
    pickups: [],
    chrs: [],
    spawnPad: 1,
    aiLists: [],
};
const pads: Vec3[] = [
    [0, 0, 0],
    [10, 20, 30],
    [-5.26, 7, 8],
];
const specs: PlacedLandmarkSpec[] = [
    { id: 'start', label: 'Start', kind: 'entry', spoilerFree: true, on: { spawn: true } },
    { id: 'cab', label: 'Cab', kind: 'objective', requiresObjective: 'obj_3', on: { tag: 0x0a } },
];

describe('placeLandmarks', () => {
    it('places each landmark on the spawn pad or its tag’s pad, keeping our label and condition', () => {
        const placed = placeLandmarks(specs, setup, pads).map(l => ({
            ...l,
            world: l.world.map(num),
        }));
        expect(placed).toEqual([
            { id: 'start', label: 'Start', kind: 'entry', spoilerFree: true, world: [10, 20, 30] },
            {
                id: 'cab',
                label: 'Cab',
                kind: 'objective',
                requiresObjective: 'obj_3',
                world: [-5.3, 7, 8],
            },
        ]);
    });

    it('fails loud when the setup has no such tag, no spawn, or the pad is missing', () => {
        expect(() => placeLandmarks([{ ...specs[1]!, on: { tag: 0x0b } }], setup, pads)).toThrow(
            'cab: the setup has no pad for tag 0xb',
        );
        expect(() => placeLandmarks(specs, { ...setup, spawnPad: undefined }, pads)).toThrow(
            'start: the setup has no pad for the spawn',
        );
        expect(() => placeLandmarks(specs, { ...setup, spawnPad: 9 }, pads)).toThrow(
            'start: pad 9 is not in the pads file',
        );
    });
});
