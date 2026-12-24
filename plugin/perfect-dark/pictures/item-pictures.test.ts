import { describe, expect, it } from 'vitest';
import {
    load,
    matrix,
    setColours,
    square,
    squareFaces,
    syntheticModel,
    type Command,
} from '../synthetic-model.js';
import { MODEL_FILES } from '../synthetic-defection.js';
import { zipRare } from '../synthetic-rom.js';
import { ITEM_MODELS } from './item-models.js';
import { itemPictures } from './item-pictures.js';
import { ModelPainter } from './model-painter.js';

/* one-texel textures, unpacked 32-bit colours: flags, then format 0, 1 x 1, method 1 */
const packed = (r: number, g: number, b: number) => [0x00, 0x00, 0x10, 0x11, r, g, b, 255];
const bank = (id: number): Command => [0xc0000002, id];

/** A model of one square under a texture; `own`: the one it carries. */
function textured(commands: readonly Command[], own: readonly number[] = []): Uint8Array {
    const both: Command = [0xb6000000, 0x3000];
    return syntheticModel(
        {
            kind: 'position',
            matrix: 0,
            children: [
                {
                    kind: 'prop',
                    vertices: square().map(([x, y, ...rest]) => [x, y * 0.3, ...rest] as const),
                    colours: [[255, 255, 255, 255]],
                    solid: [both, setColours, matrix(0), load(0, 4), ...commands, squareFaces],
                },
            ],
        },
        own.length > 0 ? [{ width: 8, height: 1, format: 4, depth: 1, bytes: own }] : [],
    );
}

/* a made-up ROM: the table of textures, then the textures */
const layout = { textureList: 0, textureData: 64 };

describe('itemPictures', () => {
    it("draws each model in its textures: the ROM's by number, and the one it carries", () => {
        const rom = new Uint8Array(256);
        const list = new DataView(rom.buffer);
        [0, 8, 16].forEach((offset, i) => list.setUint32(i * 8, offset));
        rom.set([...packed(250, 120, 60), ...packed(60, 120, 250)], layout.textureData);
        const carried: Command[] = [
            [0xfd100000, 0x05000030],
            [0xf5880000, 0x00000000],
        ];
        const looks = [
            textured([bank(0)]),
            textured([bank(1)]),
            textured(carried, Array<number>(8).fill(150)),
        ];
        const files = new Map(
            MODEL_FILES.map((name, i) => [name, zipRare(looks[i % 3] ?? new Uint8Array())]),
        );
        const expected = [
            [250, 120, 60, 255],
            [60, 120, 250, 255],
            [150, 150, 150, 255],
        ];
        for (const picture of itemPictures(new ModelPainter({ bytes: rom, layout }, files))) {
            if (picture.kind !== 'image') throw new Error('no image');
            const { id, pixels } = picture;
            const solid = pixels.findIndex((v, i) => i % 4 === 3 && v === 255) - 3;
            const which = MODEL_FILES.indexOf(ITEM_MODELS[id]?.file ?? '') % 3;
            expect([...pixels.subarray(solid, solid + 4)], id).toEqual(expected[which]);
        }
    }, 60_000);

    it('draws a texture that comes with smaller copies half a texel over', () => {
        const drawn = (flags: number) => {
            const rom = new Uint8Array(256);
            new DataView(rom.buffer).setUint32(8, 12);
            /* two texels, black and white */
            const texels = [0, 0, 0, 255, 255, 255, 255, 255];
            rom.set([flags, 0x00, 0x20, 0x11, ...texels], layout.textureData);
            const model = zipRare(textured([[0xc0000002 | (2 << 18), 0]]));
            const [first] = itemPictures(
                new ModelPainter(
                    { bytes: rom, layout },
                    new Map(MODEL_FILES.map(name => [name, model])),
                ),
            );
            if (first?.kind !== 'image') throw new Error('no image');
            return first.pixels.join();
        };
        expect(drawn(0x80)).not.toBe(drawn(0x00));
    }, 60_000);
});
