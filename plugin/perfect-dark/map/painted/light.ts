/*
 * What is done to a map floor's picture once it is painted: the light raised where the level is dark,
 * the floors under it darker, what lies past the ground darker still, a soft shadow at the foot of
 * every fall, and no hole in the ground. No line is painted: the app has its own.
 */
import { besides, type Floor } from './floor.js';
import type { Page } from './page.js';

/* how bright a level's own ground should be on average (of 255), and the most it is raised for it */
const WANTED = 88;
const MOST = 2.2;
/* over this a colour is let grow by no more than this share */
const KNEE = 125;
const OVER_KNEE = 0.35;
/* this floor, the one under it, and so on */
const BELOW = [1, 0.5, 0.36, 0.3] as const;
const PAST_GROUND = 0.4;
/* the darkest ground there is, black in the game or not painted at all: a tint, never a hole */
const DARKEST = [38, 41, 54] as const;
/* ground this much lower than the ground beside it is at the foot of a fall (world units) */
const FALL = 100;
const SHADOW_REACH = 110;
const SHADOW = 0.5;
/* a gap in the paint is closed from its sides this far in (world units) */
const GAP_REACH = 250;

/** The sum of the light of the ground a floor has as its own, and over how many pixels. */
export function lightOf({ cells, walkable, under, pixels }: Floor): { sum: number; count: number } {
    let sum = 0;
    let count = 0;
    for (let c = 0; c < walkable; c++) {
        const i = cells[c] ?? 0;
        const o = i * 4;
        if (under[i] !== 0 || !pixels[o + 3]) continue;
        sum += (pixels[o] ?? 0) * 0.3 + (pixels[o + 1] ?? 0) * 0.59 + (pixels[o + 2] ?? 0) * 0.11;
        count++;
    }
    return { sum, count };
}

/** How much a level's pictures are raised: one number, so its floors go together. */
export function gainOf(lights: ReadonlyArray<{ sum: number; count: number }>): number {
    const sum = lights.reduce((all, light) => all + light.sum, 0);
    const count = lights.reduce((all, light) => all + light.count, 0);
    return sum > 0 ? Math.max(1, Math.min(MOST, (WANTED * count) / sum)) : 1;
}

/* how much light each pixel of ground keeps beside the foot of a fall */
function shadows(page: Page, { cells, walkable, ground }: Floor): Float32Array {
    const kept = new Float32Array(ground.length).fill(1);
    const steps = Math.max(1, Math.round(SHADOW_REACH * page.scale));
    let edge: number[] = [];
    for (let c = 0; c < walkable; c++) {
        const i = cells[c] ?? 0;
        const fall = (ground[i] ?? NaN) + FALL;
        if (besides(page, i).some(j => (ground[j] ?? NaN) >= fall)) edge.push(i);
    }
    for (let step = 0; step < steps && edge.length > 0; step++) {
        for (const i of edge) kept[i] = 1 - SHADOW * (1 - step / steps);
        const next = new Set<number>();
        for (const i of edge)
            for (const j of besides(page, i))
                if (kept[j] === 1 && Math.abs((ground[j] ?? NaN) - (ground[i] ?? NaN)) < FALL)
                    next.add(j);
        edge = [...next];
    }
    return kept;
}

/*
 * Ground no room paints is under a thing the game stands there (a roof's fan), which the picture
 * leaves out: a small gap takes the colours round it, ring by ring. A large one stays dark.
 */
function closeGaps(page: Page, { cells, walkable, ground, pixels }: Floor): void {
    const isPainted = (i: number): boolean => pixels[i * 4 + 3] !== 0;
    const goesOn = (from: number, to: number): boolean =>
        Math.abs((ground[to] ?? NaN) - (ground[from] ?? NaN)) < FALL;
    let ring = [...cells.subarray(0, walkable)].filter(
        i => !isPainted(i) && besides(page, i).some(j => isPainted(j) && goesOn(i, j)),
    );
    for (let step = GAP_REACH * page.scale; step > 0 && ring.length > 0; step--) {
        const colours = ring.map(i => {
            const round = besides(page, i).filter(j => isPainted(j) && goesOn(i, j));
            return [0, 1, 2].map(
                part =>
                    round.reduce((sum, j) => sum + (pixels[j * 4 + part] ?? 0), 0) / round.length,
            );
        });
        ring.forEach((i, n) => pixels.set([...(colours[n] ?? []), 255], i * 4));
        const next = new Set<number>();
        for (const i of ring)
            for (const j of besides(page, i)) if (!isPainted(j) && goesOn(i, j)) next.add(j);
        ring = [...next];
    }
}

/** Finishes a painted floor in place. */
export function finish(page: Page, floor: Floor, gain: number): void {
    closeGaps(page, floor);
    const { cells, walkable, under, pixels } = floor;
    const shadow = shadows(page, floor);
    cells.forEach((i, c) => {
        const o = i * 4;
        const isGround = c < walkable;
        if (!pixels[o + 3] && !isGround) return;
        if (isGround)
            for (let part = 0; part < 3; part++)
                pixels[o + part] = Math.max(pixels[o + part] ?? 0, DARKEST[part] ?? 0);
        const isPainted = pixels[o + 3] !== 0;
        pixels[o + 3] = 255;
        if (!isPainted) return;
        const depth = BELOW[Math.min(under[i] ?? 0, BELOW.length - 1)] ?? 1;
        const light = Math.max(pixels[o] ?? 0, pixels[o + 1] ?? 0, pixels[o + 2] ?? 0) * gain;
        const held = light > KNEE ? (KNEE + (light - KNEE) * OVER_KNEE) / light : 1;
        const by = gain * held * depth * (shadow[i] ?? 1) * (isGround ? 1 : PAST_GROUND);
        for (let part = o; part < o + 3; part++) pixels[part] = (pixels[part] ?? 0) * by;
    });
}
