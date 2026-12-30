import type { AssetOutput } from '@mabelguide/sdk';
import { unzipRare } from '../rom-files.js';
import { guard } from './guard.js';
import { readModel, type Face, type Placement, type Rotation, type TextureRef } from './model.js';
import { renderFaces, type Frame, type Picture } from './render.js';
import {
    decodeTexture,
    hasSmallerCopies,
    packedTexture,
    readOwnTexture,
    type Texture,
    type TextureRom,
} from './textures.js';

/* several times the size the app draws one at, for a sharp screen */
const PICTURE_SIZE = 128;

interface ModelPose {
    pose: Rotation;
    hidden: readonly number[];
    joints?: ReadonlyMap<number, Rotation>;
    base?: Placement;
}

/** One model file, read and posed: what a picture is drawn from. */
export interface PosedModel {
    name: string;
    faces: readonly Face[];
    headspot: Placement | null;
    /** the file itself, for the textures it carries */
    file: Uint8Array;
}

/** Reads and draws model files, reading a texture of the ROM the first time a model needs it. */
export class ModelPainter {
    private readonly textures = new Map<number, Texture>();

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

    read(name: string, { hidden, ...view }: ModelPose): PosedModel {
        const packed = this.files.get(name);
        guard(packed !== undefined, `no model ${name} in the ROM`);
        const file = unzipRare(packed);
        const { faces, headspot } = readModel(file, {
            ...view,
            hiddenParts: hidden,
            hasSmallerCopies: id => hasSmallerCopies(packedTexture(this.rom, id)),
        });
        return { name, file, faces, headspot };
    }

    /** The models in one picture: all of them, or what `frame` shows. */
    draw(models: readonly PosedModel[], frame?: Frame): Picture {
        const fileOf = new Map(
            models.flatMap(m => m.faces.map(f => [f.material.texture, m.file] as const)),
        );
        const own = new Map<TextureRef, Texture>();
        const textureOf = (face: Face): Texture | null => {
            const ref = face.material.texture;
            if (ref === null) return null;
            if (ref.from === 'bank') return this.bankTexture(ref.id);
            const file = fileOf.get(ref);
            guard(file !== undefined, 'a texture belongs to no model');
            const texture = own.get(ref) ?? readOwnTexture(file, ref.config);
            own.set(ref, texture);
            return texture;
        };
        const picture = renderFaces(
            models.flatMap(m => m.faces),
            textureOf,
            PICTURE_SIZE,
            frame,
        );
        guard(picture !== null, `the model ${models.map(m => m.name).join(' and ')} draws nothing`);
        return picture;
    }
}

/** A picture as the asset the app loads by its id: an icon, or a live actor's token. */
export const pictureOutput = (
    id: string,
    purpose: 'icon' | 'actor',
    { size, rgba }: Picture,
): AssetOutput => ({
    kind: 'image',
    id,
    purpose,
    width: size,
    height: size,
    pixels: rgba,
    encoding: { format: 'webp', lossless: true },
});
