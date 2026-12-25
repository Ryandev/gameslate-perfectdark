import { describe, expect, it } from 'vitest';
import { readWalkTiles } from '../map/level-files.js';
import {
    flagged,
    FLOOR,
    square,
    tilesFile,
    wall,
    type SyntheticTile,
} from '../map/synthetic-level.js';
import { Ground } from './ground.js';

const ground = (...tiles: SyntheticTile[]) => new Ground(readWalkTiles(tilesFile([tiles])));
const floor = (x: number, z: number, size: number, y = 0) => flagged(square(x, z, size, y), FLOOR);
/** A ramp 200 wide from (0, 0) up to (length, height). */
const ramp = (length: number, height: number) =>
    flagged(
        [
            [0, 0, 0],
            [length, height, 0],
            [length, height, 200],
            [0, 0, 200],
        ],
        FLOOR,
    );
const across = (g: Ground, toX = 700, toY = 0) => g.canWalk([50, 0, 100], [toX, toY, 100]);

describe('Ground', () => {
    it('finds the highest floor in reach under a point, and its height on a slope', () => {
        const g = ground(ramp(400, 200), floor(0, 0, 400, -300));
        expect(g.under([200, 110, 100], 10, 500)?.height).toBeCloseTo(100, 5);
        /* out of reach above, the floor below; out of reach of both, none */
        expect(g.under([200, 0, 100], 50, 500)?.height).toBeCloseTo(-300, 5);
        expect(g.under([200, 0, 100], 50, 100)).toBeNull();
        expect(g.under([500, 0, 100], 500, 500)).toBeNull();
        expect(g.tiles[0]?.middle).toEqual([200, 100, 100]);
    });

    it('has the plane of a tile whose first three corners lie along one line', () => {
        const corners: Array<readonly [number, number, number]> = [
            [0, 0, 0],
            [100, 50, 0],
            [200, 100, 0],
            [200, 100, 200],
            [0, 0, 200],
        ];
        expect(ground(flagged(corners, FLOOR)).under([50, 30, 50], 50, 50)?.height).toBeCloseTo(25);
    });

    it('finds the floor beside a place, and behind a wall only when there is no other', () => {
        const any = () => true;
        const behind = floor(240, 0, 200);
        const face = wall([225, -50], [225, 250]);
        const at = (g: Ground) => g.beside([222, 100, 100], any)?.at[0];
        expect(at(ground(behind, face))).toBeGreaterThan(240);
        expect(at(ground(behind, face, floor(0, 0, 200)))).toBeLessThan(200);
        /* a desk's side is no wall to what lies on it */
        const desk = wall([225, -50], [225, 250], [0, 110]);
        expect(at(ground(behind, desk, floor(0, 0, 200)))).toBeGreaterThan(240);
        /* nor is a lintel over it */
        const lintel = wall([225, -50], [225, 250], [200, 300]);
        expect(at(ground(behind, lintel, floor(0, 0, 200)))).toBeGreaterThan(240);
        expect(ground(behind).beside([900, 100, 100], any)).toBeNull();
        expect(ground(behind).standsAt([222, 100, 100])).toEqual({
            room: 0,
            height: expect.any(Number),
        });
        expect(ground(behind).standsAt([900, 100, 100])).toBeUndefined();
    });

    it('takes a place to be in the room far under it before one beside it', () => {
        const rooms = [[floor(0, 0, 200, -300)], [floor(210, 0, 200)]];
        expect(new Ground(readWalkTiles(tilesFile(rooms))).standsAt([195, 0, 100])?.room).toBe(0);
    });

    it('walks over floors that meet, a crack, a stair and a ramp', () => {
        expect(across(ground(floor(0, 0, 400), floor(400, 0, 400)))).toBe(true);
        expect(across(ground(floor(0, 0, 400), floor(415, 0, 400)))).toBe(true);
        expect(across(ground(floor(0, 0, 400), floor(400, 0, 400, 40)), 700, 40)).toBe(true);
        expect(across(ground(ramp(700, 500)), 650, 464)).toBe(true);
    });

    it('stops at a gap, a ledge up, a drop, and on another floor than the one meant', () => {
        expect(across(ground(floor(0, 0, 400), floor(460, 0, 400)))).toBe(false);
        expect(across(ground(floor(0, 0, 400), floor(400, 0, 400, 90)), 700, 90)).toBe(false);
        expect(across(ground(floor(0, 0, 400), floor(400, 0, 400, -90)), 700, -90)).toBe(false);
        expect(across(ground(floor(0, 0, 800)), 700, 200)).toBe(false);
    });

    it('climbs steps of a few hundred units within one square of ground', () => {
        const steps = [0, 1, 2, 3, 4, 5].map(i => floor(i * 16, 42, 16, i * 30));
        expect(ground(...steps).canWalk([4, 0, 50], [92, 150, 50])).toBe(true);
    });

    it('judges a wall by the height of the ground right before it', () => {
        /* the stride that meets it starts at 97 and ends at 103; a wall counts from 50 over that */
        const up = (high: number) =>
            ground(ramp(400, 200), wall([200, 0], [200, 200], [0, high])).canWalk(
                [50, 25, 100],
                [350, 175, 100],
            );
        expect(up(150)).toBe(false);
        expect(up(146)).toBe(true);
    });

    it('stops at a wall in the way, not at a kerb, a lintel or a wall it passes beside', () => {
        const withWall = (w: SyntheticTile) => across(ground(floor(0, 0, 800), w));
        expect(withWall(wall([400, 0], [400, 200]))).toBe(false);
        expect(withWall(wall([400, 0], [400, 200], [0, 40]))).toBe(true);
        expect(withWall(wall([400, 0], [400, 200], [200, 300]))).toBe(true);
        /* where a stride ends on it, and where two walls meet */
        expect(withWall(wall([350, 0], [350, 200]))).toBe(false);
        const met = ground(
            floor(0, 0, 800),
            wall([400, 0], [400, 100]),
            wall([400, 100], [400, 200]),
        );
        expect(across(met)).toBe(false);
        /* just inside the square of ground (200 wide) the stride starts in */
        expect(withWall(wall([399, 0], [399, 199]))).toBe(false);
        /* where the walk clips the corner of a square of ground between two strides */
        const clipped = ground(floor(0, 0, 400), wall([101, 99], [104, 96]));
        expect(clipped.canWalk([48, 0, 43], [148, 0, 143])).toBe(false);
        expect(withWall(wall([400, 120], [400, 400]))).toBe(true);
        expect(withWall(wall([400, 0], [500, 90]))).toBe(true);
    });
});
