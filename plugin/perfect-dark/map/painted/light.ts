/*
 * What is done to a map floor's picture once it is painted: the light raised where the level is dark,
 * the floors under it darker, what lies past the ground darker still, a soft shadow at the foot of
 * every fall, and no hole in the ground. No line is painted: the app has its own.
 */
import { sidesOf, type Floor } from './floor.js';
import type { Page } from './page.js';

/* how bright a level's own ground should be on average (of 255), and the most it is raised for it */
const WANTED = 88;
const MOST = 2.2;
/* over this a colour is let grow by no more than this share */
const KNEE = 125;
const OVER_KNEE = 0.35;
/* this floor, the one under it, and so on */
const BELOW = [1, 0.5, 0.36] as const;
const DEEPEST = 0.3;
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
    /* the ground in shadow, a ring from the foot after another */
    const dark = new Int32Array(walkable);
    let count = 0;
    for (let c = 0; c < walkable; c++) {
        const i = cells[c] ?? 0;
        const fall = (ground[i] ?? 0) + FALL;
        /* off the ground is NaN, which is over nothing */
        const isFoot =
            (ground[i - 1] ?? 0) >= fall ||
            (ground[i + 1] ?? 0) >= fall ||
            (ground[i - page.width] ?? 0) >= fall ||
            (ground[i + page.width] ?? 0) >= fall;
        if (!isFoot) continue;
        kept[i] = 1 - SHADOW;
        dark[count++] = i;
    }
    const sides = sidesOf(page);
    let first = 0;
    for (let step = 1; step < steps && first < count; step++) {
        const end = count;
        const light = 1 - SHADOW * (1 - step / steps);
        for (; first < end; first++) {
            const i = dark[first] ?? 0;
            const height = ground[i] ?? 0;
            for (const side of sides) {
                const j = i + side;
                if (kept[j] !== 1 || !(Math.abs((ground[j] ?? 0) - height) < FALL)) continue;
                kept[j] = light;
                dark[count++] = j;
            }
        }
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
        Math.abs((ground[to] ?? 0) - (ground[from] ?? 0)) < FALL;
    const sides = sidesOf(page);
    const listed = new Uint8Array(ground.length);
    let ring: number[] = [];
    /** Lists the unpainted ground beside a pixel for the ring after. */
    const listBeside = (i: number, next: number[]): void => {
        for (const side of sides) {
            const j = i + side;
            if (listed[j] || isPainted(j) || !goesOn(i, j)) continue;
            listed[j] = 1;
            next.push(j);
        }
    };
    const gaps = cells.subarray(0, walkable).filter(i => !isPainted(i));
    for (const i of gaps)
        for (const side of sides) {
            const j = i + side;
            if (listed[i] || !isPainted(j) || !goesOn(i, j)) continue;
            listed[i] = 1;
            ring.push(i);
        }
    for (let step = GAP_REACH * page.scale; step > 0 && ring.length > 0; step--) {
        const colours = ring.map(i => {
            let [red, green, blue, count] = [0, 0, 0, 0];
            for (const side of sides) {
                const j = i + side;
                if (!isPainted(j) || !goesOn(i, j)) continue;
                red += pixels[j * 4] ?? 0;
                green += pixels[j * 4 + 1] ?? 0;
                blue += pixels[j * 4 + 2] ?? 0;
                count++;
            }
            return [red / count, green / count, blue / count, 255];
        });
        ring.forEach((i, n) => pixels.set(colours[n] ?? [], i * 4));
        const next: number[] = [];
        for (const i of ring) listBeside(i, next);
        ring = next;
    }
}

/** Finishes a painted floor in place. */
export function finish(page: Page, floor: Floor, gain: number): void {
    closeGaps(page, floor);
    const { cells, walkable, under, pixels } = floor;
    const shadow = shadows(page, floor);
    for (let c = 0; c < cells.length; c++) {
        const i = cells[c] ?? 0;
        const o = i * 4;
        const isGround = c < walkable;
        const isPainted = pixels[o + 3] !== 0;
        if (!isPainted && !isGround) continue;
        const red = pixels[o] ?? 0;
        const green = pixels[o + 1] ?? 0;
        const blue = pixels[o + 2] ?? 0;
        const r = isGround && red < DARKEST[0] ? DARKEST[0] : red;
        const g = isGround && green < DARKEST[1] ? DARKEST[1] : green;
        const b = isGround && blue < DARKEST[2] ? DARKEST[2] : blue;
        pixels[o + 3] = 255;
        const depth = BELOW[under[i] ?? 0] ?? DEEPEST;
        const most = r > g ? r : g;
        const light = (most > b ? most : b) * gain;
        const held = light > KNEE ? (KNEE + (light - KNEE) * OVER_KNEE) / light : 1;
        const by = isPainted
            ? gain * held * depth * (shadow[i] ?? 1) * (isGround ? 1 : PAST_GROUND)
            : 1;
        pixels[o] = r * by;
        pixels[o + 1] = g * by;
        pixels[o + 2] = b * by;
    }
}
