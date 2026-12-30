import type { AssetOutput } from '@mabelguide/sdk';
import { ITEM_MODELS, poseOf, type ItemModel } from './item-models.js';
import { pictureOutput, type ModelPainter } from './model-painter.js';
import type { Picture } from './render.js';

/** A picture per item in ITEM_MODELS, named by the item's id, as the Items tab looks it up. */
export function itemPictures(painter: ModelPainter): AssetOutput[] {
    /* several items share a model, and its picture */
    const pictures = new Map<ItemModel, Picture>();
    return Object.entries(ITEM_MODELS).map(([id, model]) => {
        const picture =
            pictures.get(model) ??
            painter.draw([
                painter.read(model.file, { pose: poseOf(model), hidden: model.hidden ?? [] }),
            ]);
        pictures.set(model, picture);
        return pictureOutput(id, 'icon', picture);
    });
}
