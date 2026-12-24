import type { Corner, Face, Wrap } from './model.js';
import type { Texture } from './textures.js';

/*
 * Draws a model's faces into a square picture on nothing, seen straight on (no perspective): a
 * depth-buffered rasteriser, drawn at twice the size and averaged down for smooth edges.
 */

export interface Picture {
    size: number;
    rgba: Uint8Array;
}

const SAMPLES = 2;
/* clear space round the item, of the picture's size */
const MARGIN = 0.03;
/* how much nearer a surface has to be to hide a decal lying on it, of the item's size */
const DECAL_REACH = 0.01;

interface Canvas {
    size: number;
    /** colour times alpha, and alpha, per sample */
    ink: Float32Array;
    depth: Float32Array;
    decalReach: number;
}

function texel(wrap: Wrap, at: number, size: number): number {
    if (wrap === 'clamp') return Math.min(size - 1, Math.max(0, at));
    const turn = wrap === 'mirror' ? size * 2 : size;
    const i = ((at % turn) + turn) % turn;
    return i < size ? i : turn - 1 - i;
}

/* the four texels round a point, blended; written to `out` as 0 to 1 */
function sample(
    { width, height, rgba }: Texture,
    { wrapS, wrapT }: { wrapS: Wrap; wrapT: Wrap },
    s: number,
    t: number,
    out: Float32Array,
): void {
    const s0 = Math.floor(s);
    const t0 = Math.floor(t);
    const fs = s - s0;
    const ft = t - t0;
    const x0 = texel(wrapS, s0, width);
    const x1 = texel(wrapS, s0 + 1, width);
    const y0 = texel(wrapT, t0, height) * width;
    const y1 = texel(wrapT, t0 + 1, height) * width;
    for (let c = 0; c < 4; c++) {
        const top = (rgba[(y0 + x0) * 4 + c] ?? 0) * (1 - fs) + (rgba[(y0 + x1) * 4 + c] ?? 0) * fs;
        const low = (rgba[(y1 + x0) * 4 + c] ?? 0) * (1 - fs) + (rgba[(y1 + x1) * 4 + c] ?? 0) * fs;
        out[c] = (top * (1 - ft) + low * ft) / 255;
    }
}

/* a face's value at any pixel, as a slope across and a slope down: cheaper than weighing its three
 * corners again at each one, which counts in the sandbox's slow interpreter */
interface Slope {
    start: number;
    across: number;
    down: number;
}

function slopeOf([a, b, c]: Face['corners'], area: number, key: keyof Corner): Slope {
    const across = ((b[key] - a[key]) * (c.y - a.y) - (c[key] - a[key]) * (b.y - a.y)) / area;
    const down = ((c[key] - a[key]) * (b.x - a.x) - (b[key] - a[key]) * (c.x - a.x)) / area;
    return { across, down, start: a[key] - across * a.x - down * a.y };
}

/* where the row at height y runs through the face, left to right; empty when it misses */
function span(corners: Face['corners'], y: number): { from: number; to: number } {
    let [from, to] = [Infinity, -Infinity];
    for (let i = 0; i < 3; i++) {
        const p = corners[i] ?? corners[0];
        const q = corners[(i + 1) % 3] ?? corners[0];
        if (p.y === q.y || y < Math.min(p.y, q.y) || y > Math.max(p.y, q.y)) continue;
        const x = p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x);
        from = Math.min(from, x);
        to = Math.max(to, x);
    }
    return { from, to };
}

function drawFace(canvas: Canvas, face: Face, texture: Texture | null): void {
    const { size, ink, depth } = canvas;
    const { material, corners } = face;
    const [a, b, c] = corners;
    const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    /* y runs down the picture, so a face turned to the viewer winds the other way */
    if (area === 0 || (material.cullBack && area > 0)) return;
    const slope = (key: keyof Corner) => slopeOf(corners, area, key);
    const [zs, ss, ts, as] = [slope('z'), slope('s'), slope('t'), slope('a')];
    const shades = [slope('r'), slope('g'), slope('b')];
    const reach = material.decal ? canvas.decalReach : 0;
    const colour = new Float32Array(4).fill(1);
    const lastRow = Math.min(size - 1, Math.floor(Math.max(a.y, b.y, c.y) - 0.5));
    for (let row = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y) - 0.5)); row <= lastRow; row++) {
        const y = row + 0.5;
        const { from, to } = span(corners, y);
        const last = Math.min(size - 1, Math.floor(to - 0.5));
        for (let column = Math.max(0, Math.ceil(from - 0.5)); column <= last; column++) {
            const x = column + 0.5;
            const at = row * size + column;
            const z = zs.start + zs.across * x + zs.down * y;
            if (z + reach <= (depth[at] ?? 0)) continue;
            if (texture) {
                const s = ss.start + ss.across * x + ss.down * y;
                const t = ts.start + ts.across * x + ts.down * y;
                sample(texture, material, s, t, colour);
            }
            const shadeAlpha = as.start + as.across * x + as.down * y;
            const alpha = material.blend ? (colour[3] ?? 0) * shadeAlpha : 1;
            const out = at * 4;
            for (let i = 0; i < 3; i++) {
                const shade = shades[i] ?? zs;
                const light = shade.start + shade.across * x + shade.down * y;
                ink[out + i] = (colour[i] ?? 0) * light * alpha + (ink[out + i] ?? 0) * (1 - alpha);
            }
            ink[out + 3] = alpha + (ink[out + 3] ?? 0) * (1 - alpha);
            if (material.writesDepth) depth[at] = z;
        }
    }
}

/** What of the model the picture shows, in its own units: a square, by its middle. */
export interface Frame {
    x: number;
    y: number;
    extent: number;
}

export function extentOf(faces: readonly Face[]) {
    let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const { corners } of faces) {
        for (const c of corners) {
            [left, right] = [Math.min(left, c.x), Math.max(right, c.x)];
            [low, high] = [Math.min(low, c.y), Math.max(high, c.y)];
        }
    }
    return { left, right, low, high };
}

/* all of the model */
function wholeOf(faces: readonly Face[]): Frame {
    const { left, right, low, high } = extentOf(faces);
    return {
        x: (left + right) / 2,
        y: (low + high) / 2,
        extent: Math.max(right - left, high - low),
    };
}

/* the frame moved and scaled to fill the canvas, y down; what is outside it falls off the edge */
function fit(
    faces: readonly Face[],
    size: number,
    frame: Frame,
): { faces: Face[]; extent: number } {
    const scale = (size * (1 - 2 * MARGIN)) / frame.extent;
    const moved = (c: Corner): Corner => ({
        ...c,
        x: size / 2 + (c.x - frame.x) * scale,
        y: size / 2 - (c.y - frame.y) * scale,
        z: c.z * scale,
    });
    return {
        extent: frame.extent * scale,
        faces: faces.map(f => ({
            ...f,
            corners: [moved(f.corners[0]), moved(f.corners[1]), moved(f.corners[2])],
        })),
    };
}

function averageDown({ size, ink }: Canvas): Picture {
    const small = size / SAMPLES;
    const rgba = new Uint8Array(small * small * 4);
    for (let y = 0; y < small; y++) {
        for (let x = 0; x < small; x++) {
            const sum = [0, 0, 0, 0];
            for (let i = 0; i < SAMPLES * SAMPLES; i++) {
                const row = y * SAMPLES + Math.floor(i / SAMPLES);
                const at = (row * size + x * SAMPLES + (i % SAMPLES)) * 4;
                for (let c = 0; c < 4; c++) sum[c] = (sum[c] ?? 0) + (ink[at + c] ?? 0);
            }
            const alpha = sum[3] ?? 0;
            if (alpha === 0) continue;
            const out = (y * small + x) * 4;
            for (let c = 0; c < 3; c++)
                rgba[out + c] = Math.min(255, Math.round(((sum[c] ?? 0) / alpha) * 255));
            rgba[out + 3] = Math.round((alpha / (SAMPLES * SAMPLES)) * 255);
        }
    }
    return { size: small, rgba };
}

/* the brightness (0 to 1) a picture is lifted to: the game shows its near-black guns large on a lit
 * blue panel, and as they are they'd be lost small on the app's navy */
const LEAST_BRIGHTNESS = 0.24;
const STRONGEST_LIFT = 0.45;

/** Lightens a dark picture's midtones until it can be made out; others stay as drawn. */
export function liftDark({ rgba }: Picture): void {
    let light = 0;
    let cover = 0;
    for (let i = 0; i < rgba.length; i += 4) {
        const alpha = rgba[i + 3] ?? 0;
        light += (((rgba[i] ?? 0) + (rgba[i + 1] ?? 0) + (rgba[i + 2] ?? 0)) / 765) * alpha;
        cover += alpha;
    }
    const mean = light / cover;
    if (!(mean > 0) || mean >= LEAST_BRIGHTNESS) return;
    const power = Math.max(STRONGEST_LIFT, Math.log(LEAST_BRIGHTNESS) / Math.log(mean));
    for (let i = 0; i < rgba.length; i++)
        if (i % 4 !== 3) rgba[i] = Math.round(((rgba[i] ?? 0) / 255) ** power * 255);
}

/** The faces as a `size` × `size` picture, filling it or cut to `frame`; null when nothing shows. */
export function renderFaces(
    faces: readonly Face[],
    textureOf: (face: Face) => Texture | null,
    size: number,
    frame: Frame = wholeOf(faces),
): Picture | null {
    if (faces.length === 0) return null;
    const samples = size * SAMPLES;
    const placed = fit(faces, samples, frame);
    if (!(placed.extent > 0 && Number.isFinite(placed.extent))) return null;
    const canvas: Canvas = {
        size: samples,
        ink: new Float32Array(samples * samples * 4),
        depth: new Float32Array(samples * samples).fill(-Infinity),
        decalReach: placed.extent * DECAL_REACH,
    };
    for (const face of placed.faces) drawFace(canvas, face, textureOf(face));
    const picture = averageDown(canvas);
    if (!picture.rgba.some(v => v > 0)) return null;
    liftDark(picture);
    return picture;
}
