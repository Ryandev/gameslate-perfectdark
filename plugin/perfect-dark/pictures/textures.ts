/*! Derived from the Perfect Dark decompilation's src/game/texdecompress.c
 * (https://github.com/fgsfdsfgs/perfect_dark, MIT, Copyright (c) 2022 Ryan Dwyer) */
import { guard } from './guard.js';
import type { OwnTexture } from './model.js';
import { unzipRare, type PdRomLayout } from '../rom-files.js';

/*
 * The game's texture bank (NTSC final): each texture is one image, or several sizes of one, packed
 * with zlib or one of eight schemes of Rare's own. Only the first, full-size image is read.
 */

/** An image as RGBA bytes. */
export interface Texture {
    width: number;
    height: number;
    rgba: Uint8Array;
}

/** The decomp's TEXFORMAT_*, by number. */
export const TEXTURE_FORMATS = [
    'rgba32',
    'rgba16',
    'rgb24',
    'rgb15',
    'ia16',
    'ia8',
    'ia4',
    'i8',
    'i4',
    'rgba16_ci8',
    'rgba16_ci4',
    'ia16_ci8',
    'ia16_ci4',
] as const;
export type TextureFormat = (typeof TEXTURE_FORMATS)[number];
type PlainFormat = Exclude<TextureFormat, `${string}_ci${number}`>;

/* g_TexFormatNumChannels, g_TexFormatHas1BitAlpha, g_TexFormatChannelSizes, g_TexFormatBitsPerPixel */
const PLAIN: Record<
    PlainFormat,
    { channels: number; bitAlpha: boolean; levels: number; bits: number }
> = {
    rgba32: { channels: 4, bitAlpha: false, levels: 256, bits: 32 },
    rgba16: { channels: 3, bitAlpha: true, levels: 32, bits: 16 },
    rgb24: { channels: 3, bitAlpha: false, levels: 256, bits: 24 },
    rgb15: { channels: 3, bitAlpha: false, levels: 32, bits: 15 },
    ia16: { channels: 2, bitAlpha: false, levels: 256, bits: 16 },
    ia8: { channels: 2, bitAlpha: false, levels: 16, bits: 8 },
    ia4: { channels: 1, bitAlpha: true, levels: 8, bits: 4 },
    i8: { channels: 1, bitAlpha: false, levels: 256, bits: 8 },
    i4: { channels: 1, bitAlpha: false, levels: 16, bits: 4 },
};

const isPlain = (format: TextureFormat): format is PlainFormat => format in PLAIN;

/* an entry of the textures table: a texture's offset in the segment is the low 24 bits, and it
 * ends where the next one starts */
const LIST_ENTRY_BYTES = 8;
/* the header byte: zlib or not; how many sizes follow doesn't matter to the first one */
const ZLIB_FLAG = 0x40;
const SMALLER_COPIES_FLAG = 0x80;
const MAX_TEXELS = 0x2000;
/* how a non-zlib image is packed (TEXCOMPMETHOD_*) */
const METHOD = {
    huffman: 2,
    huffmanPerChannel: 3,
    rle: 4,
    lookup: 5,
    huffmanLookup: 6,
    rleLookup: 7,
    huffmanBlur: 8,
    rleBlur: 9,
} as const;

/** Bits off a byte string, high bit first. */
export class BitReader {
    private at = 0;
    constructor(private readonly bytes: Uint8Array) {}

    read(count: number): number {
        let value = 0;
        let wanted = count;
        while (wanted > 0) {
            const byte = this.bytes[this.at >> 3];
            guard(byte !== undefined, 'a texture ends before its image does');
            const left = 8 - (this.at & 7);
            const taken = left < wanted ? left : wanted;
            /* times, not shifted: 32 bits stay above nought */
            value = value * (1 << taken) + ((byte >> (left - taken)) & ((1 << taken) - 1));
            this.at += taken;
            wanted -= taken;
        }
        return value;
    }

    /** The bytes from here on; the reader stands on a byte's edge. */
    rest(): Uint8Array {
        return this.bytes.subarray((this.at + 7) >> 3);
    }
}

const EMPTY = 9999;
const LEAF = 10_000;

/* the two rarest live entries, picked and ordered as the packer picks them: which of two equals
 * comes first decides the codes */
function rarestTwo(counts: Uint16Array): readonly [number, number] | null {
    let [min1, min2, index1, index2] = [EMPTY, EMPTY, -1, -1];
    for (let i = 0; i < counts.length; i++) {
        const n = counts[i] ?? 0;
        if (n < min1 && min2 >= min1) {
            [min2, index2] = [n, i];
        } else if (n < min1) {
            [min1, index1] = [n, i];
        } else if (n < min2) {
            [min2, index2] = [n, i];
        }
    }
    return min1 === EMPTY || min2 === EMPTY ? null : [index1, index2];
}

/* texInflateHuffman: the tree is rebuilt from a count per value, then walked a bit at a time */
function huffman(bits: BitReader, length: number, levels: number): Uint16Array {
    const counts = Uint16Array.from({ length: levels }, () => bits.read(8));
    const zero = new Int16Array(levels).fill(-1);
    const one = new Int16Array(levels).fill(-1);
    const unused = (i: number) => (zero[i] ?? 0) < 0 && (one[i] ?? 0) < 0;
    let root = 0;
    for (let pair = rarestTwo(counts); pair; pair = rarestTwo(counts)) {
        const [a, b] = pair;
        const sum = Math.max(1, (counts[a] ?? 0) + (counts[b] ?? 0));
        counts[a] = EMPTY;
        counts[b] = EMPTY;
        const leaf = unused(a) ? a : unused(b) ? b : null;
        if (leaf !== null) {
            const other = leaf === a ? b : a;
            root = leaf;
            zero[leaf] = leaf + LEAF;
            one[leaf] = unused(other) ? other + LEAF : other;
        } else {
            root = 0;
            while (!unused(root) || (counts[root] ?? EMPTY) < EMPTY) {
                root++;
                guard(root < levels, 'a texture code tree has no room');
            }
            zero[root] = a;
            one[root] = b;
        }
        counts[root] = sum;
    }
    const out = new Uint16Array(length);
    for (let i = 0; i < length; i++) {
        let node = root;
        while (node < LEAF) {
            node = (bits.read(1) ? one : zero)[node] ?? -1;
            guard(node >= 0, 'a texture code leads nowhere');
        }
        out[i] = node - LEAF;
    }
    return out;
}

/* texInflateRle: literals and runs copied from what's already out; a literal follows every run */
function runs(bits: BitReader, length: number): Uint16Array {
    const backBits = bits.read(3);
    const runBits = bits.read(3);
    const blockBits = bits.read(4);
    const shortest = Math.ceil((backBits + runBits + blockBits + 1) / (blockBits + 1));
    const out = new Uint16Array(length);
    let done = 0;
    while (done < length) {
        if (bits.read(1) === 1) {
            const back = bits.read(backBits) + 1;
            const count = bits.read(runBits) + shortest;
            guard(back <= done, 'a texture run starts before the image');
            for (let i = 0; i < count; i++, done++) out[done] = out[done - back] ?? 0;
        }
        out[done++] = bits.read(blockBits);
    }
    return out;
}

/* texBlur: each value was stored as its difference from a guess made of its neighbours */
function undoDifference(
    values: Uint16Array,
    { width, method, levels }: { width: number; method: number; levels: number },
): void {
    for (let i = 0; i < values.length; i++) {
        const hasLeft = i % width > 0;
        const left = hasLeft ? (values[i - 1] ?? 0) : 0;
        const above = i >= width ? (values[i - width] ?? 0) : 0;
        const corner = hasLeft && i >= width ? (values[i - width - 1] ?? 0) : 0;
        const guess = [
            left,
            above,
            corner,
            left + above - corner,
            Math.trunc((above - corner) / 2) + left,
            Math.trunc((left - corner) / 2) + above,
            Math.trunc((left + above) / 2),
        ][method];
        guard(guess !== undefined, `no texture difference method ${method}`);
        values[i] = ((values[i] ?? 0) + levels * 2 + guess) % levels;
    }
}

/* texChannelsToPixels: every red, then every green… into one number per texel, as the format lays
 * its bits out */
function joinChannels(
    { values, alpha }: { values: Uint16Array; alpha: Uint8Array | null },
    texels: number,
    format: PlainFormat,
): Uint32Array {
    const { channels, levels } = PLAIN[format];
    return Uint32Array.from({ length: texels }, (_, i) => {
        let value = 0;
        for (let c = 0; c < channels; c++) value = value * levels + (values[i + c * texels] ?? 0);
        return alpha ? value * 2 + (alpha[i] ?? 0) : value;
    });
}

function readChannels(
    bits: BitReader,
    { format, width, texels }: { format: PlainFormat; width: number; texels: number },
    method: number,
): Uint32Array {
    const { channels, bitAlpha, levels } = PLAIN[format];
    const blurred = method === METHOD.huffmanBlur || method === METHOD.rleBlur;
    const difference = blurred ? bits.read(3) : 0;
    const values = new Uint16Array(channels * texels);
    if (method === METHOD.huffmanPerChannel) {
        for (let c = 0; c < channels; c++) values.set(huffman(bits, texels, levels), c * texels);
    } else {
        const packed = method === METHOD.rle || method === METHOD.rleBlur ? runs : huffman;
        values.set(packed(bits, values.length, levels));
    }
    if (blurred) undoDifference(values, { width, method: difference, levels });
    const alpha = bitAlpha ? Uint8Array.from({ length: texels }, () => bits.read(1)) : null;
    return joinChannels({ values, alpha }, texels, format);
}

function readLookup(
    bits: BitReader,
    { format, texels }: { format: PlainFormat; texels: number },
    method: number,
): Uint32Array {
    const colours = Array.from({ length: bits.read(11) }, () => bits.read(PLAIN[format].bits));
    const indexBits = Math.ceil(Math.log2(Math.max(1, colours.length)));
    const indices =
        method === METHOD.huffmanLookup
            ? huffman(bits, texels, colours.length)
            : method === METHOD.rleLookup
              ? runs(bits, texels)
              : Array.from({ length: texels }, () => bits.read(indexBits));
    return Uint32Array.from(indices, i => colours[i] ?? 0);
}

/* a 4-bit row of odd width is read to a whole byte */
function readRaw(bits: BitReader, format: PlainFormat, width: number, height: number): Uint32Array {
    const { bits: size } = PLAIN[format];
    const out = new Uint32Array(width * height);
    for (let i = 0; i < out.length; i++) {
        out[i] = bits.read(size);
        if (size === 4 && width % 2 === 1 && i % width === width - 1) bits.read(size);
    }
    return out;
}

const five = (v: number) => ((v & 31) << 3) | ((v & 31) >> 2);

type Rgba = readonly [number, number, number, number];
const grey = (i: number, a: number): Rgba => [i, i, i, a];

/** One texel, from its bits as the format lays them out. An intensity is its own alpha, as the
 * console reads one. */
export function texelColour(format: PlainFormat, v: number): Rgba {
    switch (format) {
        case 'rgba32':
            return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
        case 'rgb24':
            return [(v >>> 16) & 255, (v >>> 8) & 255, v & 255, 255];
        case 'rgba16':
            return [five(v >> 11), five(v >> 6), five(v >> 1), v & 1 ? 255 : 0];
        case 'rgb15':
            return [five(v >> 10), five(v >> 5), five(v), 255];
        case 'ia16':
            return grey((v >> 8) & 255, v & 255);
        case 'ia8':
            return grey(((v >> 4) & 15) * 17, (v & 15) * 17);
        case 'ia4':
            return grey(Math.round((((v >> 1) & 7) * 255) / 7), v & 1 ? 255 : 0);
        case 'i8':
            return grey(v & 255, v & 255);
        case 'i4':
            return grey((v & 15) * 17, (v & 15) * 17);
    }
}

function paint(width: number, height: number, colourAt: (i: number) => Rgba): Texture {
    const rgba = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) rgba.set(colourAt(i), i * 4);
    return { width, height, rgba };
}

const paletteFormat = (format: TextureFormat): 'rgba16' | 'ia16' =>
    format.startsWith('ia16') ? 'ia16' : 'rgba16';

function readZlib(bits: BitReader): Texture {
    const format = TEXTURE_FORMATS[bits.read(8)];
    guard(format !== undefined && !isPlain(format), 'a zlib texture has no palette format');
    const colours = Array.from({ length: bits.read(8) + 1 }, () => 0).map(() => bits.read(16));
    const width = bits.read(8);
    const height = bits.read(8);
    guard(width * height > 0 && width * height <= MAX_TEXELS, 'a texture has a size it cannot');
    const packed = unzipRare(bits.rest());
    const nibbles = format.endsWith('ci4');
    const rowBytes = nibbles ? Math.ceil(width / 2) : width;
    guard(packed.length >= rowBytes * height, 'a texture unpacks to less than its image');
    return paint(width, height, i => {
        const x = i % width;
        const row = Math.floor(i / width) * rowBytes;
        const byte = packed[row + (nibbles ? x >> 1 : x)] ?? 0;
        const index = !nibbles ? byte : x % 2 === 0 ? byte >> 4 : byte & 15;
        return texelColour(paletteFormat(format), colours[index] ?? 0);
    });
}

function readPacked(bits: BitReader): Texture {
    const format = TEXTURE_FORMATS[bits.read(4)];
    guard(format !== undefined && isPlain(format), 'a packed texture has a palette format');
    const width = bits.read(8);
    const height = bits.read(8);
    const texels = width * height;
    guard(texels > 0 && texels <= MAX_TEXELS, 'a texture has a size it cannot');
    const method = bits.read(4);
    guard(method <= METHOD.rleBlur, `no texture packing ${method}`);
    const image = { format, width, texels };
    const isLookup =
        method === METHOD.lookup || method === METHOD.huffmanLookup || method === METHOD.rleLookup;
    const values =
        method < METHOD.huffman
            ? readRaw(bits, format, width, height)
            : isLookup
              ? readLookup(bits, image, method)
              : readChannels(bits, image, method);
    return paint(width, height, i => texelColour(format, values[i] ?? 0));
}

/** A texture's packed bytes, unpacked to its full-size image. */
export function decodeTexture(packed: Uint8Array): Texture {
    const bits = new BitReader(packed);
    return (bits.read(8) & ZLIB_FLAG) !== 0 ? readZlib(bits) : readPacked(bits);
}

/** Whether a packed texture has its smaller copies stored after it. */
export const hasSmallerCopies = (packed: Uint8Array): boolean =>
    ((packed[0] ?? 0) & SMALLER_COPIES_FLAG) !== 0;

/** A ROM's bytes, and where its textures and their table are. */
export interface TextureRom {
    bytes: Uint8Array;
    layout: Pick<PdRomLayout, 'textureData' | 'textureList'>;
}

/** Texture number `id`'s packed bytes in the ROM. */
export function packedTexture({ bytes: rom, layout }: TextureRom, id: number): Uint8Array {
    const list = new DataView(rom.buffer, rom.byteOffset, rom.byteLength);
    const offset = (n: number) =>
        list.getUint32(layout.textureList + n * LIST_ENTRY_BYTES) & 0xffffff;
    const [start, end] = [offset(id), offset(id + 1)];
    guard(end > start, `no texture ${id} in the ROM`);
    return rom.subarray(layout.textureData + start, layout.textureData + end);
}

/* G_IM_FMT_* and G_IM_SIZ_* as a texture a model carries states them (texConfigToFormat) */
const OWN_FORMATS: Record<string, TextureFormat> = {
    '0:0': 'rgba16_ci4',
    '0:1': 'rgba16_ci8',
    '0:2': 'rgba16',
    '0:3': 'rgba32',
    '2:0': 'ia16_ci4',
    '2:1': 'ia16_ci8',
    '3:0': 'ia4',
    '3:1': 'ia8',
    '3:2': 'ia16',
    '4:0': 'i4',
    '4:1': 'i8',
};

/** The full-size image of a texture the model file carries, stored as the console draws it: rows
 * on 8-byte edges, and the two words of each pair in every second row swapped. */
export function readOwnTexture(file: Uint8Array, own: OwnTexture): Texture {
    const format = OWN_FORMATS[`${own.format}:${own.depth}`];
    guard(format !== undefined, `no texture format ${own.format} at depth ${own.depth}`);
    guard(format !== 'rgba32', 'a model carries a 32-bit texture, whose words lie otherwise');
    const palette = isPlain(format) ? null : own.paletteAt;
    guard(isPlain(format) || palette !== null, 'a model texture has no colours');
    const bits = isPlain(format) ? PLAIN[format].bits : format.endsWith('ci4') ? 4 : 8;
    const rowBytes = Math.ceil((own.width * bits) / 64) * 8;
    guard(
        own.width > 0 && own.at + rowBytes * own.height <= file.length,
        'a model texture runs off the file',
    );
    const wordAt = (at: number) => ((file[at] ?? 0) << 8) | (file[at + 1] ?? 0);
    return paint(own.width, own.height, i => {
        const [x, y] = [i % own.width, Math.floor(i / own.width)];
        const at = own.at + y * rowBytes + (Math.floor((x * bits) / 8) ^ (y % 2 === 1 ? 4 : 0));
        const byte = file[at] ?? 0;
        const value =
            bits === 16 ? wordAt(at) : bits === 8 ? byte : x % 2 === 0 ? byte >> 4 : byte & 15;
        return isPlain(format)
            ? texelColour(format, value)
            : texelColour(paletteFormat(format), wordAt((palette ?? 0) + value * 2));
    });
}
