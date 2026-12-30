import type { InputFile } from '@mabelguide/sdk';
import { decodeHeights, isValidAssetOutput } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { toBigEndian } from '../rom.js';
import { classifyPdChrs } from './actors.js';
import {
    CHARACTERS_ASSET,
    objectiveLabel,
    perfectDarkExtractor,
    PICTURE_PARTS,
    PICTURES_ASSET,
} from './assets.js';
import { numberObjectives } from './objective-numbers.js';
import { PD_OBJECTIVE_TEXT } from './data/objective-text.js';
import { STAGES } from './data/stages.js';
import { PD_ROMS, readFileTable, readLangBank, unzipRare } from './rom-files.js';
import { PD_MANUAL } from './manual.js';
import {
    backgroundFile,
    flagged,
    FLOOR,
    square,
    tilesFile,
    type SyntheticTile,
} from './map/synthetic-level.js';
import { way } from './nav/find-way.js';
import { NAMED_ACTORS } from './pictures/character-models.js';
import { ITEM_MODELS } from './pictures/item-models.js';
import {
    defectionLevel,
    EXIT_TEXT,
    MODEL_FILES,
    modelColour,
    romWithMadeUpText,
} from './synthetic-defection.js';
import { langBank, syntheticPdRom, zipRare, type Release } from './synthetic-rom.js';
import { readRom } from '../rom.js';

const file = (name: string, bytes: Uint8Array): InputFile => ({
    name,
    size: bytes.length,
    read: (offset, length) => bytes.subarray(offset, offset + length),
});

const madeUpText = (o: { bank: string; index: number } | undefined) =>
    o?.index === EXIT_TEXT.index
        ? 'Exit through the made-up door'
        : `Made-up ${o?.bank} ${o?.index}`;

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
        expect(readLangBank(files, 'test', 'E')).toEqual(['first', null, 'third\n']);
        expect(() => readLangBank(files, 'none', 'E')).toThrow('no language bank LnoneE');
    });

    /* the sandbox refuses a call of more than 65535 arguments: a fromCharCode(...bytes) did */
    it('reads a 300,000-character file name and language string', () => {
        const long = 'a'.repeat(300_000);
        const bank = langBank([long]);
        const rom = readRom(
            file('pd.z64', syntheticPdRom(new Map([[`L${long}E`, zipRare(bank)]]))),
        );
        const files = readFileTable(rom);
        expect(readLangBank(files, long, 'E')).toEqual([long]);
        /* a slow synchronous test, not a budget: room for a loaded machine (testing.md) */
    }, 60_000);

    it('refuses a block that is not 0x1173-compressed', () => {
        expect(() => unzipRare(new Uint8Array([0x11, 0x72, 0, 0, 0]))).toThrow('0x1173');
    });
});

/* the parts the Map's pictures are dealt out over */
const PICTURES = new Set(STAGES.map(s => s.bg)).size * PICTURE_PARTS;

describe('perfectDarkExtractor', () => {
    const rom = romWithMadeUpText();

    it('lists every stage, then the pictures, for an NTSC 1.1 ROM in any byte order', () => {
        for (const bytes of [rom, toBigEndian(rom, 'v64')]) {
            const list = perfectDarkExtractor().listAssets([file('pd.v64', bytes)], 'files');
            expect(list.notes).toEqual([]);
            expect(list.assets).toHaveLength(STAGES.length + PICTURES + 2);
            expect(list.assets.slice(-2)).toEqual([
                { id: PICTURES_ASSET, label: 'Inventory pictures' },
                { id: CHARACTERS_ASSET, label: 'Character pictures' },
            ]);
            expect(list.assets[1]).toEqual({
                id: 'defection',
                label: 'dataDyne Central — Defection map',
            });
        }
    });

    it("OBJECTIVES-02: builds a stage's floorplans and its location: objectives and their pins in the ROM's text", () => {
        const outputs = perfectDarkExtractor().buildAsset('defection', [file('pd.z64', rom)]);
        for (const o of outputs) expect(isValidAssetOutput(o), o.id).toBe(true);
        expect(outputs.map(o => [o.kind, o.id])).toEqual([
            ['floorplan', 'ame-main'],
            ['nav', 'defection-ame-main'],
            ['location', 'defection'],
        ]);
        const walks = outputs[1]?.kind === 'nav' ? { [outputs[1].id]: outputs[1].graph } : {};
        /* to the first objective, and to a guard off the edge of the floor */
        for (const to of [
            [500, 0, 100],
            [900, 0, 300],
        ] as const)
            expect(
                way(walks, ['defection-ame-main', [100, 0, 100]], ['defection-ame-main', to]),
                to.join(),
            ).not.toBeNull();
        const location = outputs[2]?.kind === 'location' ? outputs[2].location : undefined;
        const stage = PD_OBJECTIVE_TEXT.defection;
        expect(location?.name).toBe(stage?.name);
        expect(location?.objectives).toEqual(
            numberObjectives(stage?.objectives ?? []).map(({ objective: o, number }) => ({
                id: o.id,
                label: `${number}. ${madeUpText(o)}`,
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
                label: madeUpText(stage?.objectives[0]),
                world: [500, 0, 100],
                kind: 'objective',
                requiresObjective: 'obj_0',
                spoilerFree: false,
            },
            {
                id: 'pin_obj_4',
                label: 'Exit through the made-up door',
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

    it("ROUTES-01: puts a pin on its ground's floor where its height is the upper floor's", () => {
        /* a row of rooms, and another 420 above it; the prop hangs 350 over the lower one */
        const floors = [0, 420].flatMap(y => [0, 400, 800, 1200].map(x => ({ x, y })));
        const level = romWithMadeUpText('NPDE.1', defectionLevel(floors, 350));
        const outputs = perfectDarkExtractor().buildAsset('defection', [file('pd.z64', level)]);
        const location = outputs.flatMap(o => (o.kind === 'location' ? [o.location] : []))[0];
        const [upper, lower] = location?.map?.layers ?? [];
        expect(upper?.yRange?.[0]).toBeLessThan(350);
        expect(upper?.landmarks.map(l => l.id)).not.toContain('pin_obj_0');
        expect(lower?.landmarks.map(l => l.id)).toContain('pin_obj_0');
    });

    it('HEIGHTS-03: draws no ceiling the game marks as floor', () => {
        const ceiling = flagged(square(400, 0, 200, 300).reverse(), FLOOR);
        const rooms = [0, 400, 800].map(x => [flagged(square(x, 0, 200), FLOOR)]);
        const trianglesOf = (tiles: SyntheticTile[][]): number => {
            const level = defectionLevel();
            level.set('bgdata/bg_ame_tilesZ', zipRare(tilesFile(tiles)));
            const seg = backgroundFile([{ faces: [{ corners: ceiling.corners }] }], zipRare);
            level.set('bgdata/bg_ame.seg', seg);
            const rom = file('pd.z64', romWithMadeUpText('NPDE.1', level));
            const plans = perfectDarkExtractor()
                .buildAsset('defection', [rom])
                .flatMap(o => (o.kind === 'floorplan' ? [o.drawing.heights] : []));
            return plans.reduce(
                (n, h) => n + (h ? decodeHeights(h.data).triangles.length / 9 : 0),
                0,
            );
        };
        expect(trianglesOf(rooms)).toBe(6);
        expect(trianglesOf(rooms.map((r, i) => (i === 1 ? [...r, ceiling] : r)))).toBe(6);
        /* the same tile with its face up is ground */
        const shelf = flagged(square(400, 0, 200, 300), FLOOR);
        expect(trianglesOf(rooms.map((r, i) => (i === 1 ? [...r, shelf] : r)))).toBe(8);
    });

    it('DRAWN-03: lists the pictures of every level after every outline, each part with the missions that show them', () => {
        const { assets } = perfectDarkExtractor().listAssets([file('pd.z64', rom)], 'files');
        const outlines = assets.slice(0, STAGES.length).map(a => a.id);
        expect(outlines).toEqual(STAGES.map(s => s.locId));
        const tower = assets.filter(a => a.id.startsWith('map-picture.ame.'));
        expect(tower.map(a => a.id)).toEqual(
            Array.from({ length: PICTURE_PARTS }, (_, i) => `map-picture.ame.${i}`),
        );
        for (const { locations } of tower)
            expect(locations).toEqual(['defection', 'extraction', 'mbr']);
    });

    it('DRAWN-03: gives every mission on a level the same picture, by the id of its own floor', () => {
        /* the Skedar Ruins, made up: two missions, two floors of four rooms */
        const floors = [0, 420].flatMap(y => [0, 400, 800, 1200].map(x => ({ x, y })));
        const level = defectionLevel(floors);
        const tiles = level.get('bgdata/bg_ame_tilesZ');
        if (!tiles) throw new Error('the made-up level has no tiles');
        level.set('bgdata/bg_sho_tilesZ', tiles);
        level.set('bgdata/bg_sho.seg', backgroundFile([{ faces: [] }], zipRare));
        const pads = level.get('bgdata/bg_ame_padsZ') ?? new Uint8Array();
        for (const code of ['sho', 'stat']) level.set(`bgdata/bg_${code}_padsZ`, pads);
        const input = [file('pd.z64', romWithMadeUpText('NPDE.1', level))];
        const ex = perfectDarkExtractor();
        const pictures = [0, 1].map(n => ex.buildAsset(`map-picture.sho.${n}`, input));
        expect(pictures.map(outs => outs.map(o => o.id))).toEqual(
            ['l2', 'l1'].map(l => [`skedar_ruins-sho-${l}`, `war-sho-${l}`]),
        );
        for (const outs of pictures) {
            const [first, second] = outs;
            if (first?.kind !== 'image' || second?.kind !== 'image') throw new Error('no picture');
            expect(isValidAssetOutput(first)).toBe(true);
            expect(first.purpose).toBe('map');
            expect(second.pixels).toBe(first.pixels);
        }
        /* no third floor: nothing to draw, and nothing wrong */
        expect(ex.buildAsset('map-picture.sho.2', input)).toEqual([]);
        expect(() => ex.buildAsset('map-picture.none.0', input)).toThrow('no stage');
    });

    it('ROM-01: builds the same from a PAL ROM, its English text in files of its own', () => {
        const built = (bytes: Uint8Array) => {
            const input = [file('pd.z64', bytes)];
            const ex = perfectDarkExtractor();
            expect(ex.listAssets(input, 'files').assets).toHaveLength(STAGES.length + PICTURES + 2);
            return ex.buildAsset('defection', input);
        };
        const pal = built(romWithMadeUpText('NPDP.0'));
        expect(pal).toHaveLength(3);
        expect(pal).toEqual(built(rom));
    });

    it("ROM-01, DRAWN-01: paints a level's picture in the textures of the ROM it is given, PAL's where PAL keeps them", () => {
        const GREEN = [40, 200, 60];
        const WRONG = [200, 40, 60];
        const level = defectionLevel();
        const faces = [0, 400, 800].map(x => ({
            corners: square(x, 0, 200),
            colour: [255, 255, 255, 255] as const,
            texture: {
                id: 1,
                at: [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 1],
                ] as const,
            },
        }));
        level.set('bgdata/bg_ame.seg', backgroundFile([{ faces }], zipRare));
        level.set('bgdata/bg_ark_padsZ', level.get('bgdata/bg_ame_padsZ') ?? new Uint8Array());
        const romOf = (release: Release) => {
            const small = romWithMadeUpText(release, level);
            const bytes = new Uint8Array(0x2000000);
            bytes.set(small);
            /* one texel, in green where this release keeps its textures and lists them; in red, and in no list, where the other does */
            for (const [id, { textureList, textureData }] of PD_ROMS) {
                if (id === release) new DataView(bytes.buffer).setUint32(textureList + 16, 8);
                const texel = id === release ? GREEN : WRONG;
                bytes.set([0x00, 0x00, 0x10, 0x11, ...texel, 255], textureData);
            }
            return bytes;
        };
        const painted = (['NPDE.1', 'NPDP.0'] as const).map(release => {
            const input = [file('pd.z64', romOf(release))];
            const out = perfectDarkExtractor()
                .buildAsset('map-picture.ame.0', input)
                .find(o => o.id === 'defection-ame-main');
            if (out?.kind !== 'image') throw new Error('no picture');
            return out;
        });
        const [us, pal] = painted;
        expect([pal?.width, pal?.height]).toEqual([us?.width, us?.height]);
        const pixels = Buffer.from(pal?.pixels ?? []);
        expect(pixels.equals(us?.pixels ?? new Uint8Array())).toBe(true);
        const greens = Array.from({ length: pixels.length / 4 }, (_, i) =>
            pixels.subarray(i * 4, i * 4 + 4),
        ).filter(([, , , a]) => a === 255);
        expect(greens.length).toBeGreaterThan(100);
        expect(greens.every(([r = 0, g = 0]) => g > r)).toBe(true);
        /* a slow synchronous test, not a budget: room for a loaded machine (testing.md) */
    }, 60_000);

    it('INVPICS-01: draws a picture of each item from the model the game shows for it', () => {
        const outputs = perfectDarkExtractor().buildAsset(PICTURES_ASSET, [file('pd.z64', rom)]);
        expect(outputs.map(o => o.id)).toEqual(Object.keys(ITEM_MODELS));
        for (const o of outputs) {
            if (o.kind !== 'image') throw new Error(`${o.id} is no image`);
            expect([o.purpose, o.width, o.height]).toEqual(['icon', 128, 128]);
            expect(o.encoding).toEqual({ format: 'webp', lossless: true });
            expect(o.pixels).toHaveLength(128 * 128 * 4);
            /* the made-up models are strips, each file's in its own colour */
            const solid = o.pixels.findIndex((v, i) => i % 4 === 3 && v === 255) - 3;
            const model = MODEL_FILES.indexOf(ITEM_MODELS[o.id]?.file ?? '');
            expect(solid, o.id).toBeGreaterThanOrEqual(0);
            expect([...o.pixels.subarray(solid, solid + 4)], o.id).toEqual([...modelColour(model)]);
        }
    });

    it('CHARPICS-01, CHARPICS-02: draws the pictures Ref asks for, and the named people’s dots', () => {
        const outputs = perfectDarkExtractor().buildAsset(CHARACTERS_ASSET, [file('pd.z64', rom)]);
        const ids = (purpose: string) =>
            outputs.flatMap(o => (o.kind === 'image' && o.purpose === purpose ? [o.id] : []));
        expect(ids('icon')).toEqual(
            PD_MANUAL.flatMap(s => s.entries.flatMap(e => (e.icon ? [e.icon] : []))),
        );
        expect(ids('actor')).toEqual([
            'carrington',
            'cassandra_de_vries',
            'trent_easton',
            'mr_blonde',
            'the_president',
            'jonathan',
            'elvis',
        ]);
        /* a dot's picture is found by its label: these are the ones the reader gives them */
        const people = [[0x5a], [0x66], [0x5d], [0x5b], [0x79], [0x91, 0x28], [0x57, 0x05]];
        const { npcs, enemies } = classifyPdChrs(
            people.map(([bodynum = 0, headnum], chrnum) => ({
                chrnum,
                bodynum,
                ...(headnum === undefined ? {} : { headnum }),
                actionType: 1,
                hidden: 0,
                chrflags: 0,
                team: 0,
                damage: 0,
                maxDamage: 4,
                propType: 3,
                enabled: true,
                pos: { x: 0, y: 0, z: 0 },
            })),
            { stageId: 'defection' },
        );
        expect([...npcs, ...enemies].map(a => a.label).sort()).toEqual(
            Object.keys(NAMED_ACTORS).sort(),
        );
    });

    it('ROM-01: names another version of the game instead of guessing at its layout', () => {
        const list = perfectDarkExtractor().listAssets(
            [file('pd10.z64', romWithMadeUpText('NPDE.0'))],
            'files',
        );
        expect(list.assets).toEqual([]);
        expect(list.notes).toEqual([
            'pd10.z64 is Perfect Dark NPDE.0; maps and objective text are read from the NTSC 1.1 (NPDE.1) and PAL (NPDP.0) ROMs only.',
        ]);
        expect(() =>
            perfectDarkExtractor().buildAsset('defection', [
                file('pd10.z64', romWithMadeUpText('NPDE.0')),
            ]),
        ).toThrow('no Perfect Dark (NTSC 1.1 or PAL) ROM');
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
        const noModels = file('pd.z64', syntheticPdRom(new Map()));
        expect(() => perfectDarkExtractor().buildAsset(PICTURES_ASSET, [noModels])).toThrow(
            'no model Gfalcon2Z in the ROM',
        );
        const files = new Map([['LameE', zipRare(langBank(['only one']))], ...defectionLevel()]);
        expect(() =>
            perfectDarkExtractor().buildAsset('defection', [file('pd.z64', syntheticPdRom(files))]),
        ).toThrow(/obj_0: language bank ame has no entry \d+/);
    });
});
