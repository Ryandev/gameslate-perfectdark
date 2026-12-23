import type { AssetOutput } from '@gameslate/sdk';
import { unzipRare } from '../rom-files.js';
import { guard } from './guard.js';
import { ITEM_MODELS, poseOf, type ItemModel } from './item-models.js';
import { readModelFaces, type TextureRef } from './model.js';
import { renderFaces, type Picture } from './render.js';
import {
    decodeTexture,
    hasSmallerCopies,
    packedTexture,
    readOwnTexture,
    type Texture,
    type TextureRom,
} from './textures.js';

/* several times the size the Items tab draws one at, for a sharp screen */
const PICTURE_SIZE = 128;

/** Draws each item's model once, reading a texture the first time a model needs it. */
class ItemPainter {
    private readonly textures = new Map<number, Texture>();
    private readonly pictures = new Map<ItemModel, Picture>();

    constructor(
        private readonly rom: TextureRom,
        private readonly files: ReadonlyMap<string, Uint8Array>,
    ) {}

    private bankTexture(id: number): Texture {
        const known = this.textures.get(id);
        if (known) return known;
        const texture = decodeTexture(packedTexture(this.rom, id));
        this.textures.set(id, texture);
        return texture;
    }

    private draw(model: ItemModel): Picture {
        const packed = this.files.get(model.file);
        guard(packed !== undefined, `no model ${model.file} in the ROM`);
        const file = unzipRare(packed);
        const faces = readModelFaces(file, {
            pose: poseOf(model),
            hiddenParts: model.hidden ?? [],
            hasSmallerCopies: id => hasSmallerCopies(packedTexture(this.rom, id)),
        });
        const own = new Map<TextureRef, Texture>();
        const textureOf = (ref: TextureRef): Texture => {
            if (ref.from === 'bank') return this.bankTexture(ref.id);
            const texture = own.get(ref) ?? readOwnTexture(file, ref.config);
            own.set(ref, texture);
            return texture;
        };
        const picture = renderFaces(
            faces,
            ({ material }) => material.texture && textureOf(material.texture),
            PICTURE_SIZE,
        );
        guard(picture !== null, `the model ${model.file} draws nothing`);
        return picture;
    }

    paint(model: ItemModel): Picture {
        const picture = this.pictures.get(model) ?? this.draw(model);
        this.pictures.set(model, picture);
        return picture;
    }
}

/** A picture per item in ITEM_MODELS, named by the item's id, as the Items tab looks it up. */
export function itemPictures(
    rom: TextureRom,
    files: ReadonlyMap<string, Uint8Array>,
): AssetOutput[] {
    const painter = new ItemPainter(rom, files);
    return Object.entries(ITEM_MODELS).map(([id, model]) => {
        const { size, rgba } = painter.paint(model);
        return {
            kind: 'image',
            id,
            purpose: 'icon',
            width: size,
            height: size,
            pixels: rgba,
            encoding: { format: 'webp', lossless: true },
        };
    });
}
