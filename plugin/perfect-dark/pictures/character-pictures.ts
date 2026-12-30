import { actorLabelToSlug, type AssetOutput } from '@mabelguide/sdk';
import {
    ENEMY_MODELS,
    NAMED_ACTORS,
    PERSON_MODELS,
    type CharacterModel,
} from './character-models.js';
import { enemyEntryId, personEntryId } from '../manual.js';
import { guard } from './guard.js';
import { pictureOutput, type ModelPainter } from './model-painter.js';
import type { Face, Rotation } from './model.js';
import { extentOf, type Frame, type Picture } from './render.js';

/*
 * A head-and-shoulders picture of each person and enemy, as a round token on the Map is too small
 * for a whole figure. The models rest with arms and legs held straight out; they are let down.
 */

/* the head's parts the game hides, or shows for a blink (body0f02ce8c, chr.c): sunglasses, closed
 * eyes and the head-up display's eyepiece */
const HEAD_HIDDEN = [0x00, 0x03, 0x04];
/* joints of the people's skeleton (g_SkelChr), on the model's left and its right */
const SHOULDERS = { left: 3, right: 4 };
const HIPS = { left: 9, right: 10 };
const ARM_DROP = 78;
const LEG_DROP = 88;
/* a head is this share of its picture's height, so that all are the same size */
const HEAD_SHARE = 0.52;
/* degrees the pictures are turned about the upright */
const YAW = 25;

function about(axis: 'upright' | 'forward', degrees: number): Rotation {
    const a = (degrees * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return axis === 'upright'
        ? [
              [c, 0, s],
              [0, 1, 0],
              [-s, 0, c],
          ]
        : [
              [c, -s, 0],
              [s, c, 0],
              [0, 0, 1],
          ];
}

const AT_EASE: ReadonlyMap<number, Rotation> = new Map([
    [SHOULDERS.left, about('forward', -ARM_DROP)],
    [SHOULDERS.right, about('forward', ARM_DROP)],
    [HIPS.left, about('forward', -LEG_DROP)],
    [HIPS.right, about('forward', LEG_DROP)],
]);

/* a square of `share` of the height, down from the top, over the middle of what stands in it */
function fromTheTop(faces: readonly Face[], share: number): Frame {
    const { low, high } = extentOf(faces);
    const extent = (high - low) * share;
    let [left, right] = [Infinity, -Infinity];
    for (const { x, y } of faces.flatMap(f => f.corners)) {
        if (y >= high - extent) [left, right] = [Math.min(left, x), Math.max(right, x)];
    }
    return { x: (left + right) / 2, y: high - extent / 2, extent };
}

function portrait(painter: ModelPainter, { body, head, closeUp }: CharacterModel): Picture {
    const pose = about('upright', YAW);
    if (head === undefined) {
        const whole = painter.read(body, { pose, hidden: [] });
        return painter.draw(
            [whole],
            closeUp === undefined ? undefined : fromTheTop(whole.faces, closeUp),
        );
    }
    const torso = painter.read(body, { pose, hidden: [], joints: AT_EASE });
    guard(torso.headspot !== null, `the body ${body} has no neck to set a head on`);
    const face = painter.read(head, { pose, hidden: HEAD_HIDDEN, base: torso.headspot });
    const { left, right, low, high } = extentOf(face.faces);
    const extent = (high - low) / HEAD_SHARE;
    const frame: Frame = { x: (left + right) / 2, y: high - extent / 2, extent };
    return painter.draw([torso, face], frame);
}

/** The pictures of the Ref page's people and enemies, and of the named people's dots on the Map. */
export function characterPictures(painter: ModelPainter): AssetOutput[] {
    const people = new Map(
        Object.entries(PERSON_MODELS).map(([id, model]) => [id, portrait(painter, model)]),
    );
    const personOf = (id: string): Picture => {
        const picture = people.get(id);
        guard(picture !== undefined, `no picture of ${id}`);
        return picture;
    };
    return [
        ...[...people].map(([id, picture]) =>
            pictureOutput(personEntryId({ id }), 'icon', picture),
        ),
        ...Object.entries(ENEMY_MODELS).map(([id, model]) =>
            pictureOutput(enemyEntryId({ id }), 'icon', portrait(painter, model)),
        ),
        ...Object.entries(NAMED_ACTORS).map(([label, id]) =>
            pictureOutput(actorLabelToSlug(label), 'actor', personOf(id)),
        ),
    ];
}
