import { describe, expect, it } from 'vitest';
import { zipRare } from '../synthetic-rom.js';
import {
    decodeTexture,
    hasSmallerCopies,
    packedTexture,
    readOwnTexture,
    texelColour,
} from './textures.js';
import { PD_ROMS } from '../rom-files.js';

const bytes = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], b => parseInt(b, 16));
const texels = (rgba: Uint8Array) =>
    Array.from({ length: rgba.length / 4 }, (_, i) => [...rgba.subarray(i * 4, i * 4 + 4)]);

/*
 * Made-up textures of random bits, and the texels the decompilation's own C
 * (src/game/texdecompress.c, compiled as it is) unpacks each to, in the format's bits. The same C
 * and this code agree on all 616 textures of the ROM packed these ways (2026-12-23).
 */
type Plain = Parameters<typeof texelColour>[0];
const VECTORS: ReadonlyArray<readonly [string, Plain, number, number, string, string]> = [
    [
        'unpacked',
        'rgba16',
        4,
        2,
        '001040212f2d90a69a5bd6d3ac0fa5bec10a98bf3d511a744d84a57716b807ea54a3b22121f91f9ae4aad681',
        '2f2d 90a6 9a5b d6d3 ac0f a5be c10a 98bf',
    ],
    [
        'one code tree',
        'i4',
        16,
        2,
        '00810022282800000002280109280928020205013e7c097edff5fb41113006105db497788214f180079933d25c593b462f7f9c486d2a5b57f8dc52a7',
        '9 e 9 e 9 9 9 6 0 e b 0 e 2 0 0 9 9 b 9 b 9 b 9 1 9 9 9 9 1 9 b',
    ],
    [
        'one code tree, alpha bits after it',
        'ia4',
        16,
        2,
        '00610022010505010205030933885fa2fea99a9c720e77b7da7e3ebe2a9a585affa33904925a04d6c04d7ec475f8a9d52448e041',
        'f c 3 b f b e 5 1 a b f b 1 d a b b 2 f c a b 3 b f 9 5 e e 8 3',
    ],
    [
        'a code tree per channel',
        'ia8',
        8,
        2,
        '005080230305050001020909090101280202090309659730637854c8c807c8bee3141729ef9b04e08c66916ebe01ab87b949beacc720563a5411e557',
        'ba b9 b9 ba 6a bc 1e 88 b7 bd 85 65 7b b7 b0 15',
    ],
    [
        'runs',
        'i4',
        16,
        2,
        '00810024491245950d0d100c365afb2dd07da6dc6278c4cd7f9675fcfff71d710829e2f57bcc55efbef4a5a6f1ee31',
        '9 4 b 5 8 d 1 d 1 4 0 c 6 0 c 6 6 6 6 6 6 6 d d d d d d d d d d',
    ],
    [
        'a colour table',
        'rgba32',
        4,
        2,
        '0000402500b9630abfd25cbbfd1a4d7292c29406ad2f856757d1da5bc8cb86c07e9a779c37ff7efa871699060e3f79fc0c62c428a5d308445441e2cc745689f480',
        '7c2b3abe 14a03569 0 0 92e5dfe8 14a03569 14a03569 0',
    ],
    [
        'a colour table and code tree',
        'ia16',
        4,
        2,
        '0040402600aa5cde54e4d3cca274d460000500a010c421910fe1f2b3e67d9273be01673ec241179f1c4b5133bc2acadc0b022b9c413093755c92a63d',
        '6513 269e 269e 269e a6a3 269e 269e 6513',
    ],
    [
        'a colour table and runs',
        'rgb15',
        4,
        2,
        '0030402701074117b4fb2c601840acc5c5a370b3491808b2fa9e99213e3ac9afa09a790a0de838695e106336bf3dfa9dfa46484e5117334281a0a2feeeb678',
        '1d04 2f69 2f69 5a37 18b8 2f69 2f69 5a37',
    ],
    [
        'differences of kind 0',
        'i4',
        16,
        2,
        '0081002800a0006060a000206500650041250020195fb5837a46313d1c78cedcef5246ff24d15a27b1c9f7ffed5b88554712e7be438856a7151da4ac',
        'c 4 c 7 4 c 4 0 a 7 f f 7 4 e b 8 2 e b 5 5 d 7 b 8 c 9 1 e 5 2',
    ],
    [
        'differences of kind 1',
        'i4',
        16,
        2,
        '00810028206500a505006060a500a0202500a06126300e6768b03cda064d9886e07520d0be1438658e2c66ab07f28ec774a3277e5cc85191a6cf05d3',
        'c 3 c 3 c c c 2 3 e 8 c 5 c c 6 9 b 8 f 8 f b 5 6 7 7 8 8 d 8 2',
    ],
    [
        'differences of kind 2',
        'i4',
        16,
        2,
        '0081002840604120a12040206000406041250061234306a1f1f5cc505edf30c099f6ec31ad702ae4e9b1cd1d96ce6f26fe5ff8ad2049a3fa6e4402f5',
        'd d d 7 d d d 2 d d d 7 c d 1 d d e 6 a 9 a 1 a f a a 2 4 c 7 3',
    ],
    [
        'differences of kind 3',
        'i4',
        16,
        2,
        '00810028604041212505002120212025002121202293b7dda7f44e8ee91a058bb36536b6e17b09e9ec81b0a1da0b47e67376c41489a2c8b5407de6ef',
        'b 2 0 4 9 d f 4 8 d 1 f 3 7 b 0 0 2 5 c 6 5 b 5 d 7 0 c 1 0 d d',
    ],
    [
        'differences of kind 4',
        'i4',
        16,
        2,
        '008100288000a1250120a02041204041200120605d7909725b8c4dfdd9dbf344e0638ee740e9e80be8824ea89fad3f3422386b7970f80f5c687508c0',
        '8 c 9 8 2 f 9 d b 9 c f 4 f 3 7 7 c 3 8 0 9 9 c e 0 7 b 9 1 e 3',
    ],
    [
        'differences of kind 5',
        'i4',
        16,
        2,
        '00810028a02000a12000202000050120250120402fe6ddfa0c4e4df6752b958f76cbba8d7a272ed9124d4f5ce37f9f0bed5a46fbf90ce648ffa90723',
        'c b 1 7 7 5 b e 4 b f a 1 9 1 f 9 6 c e 6 1 5 8 d b b 2 9 0 0 c',
    ],
    [
        'differences of kind 6',
        'i4',
        16,
        2,
        '00810028c04060604060206000650121204021202e91deea57cb5467208a01df0e2b46b57354aa7886509d0605102baf466caac182dc7de3ea26af04',
        '9 8 d f 5 b 9 8 f 0 e c 0 1 d f d 4 e c 1 f 5 4 2 3 1 f 0 9 4 2',
    ],
    [
        'runs of differences',
        'ia8',
        8,
        2,
        '00508029692218449641a6b7133e3f19ff98b4f2995b6e3891341235b6d10cbe015c3a9b8ae583010ca8c0a5e4eb0702',
        '83 44 83 1f 68 b8 1 5f d2 96 23 3 5b fe aa 4f',
    ],
];

describe('decodeTexture', () => {
    it.each(VECTORS)('unpacks %s (%s)', (_, format, width, height, packed, expected) => {
        const texture = decodeTexture(bytes(packed));
        expect([texture.width, texture.height]).toEqual([width, height]);
        expect(texels(texture.rgba)).toEqual(
            expected.split(' ').map(v => [...texelColour(format, parseInt(v, 16))]),
        );
    });

    it('reads an unpacked 4-bit row of odd width to a whole byte', () => {
        /* i4, 3 x 2, unpacked: each row's fourth half-byte is nobody's */
        const { rgba } = decodeTexture(bytes('00803021123f456f'));
        expect(texels(rgba).map(([i]) => i)).toEqual([0x11, 0x22, 0x33, 0x44, 0x55, 0x66]);
    });

    it('unpacks a zlib texture of palette indices, two to a byte in rows of whole bytes', () => {
        /* format 10 (rgba16_ci4), 3 colours, 3 x 2 */
        const head = [0x40, 10, 2, 0xf8, 0x01, 0x07, 0xc1, 0x00, 0x3e, 3, 2];
        const indices = zipRare(new Uint8Array([0x01, 0x20, 0x21, 0x00]));
        const { width, height, rgba } = decodeTexture(new Uint8Array([...head, ...indices]));
        const [red, green, clearBlue] = [
            [255, 0, 0, 255],
            [0, 255, 0, 255],
            [0, 0, 255, 0],
        ];
        expect([width, height]).toEqual([3, 2]);
        expect(texels(rgba)).toEqual([red, green, clearBlue, clearBlue, green, red]);
    });

    it('unpacks a zlib texture of one index a byte, its colours grey and alpha', () => {
        const head = [0x40, 11, 1, 0x80, 0xff, 0x10, 0x20, 2, 1];
        const { rgba } = decodeTexture(
            new Uint8Array([...head, ...zipRare(new Uint8Array([1, 0]))]),
        );
        expect(texels(rgba)).toEqual([
            [0x10, 0x10, 0x10, 0x20],
            [0x80, 0x80, 0x80, 0xff],
        ]);
    });

    it('refuses a texture cut short, of no size, or of no known packing', () => {
        const [first] = VECTORS;
        expect(() => decodeTexture(bytes(first?.[4] ?? '').subarray(0, 10))).toThrow('ends before');
        expect(() => decodeTexture(bytes('0010002000'))).toThrow('a size it cannot');
        expect(() => decodeTexture(bytes('0010101f'))).toThrow('no texture packing');
        const short = zipRare(new Uint8Array([1]));
        expect(() => decodeTexture(new Uint8Array([0x40, 9, 0, 0, 1, 2, 2, ...short]))).toThrow(
            'less than its image',
        );
    });
});

describe('texelColour', () => {
    it.each([
        ['rgba32', 0x11223344, [0x11, 0x22, 0x33, 0x44]],
        ['rgb24', 0x112233, [0x11, 0x22, 0x33, 255]],
        ['rgba16', (31 << 11) | (16 << 6) | (1 << 1), [255, 132, 8, 0]],
        ['rgb15', (31 << 10) | (16 << 5) | 1, [255, 132, 8, 255]],
        ['ia16', 0x8040, [0x80, 0x80, 0x80, 0x40]],
        ['ia8', 0xf3, [255, 255, 255, 0x33]],
        ['ia4', 0b0111, [109, 109, 109, 255]],
        ['i8', 0x90, [0x90, 0x90, 0x90, 0x90]],
        ['i4', 0xa, [0xaa, 0xaa, 0xaa, 0xaa]],
    ] as const)('%s', (format, value, colour) =>
        expect(texelColour(format, value)).toEqual(colour),
    );
});

it('hasSmallerCopies reads the top bit of the first byte', () => {
    expect([0x80, 0xc3, 0x40, 0x03].map(b => hasSmallerCopies(Uint8Array.of(b)))).toEqual([
        true,
        true,
        false,
        false,
    ]);
});

describe('packedTexture', () => {
    it('ROM-01: knows where each release keeps its textures, as the decomp has them', () => {
        /* tools/extract's `textures` and `copyright`: the table fills the 0x6d80 bytes before it */
        const at = (id: string) => {
            const layout = PD_ROMS.get(id);
            return [layout?.textureData, layout?.textureList];
        };
        expect([...PD_ROMS.keys()]).toEqual(['NPDE.1', 'NPDP.0']);
        expect(at('NPDE.1')).toEqual([0x1d65f40, 0x1ffea20 - 0x6d80]);
        expect(at('NPDP.0')).toEqual([0x1d5ca20, 0x1ff5500 - 0x6d80]);
    });

    it.each([...PD_ROMS])(
        "ROM-01: finds a texture in %s between its own offset and the next, under the entry's top byte",
        (_, layout) => {
            const bytes = new Uint8Array(layout.textureList + 64);
            const list = new DataView(bytes.buffer, layout.textureList);
            [0, 4, 4, 9].forEach((offset, i) => list.setUint32(i * 8, 0x5a000000 | offset));
            bytes.set([1, 2, 3, 4, 5, 6, 7, 8, 9], layout.textureData);
            const rom = { bytes, layout };
            expect([...packedTexture(rom, 0)]).toEqual([1, 2, 3, 4]);
            expect([...packedTexture(rom, 2)]).toEqual([5, 6, 7, 8, 9]);
            expect(() => packedTexture(rom, 1)).toThrow('no texture 1');
        },
    );
});

describe('readOwnTexture', () => {
    const own = { at: 8, width: 8, height: 2, paletteAt: null };

    it('swaps back the words of every second row', () => {
        const file = new Uint8Array(24);
        file.set([0, 1, 2, 3, 4, 5, 6, 7, 12, 13, 14, 15, 8, 9, 10, 11], 8);
        const { rgba } = readOwnTexture(file, { ...own, format: 4, depth: 1 });
        expect(texels(rgba).map(([i]) => i)).toEqual(Array.from({ length: 16 }, (_, i) => i));
    });

    it("reads palette indices through the model's own colours", () => {
        const file = new Uint8Array(24);
        file.set([0x10], 8);
        file.set([0xf8, 0x01, 0x00, 0x3f], 16);
        const small = { at: 8, width: 2, height: 1, format: 0, depth: 0 };
        expect(texels(readOwnTexture(file, { ...small, paletteAt: 16 }).rgba)).toEqual([
            [0, 0, 255, 255],
            [255, 0, 0, 255],
        ]);
        expect(() => readOwnTexture(file, { ...small, paletteAt: null })).toThrow('no colours');
    });

    /* one odd-sized row each, then a second whose words are swapped: 3 texels of 4, 8 or 16 bits */
    it.each([
        [0, 2, 'rgba16', 16],
        [3, 0, 'ia4', 4],
        [3, 1, 'ia8', 8],
        [3, 2, 'ia16', 16],
        [4, 0, 'i4', 4],
        [4, 1, 'i8', 8],
    ] as const)('reads format %i at depth %i as %s', (format, depth, name, bits) => {
        const file = new Uint8Array(16);
        const values = [1, 9, 6, 14, 3, 11].map(v =>
            bits === 4 ? v : v * (bits === 8 ? 17 : 4369),
        );
        values.forEach((v, i) => {
            const [x, y] = [i % 3, Math.floor(i / 3)];
            const at = y * 8 + (Math.floor((x * bits) / 8) ^ (y * 4));
            if (bits === 16) file.set([v >> 8, v & 255], at);
            else if (bits === 8) file[at] = v;
            else file[at] = (file[at] ?? 0) | (x % 2 === 0 ? v << 4 : v);
        });
        const image = readOwnTexture(file, {
            at: 0,
            width: 3,
            height: 2,
            format,
            depth,
            paletteAt: null,
        });
        expect(texels(image.rgba)).toEqual(values.map(v => [...texelColour(name, v)]));
    });

    it('reads whole-byte indices, and grey ones, through the palette', () => {
        const file = new Uint8Array(32);
        file.set([1, 0], 0);
        file.set([0x40, 0xff, 0x80, 0x20], 8);
        const small = { at: 0, width: 2, height: 1, paletteAt: 8 };
        const grey = [
            [0x80, 0x80, 0x80, 0x20],
            [0x40, 0x40, 0x40, 0xff],
        ];
        expect(texels(readOwnTexture(file, { ...small, format: 2, depth: 1 }).rgba)).toEqual(grey);
        const coloured = readOwnTexture(file, { ...small, format: 0, depth: 1 });
        expect(texels(coloured.rgba)).toEqual(
            [0x8020, 0x40ff].map(v => [...texelColour('rgba16', v)]),
        );
        file[0] = 0x10;
        expect(texels(readOwnTexture(file, { ...small, format: 2, depth: 0 }).rgba)).toEqual(grey);
    });

    it('refuses one past the end of the file, or in a format the console has not', () => {
        const file = new Uint8Array(16);
        expect(() => readOwnTexture(file, { ...own, format: 4, depth: 1 })).toThrow('runs off');
        expect(() => readOwnTexture(file, { ...own, format: 1, depth: 1 })).toThrow(
            'no texture format',
        );
        expect(() => readOwnTexture(file, { ...own, format: 0, depth: 3 })).toThrow('32-bit');
    });
});
