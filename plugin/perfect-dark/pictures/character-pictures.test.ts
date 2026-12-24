import { describe, expect, it } from 'vitest';
import { zipRare } from '../synthetic-rom.js';
import { plainBody, plainModel } from '../synthetic-model.js';
import { ENEMY_MODELS, PERSON_MODELS } from './character-models.js';
import { characterPictures } from './character-pictures.js';
import { ModelPainter } from './model-painter.js';

const BODY = [250, 40, 40, 255] as const;
const HEAD = [40, 40, 250, 255] as const;

describe('characterPictures', () => {
    it('CHARPICS-01: sets each head on its body’s neck, not where the head’s own file has it', () => {
        const models = [...Object.values(PERSON_MODELS), ...Object.values(ENEMY_MODELS)];
        const files = new Map(
            models.flatMap(({ body, head }) => [
                [body, zipRare(plainBody(BODY))] as const,
                ...(head ? [[head, zipRare(plainModel(HEAD))] as const] : []),
            ]),
        );
        const rom = { bytes: new Uint8Array(0), layout: { textureList: 0, textureData: 0 } };
        const [first] = characterPictures(new ModelPainter(rom, files));
        if (first?.kind !== 'image') throw new Error('no image');
        const { pixels, width } = first;
        const rowsOf = (colour: readonly number[]) =>
            Array.from({ length: width }, (_, y) => y).filter(y =>
                Array.from({ length: width }, (_, x) => (y * width + x) * 4).some(at =>
                    colour.every((v, i) => pixels[at + i] === v),
                ),
            );
        /* the made-up neck is above the body, so a gap shows between them */
        const chin = rowsOf(HEAD).at(-1) ?? Infinity;
        const [collar] = rowsOf(BODY);
        expect(chin).toBeLessThan(width);
        expect(collar).toBeGreaterThan(chin + 2);
    });
});
