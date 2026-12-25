import type { Wrap } from '../../pictures/model.js';
import type { Texture } from '../../pictures/textures.js';

function halved({ width, height, rgba }: Texture): Texture {
    const [w, h] = [Math.max(1, width >> 1), Math.max(1, height >> 1)];
    const out = new Uint8Array(w * h * 4);
    const [right, down] = [width > 1 ? 4 : 0, height > 1 ? width * 4 : 0];
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const from = ((height > 1 ? y * 2 : y) * width + (width > 1 ? x * 2 : x)) * 4;
            for (let c = from; c < from + 4; c++)
                out[(y * w + x) * 4 + c - from] =
                    ((rgba[c] ?? 0) +
                        (rgba[c + right] ?? 0) +
                        (rgba[c + down] ?? 0) +
                        (rgba[c + right + down] ?? 0) +
                        2) >>
                    2;
        }
    return { width: w, height: h, rgba: out };
}

/** A texture and its halves, each made from the one before when first asked for. */
export class TextureSizes {
    private readonly halves: Texture[] = [];
    constructor(readonly whole: Texture) {}

    /** The size of which about one texel is a pixel, given how many of the whole's are. */
    forTexelsAPixel(texels: number): Texture {
        const wanted = Math.round(Math.log2(Math.max(1, texels)));
        let size = this.whole;
        for (let i = 0; i < wanted && size.width * size.height > 1; i++)
            size = this.halves[i] ??= halved(size);
        return size;
    }
}

/** The texel at a place along a texture's side, as its wrapping has it. */
export function texelAt(wrap: Wrap, at: number, size: number): number {
    if (wrap === 'clamp') return at < 0 ? 0 : at >= size ? size - 1 : Math.floor(at);
    const turn = wrap === 'mirror' ? size * 2 : size;
    const i = Math.floor(at - Math.floor(at / turn) * turn);
    return i < size ? i : turn - 1 - i;
}
