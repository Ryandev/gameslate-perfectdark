import { ENEMY_MODELS, PERSON_MODELS } from './pictures/character-models.js';
import { ITEM_MODELS } from './pictures/item-models.js';
import { plainBody, plainModel } from './synthetic-model.js';
import { PD_OBJECTIVE_TEXT } from './data/objective-text.js';
import {
    beginObjective,
    chr,
    destroyObject,
    endObjective,
    enterRoom,
    flagged,
    FLOOR,
    placedObject,
    setupFile,
    square,
    tag,
    tilesFile,
    waypointsFile,
} from './map/synthetic-level.js';
import { langBank, syntheticPdRom, zipRare, type Release } from './synthetic-rom.js';

/*
 * A made-up Defection in a synthetic ROM, for the extractor's tests, native and in the
 * sandbox (Node only, never bundled). No game data: the rooms, pads and text are invented.
 */

const GUARD = 0x58;
/* Defection's obj_4 text, made up: what a pin is (exit or objective) comes from the text */
export const EXIT_TEXT = { bank: 'ame', index: 20, text: 'Exit through the made-up door.' };

/* Made-up level files for Defection (bg, pads and setup "ame"): three rooms in a row, the player
 * spawning in the first, obj_0's prop in the second, obj_4 the third room, a guard beside it.
 * `floors` puts more rooms, `propHeight` obj_0's prop over its floor. */
export function defectionLevel(
    floors: ReadonlyArray<{ x: number; y: number }> = [0, 400, 800].map(x => ({ x, y: 0 })),
    propHeight = 0,
): Map<string, Uint8Array> {
    return new Map([
        [
            'bgdata/bg_ame_tilesZ',
            zipRare(tilesFile(floors.map(({ x, y }) => [flagged(square(x, 0, 200, y), FLOOR)]))),
        ],
        [
            'bgdata/bg_ame_padsZ',
            zipRare(
                waypointsFile(
                    [
                        [100, 0, 100],
                        [500, propHeight, 100],
                        [900, 0, 300],
                        [900, 0, 100],
                    ],
                    [
                        { pad: 0, room: 0, ways: [1] },
                        { pad: 1, room: 1, ways: [0, 2] },
                        { pad: 3, room: 2, ways: [1] },
                    ],
                ),
            ),
        ],
        [
            'UsetupameZ',
            zipRare(
                setupFile({
                    intro: [[0, 0, 0]],
                    props: [
                        placedObject(1),
                        tag(0, -1),
                        chr({ chrnum: 1, pad: 2, body: GUARD, team: 2 }),
                        beginObjective(0),
                        destroyObject(0),
                        endObjective(),
                        beginObjective(4),
                        enterRoom(2),
                        endObjective(),
                    ],
                }),
            ),
        ],
    ]);
}

/** The items' model files, each a strip of its own colour in the made-up ROM. */
export const MODEL_FILES = [...new Set(Object.values(ITEM_MODELS).map(m => m.file))];
/** The characters' body and head files, drawn the same way. */
export const CHARACTER_FILES = [
    ...new Set(
        [PERSON_MODELS, ENEMY_MODELS].flatMap(models =>
            Object.values(models).flatMap(m => (m.head ? [m.body, m.head] : [m.body])),
        ),
    ),
];
export const modelColour = (i: number) => [255, 100 + i, 200 - i, 255] as const;

/** The ROM, with made-up text at the entries each stage's objectives name, in their banks. */
export function romWithMadeUpText(
    release: Release = 'NPDE.1',
    level = defectionLevel(),
): Uint8Array {
    const banks = new Map<string, Array<string | null>>();
    for (const stage of Object.values(PD_OBJECTIVE_TEXT)) {
        for (const o of stage.objectives) {
            const entries = banks.get(o.bank) ?? [];
            while (entries.length <= o.index) entries.push(null);
            entries[o.index] = ` Made-up ${o.bank} ${o.index}.\n`;
            banks.set(o.bank, entries);
        }
    }
    const ame = banks.get(EXIT_TEXT.bank);
    if (ame) ame[EXIT_TEXT.index] = EXIT_TEXT.text;
    const files = new Map(
        [...banks].map(([bank, e]) => [
            `L${bank}${release === 'NPDP.0' ? 'P' : 'E'}`,
            zipRare(langBank(e)),
        ]),
    );
    for (const [name, bytes] of level) files.set(name, bytes);
    MODEL_FILES.forEach((name, i) => files.set(name, zipRare(plainModel(modelColour(i)))));
    CHARACTER_FILES.forEach((name, i) =>
        files.set(name, zipRare((/^Chead/.test(name) ? plainModel : plainBody)(modelColour(i)))),
    );
    return syntheticPdRom(files, release);
}
