import type { InputFile } from '@gameslate/sdk';
import { AssetOutputSchema } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { toBigEndian } from '../rom.js';
import { objectiveLabel, perfectDarkExtractor } from './assets.js';
import { PD_OBJECTIVE_TEXT } from './data/objective-text.js';
import { STAGES } from './data/stages.js';
import {
    beginObjective,
    chr,
    destroyObject,
    endObjective,
    enterRoom,
    padsFile,
    placedObject,
    setupFile,
    square,
    tag,
    tilesFile,
} from './map/synthetic-level.js';
import { readFileTable, readLangBank, unzipRare } from './rom-files.js';
import { langBank, syntheticPdRom, zipRare } from './synthetic-rom.js';
import { readRom } from '../rom.js';

const file = (name: string, bytes: Uint8Array): InputFile => ({
    name,
    size: bytes.length,
    read: (offset, length) => bytes.subarray(offset, offset + length),
});

const GUARD = 0x58;
/* Defection's obj_4 text, made up: what a pin is (exit or objective) comes from the text */
const EXIT_TEXT = { bank: 'ame', index: 20, text: 'Exit through the made-up door.' };

/* Made-up level files for Defection (bg, pads and setup "ame"): three rooms in a row, the player
 * spawning in the first, obj_0's prop in the second, obj_4 the third room, a guard beside it. */
function defectionLevel(): Map<string, Uint8Array> {
    return new Map([
        [
            'bgdata/bg_ame_tilesZ',
            zipRare(tilesFile([[square(0, 0, 200)], [square(400, 0, 200)], [square(800, 0, 200)]])),
        ],
        [
            'bgdata/bg_ame_padsZ',
            zipRare(
                padsFile([
                    [100, 0, 100],
                    [500, 0, 100],
                    [900, 0, 300],
                ]),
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

/* Made-up text at the entries each stage's objectives name, in their banks. */
function romWithMadeUpText(version = 1, level = defectionLevel()): Uint8Array {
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
    const files = new Map([...banks].map(([bank, e]) => [`L${bank}E`, zipRare(langBank(e))]));
    for (const [name, bytes] of level) files.set(name, bytes);
    return syntheticPdRom(files, version);
}

describe('objectiveLabel', () => {
    it.each([
        ['Disarm the device.\n', 'Disarm the device'],
        ['  Two dots..  ', 'Two dots'],
        ['\x1cKeeps inner. dots', 'Keeps inner. dots'],
        ['No stop', 'No stop'],
    ])('%j → %j', (text, label) => expect(objectiveLabel(text)).toBe(label));
});

describe('the ROM file table', () => {
    it('finds files by name, and reads a language bank with gaps', () => {
        const bank = langBank(['first', null, 'third\n']);
        const rom = readRom(file('pd.z64', syntheticPdRom(new Map([['LtestE', zipRare(bank)]]))));
        const files = readFileTable(rom);
        expect([...files.keys()]).toEqual(['', 'LtestE']);
        expect(readLangBank(files, 'test')).toEqual(['first', null, 'third\n']);
        expect(() => readLangBank(files, 'none')).toThrow('no language bank LnoneE');
    });

    /* the sandbox refuses a call of more than 65535 arguments: a fromCharCode(...bytes) did */
    it('reads a 300,000-character file name and language string', () => {
        const long = 'a'.repeat(300_000);
        const bank = langBank([long]);
        const rom = readRom(
            file('pd.z64', syntheticPdRom(new Map([[`L${long}E`, zipRare(bank)]]))),
        );
        const files = readFileTable(rom);
        expect(readLangBank(files, long)).toEqual([long]);
    });

    it('refuses a block that is not 0x1173-compressed', () => {
        expect(() => unzipRare(new Uint8Array([0x11, 0x72, 0, 0, 0]))).toThrow('0x1173');
    });
});

describe('perfectDarkExtractor', () => {
    const rom = romWithMadeUpText();

    it('lists every stage for an NTSC 1.1 ROM in any byte order', () => {
        for (const bytes of [rom, toBigEndian(rom, 'v64')]) {
            const list = perfectDarkExtractor().listAssets([file('pd.v64', bytes)], 'files');
            expect(list.notes).toEqual([]);
            expect(list.assets).toHaveLength(STAGES.length);
            expect(list.assets[1]).toEqual({
                id: 'defection',
                label: 'dataDyne Central — Defection map',
            });
        }
    });

    it("builds a stage's floorplans and its location: objectives in the ROM's text, the map numbered", () => {
        const outputs = perfectDarkExtractor().buildAsset('defection', [file('pd.z64', rom)]);
        for (const o of outputs) expect(AssetOutputSchema.parse(o)).toEqual(o);
        expect(outputs.map(o => [o.kind, o.id])).toEqual([
            ['floorplan', 'ame-main'],
            ['location', 'defection'],
        ]);
        const location = outputs[1]?.kind === 'location' ? outputs[1].location : undefined;
        const stage = PD_OBJECTIVE_TEXT.defection;
        expect(location?.name).toBe(stage?.name);
        expect(location?.objectives).toEqual(
            stage?.objectives.map(o => ({
                id: o.id,
                label:
                    o.index === EXIT_TEXT.index
                        ? 'Exit through the made-up door'
                        : `Made-up ${o.bank} ${o.index}`,
                minDifficulty: o.minDifficulty,
                difficulties: o.difficulties,
            })),
        );
        const [layer] = location?.map?.layers ?? [];
        expect(location?.map?.layers).toHaveLength(1);
        expect(layer).toMatchObject({
            id: 'defection-ame-main',
            svg: 'maps/ame-main.svg',
            headingOffsetDeg: 180,
        });
        expect(layer?.landmarks.slice(3)).toEqual([
            {
                id: 'entry_spawn',
                label: 'Entry Point',
                world: [100, 0, 100],
                kind: 'entry',
                spoilerFree: true,
            },
            {
                id: 'pin_obj_0',
                label: 'Objective 1',
                world: [500, 0, 100],
                kind: 'objective',
                requiresObjective: 'obj_0',
                spoilerFree: false,
            },
            {
                id: 'pin_obj_4',
                label: 'Objective 5',
                world: [900, 0, 100],
                kind: 'exit',
                requiresObjective: 'obj_4',
                spoilerFree: false,
            },
            {
                id: 'enemy_1',
                label: 'Guard',
                world: [900, 0, 300],
                kind: 'enemy',
                spoilerFree: false,
            },
        ]);
    });

    it('names another version of the game instead of guessing at its layout', () => {
        const list = perfectDarkExtractor().listAssets(
            [file('pd10.z64', romWithMadeUpText(0))],
            'files',
        );
        expect(list.assets).toEqual([]);
        expect(list.notes).toEqual([
            'pd10.z64 is Perfect Dark NPDE.0; maps and objective text are read from the NTSC 1.1 ROM (NPDE.1) only.',
        ]);
        expect(() =>
            perfectDarkExtractor().buildAsset('defection', [
                file('pd10.z64', romWithMadeUpText(0)),
            ]),
        ).toThrow('no Perfect Dark (NTSC 1.1) ROM');
        expect(
            perfectDarkExtractor().listAssets([file('other.z64', new Uint8Array(64))], 'files')
                .notes,
        ).toEqual([expect.stringContaining('No Perfect Dark ROM found')]);
    });

    it('fails loud on an unknown stage, a missing level file or a missing text entry', () => {
        const ex = perfectDarkExtractor();
        expect(() => ex.buildAsset('constructor', [file('pd.z64', rom)])).toThrow(
            'no stage constructor',
        );
        expect(() => ex.buildAsset('villa', [file('pd.z64', rom)])).toThrow(
            'no bgdata/bg_eld_tilesZ in the ROM',
        );
        const files = new Map([['LameE', zipRare(langBank(['only one']))], ...defectionLevel()]);
        expect(() =>
            perfectDarkExtractor().buildAsset('defection', [file('pd.z64', syntheticPdRom(files))]),
        ).toThrow(/obj_0: language bank ame has no entry \d+/);
    });
});
