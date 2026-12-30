import type { AssetList, AssetOutput, InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { num } from '../py.js';
import { peekBuildId, readRom } from '../rom.js';
import { numberObjectives } from './objective-numbers.js';
import { PD_OBJECTIVE_TEXT } from './data/objective-text.js';
import { CHICAGO_STREET_LANDMARKS, CHICAGO_STREET_LAYER } from './data/chicago-landmarks.js';
import { STAGES, type Stage } from './data/stages.js';
import { extractBackground, type Background } from './map/background.js';
import { withoutCeilings } from './map/ceilings.js';
import { layerDrawings, type LayerDrawing } from './map/drawing.js';
import {
    readPads,
    readTiles,
    readWalkTiles,
    readWaypoints,
    type Waypoint,
} from './map/level-files.js';
import { layerId, stageMap } from './map/location.js';
import { floorPicture, gainOfLevel, readLevel, type PaintedLevel } from './map/painted/pictures.js';
import { floorsByStorey } from './map/storeys.js';
import { pickupPins } from './map/pickup-pins.js';
import { extractStagePins, toWorld } from './map/pins.js';
import { placeLandmarks } from './map/placed-landmarks.js';
import { readStageSetup } from './map/setup.js';
import { stageNavs } from './nav/graph.js';
import { Ground } from './nav/ground.js';
import type { StageObjectiveText } from './objective-text-types.js';
import { characterPictures } from './pictures/character-pictures.js';
import { itemPictures } from './pictures/item-pictures.js';
import { ModelPainter } from './pictures/model-painter.js';
import type { TextureRom } from './pictures/textures.js';
import { PD_ROMS, readFileTable, readLangBank, unzipRare, type PdRomLayout } from './rom-files.js';

/*
 * Each stage's map and objectives, built from the player's own NTSC 1.1 or PAL ROM on their PC: the
 * floor plans traced from its tiles, the pins placed on its pads by its setup file, the walk graphs
 * from the waypoints its characters use, and the objectives in the game's own text. Two more
 * assets draw the Inventory's pictures and the characters'. None of it is committed: the registry carries the stages with
 * their objectives numbered ("Objective 1"), and this location replaces them (mergeLocalManifest).
 */

/* Perfect Dark's game code in any region (NPDE US, NPDP Europe, NPDJ Japan) */
const PD_CODE = /^NPD.\./;
/** The assets that draw pictures; every other asset is a stage. */
export const PICTURES_ASSET = 'item-pictures';
export const CHARACTERS_ASSET = 'character-pictures';
/* Python's str.strip() whitespace within Latin-1, as the registry builder trimmed the text */
// eslint-disable-next-line no-control-regex -- U+001C-U+001F are separators str.strip() removes
const EDGE_SPACE = /^[\s\x1c-\x1f\x85]+|[\s\x1c-\x1f\x85]+$/g;

/** An objective's text as the game stores it, as a label: trimmed, without its full stop. */
export function objectiveLabel(text: string): string {
    return text.replace(EDGE_SPACE, '').replace(/\.+$/, '');
}

function stageObjectives(stage: StageObjectiveText, banks: (bank: string) => Array<string | null>) {
    return stage.objectives.map(({ id, bank, index, minDifficulty, difficulties }) => {
        const text = banks(bank)[index];
        if (text === undefined || text === null) {
            throw new Error(`${id}: language bank ${bank} has no entry ${index}`);
        }
        return { id, label: objectiveLabel(text), minDifficulty, difficulties };
    });
}

/* Missions' rows: "2. <the game's text>" */
const numbered = (objectives: ReturnType<typeof stageObjectives>) =>
    numberObjectives(objectives).map(({ objective, number }) => ({
        ...objective,
        label: `${number}. ${objective.label}`,
    }));

/** A background as the stages that share it use it, and their pictures. */
class SharedBackground {
    private drawn: LayerDrawing[] | null = null;
    private painted: { level: PaintedLevel; gain: number } | null = null;
    constructor(
        readonly bgi: Background,
        readonly ground: Ground,
        /** the file its rooms are drawn from */
        private readonly rooms: () => Uint8Array,
        /** every mission's on it: where one's characters don't walk another's do */
        private readonly waypoints: () => Waypoint[],
    ) {}
    get drawings(): LayerDrawing[] {
        return (this.drawn ??= layerDrawings(this.bgi, this.ground));
    }
    /** The picture of one of its floors, by its place among them, upper first. */
    picture(floor: number, rom: TextureRom) {
        if (!this.painted) {
            const { bgi, ground } = this;
            const level = readLevel(
                { bgi, ground, waypoints: this.waypoints() },
                this.rooms(),
                rom,
            );
            this.painted = { level, gain: gainOfLevel(level) };
        }
        return floorPicture(this.painted.level, floor, this.painted.gain);
    }
}

/*
 * A picture takes tens of megabytes and the core builds several parts at once, so a background's
 * pictures are dealt out over a few parts. The parts are listed before the ROM is read, so it isn't
 * known yet how many floors a background has: with fewer floors than parts, the last draw nothing.
 */
export const PICTURE_PARTS = 4;
const PICTURE_ASSET = /^map-picture\.([a-z]+)\.(\d+)$/;
const sharing = (bg: string): Stage[] => STAGES.filter(s => s.bg === bg);

const pictureAssets = (): AssetList['assets'] =>
    [...new Set(STAGES.map(s => s.bg))].flatMap(bg => {
        const stages = sharing(bg);
        return Array.from({ length: PICTURE_PARTS }, (_, part) => ({
            id: `map-picture.${bg}.${part}`,
            label: `${stages[0]?.title ?? bg} pictures, part ${part + 1} of ${PICTURE_PARTS}`,
            locations: stages.map(s => s.locId),
        }));
    });

/* The app finds a picture by its layer, and each stage has its own: the same one under each id. */
function buildPictures(
    background: SharedBackground,
    [bg, part]: readonly [string, number],
    rom: TextureRom,
): AssetOutput[] {
    return background.bgi.clusters.flatMap((cluster, floor) => {
        if (floor % PICTURE_PARTS !== part) return [];
        const picture = background.picture(floor, rom);
        return sharing(bg).map((stage): AssetOutput => ({
            kind: 'image',
            purpose: 'map',
            id: layerId(stage, cluster),
            encoding: { format: 'webp', quality: 85 },
            ...picture,
        }));
    });
}

function shareBackground(
    bg: string,
    tiles: Uint8Array,
    rooms: () => Uint8Array,
    waypoints: () => Waypoint[],
): SharedBackground {
    const traced = extractBackground(bg, readTiles(tiles));
    const ground = new Ground(withoutCeilings(readWalkTiles(tiles), rooms));
    const bgi = { ...traced, clusters: floorsByStorey(bg, traced, ground) };
    return new SharedBackground(bgi, ground, rooms, waypoints);
}

/** One extractor per run: it keeps the ROM's file table, and the banks and backgrounds it read. */
export function perfectDarkExtractor(): AssetExtractor {
    let cached: {
        file: InputFile;
        bytes: Uint8Array;
        layout: PdRomLayout;
        files: Map<string, Uint8Array>;
    } | null = null;
    const banks = new Map<string, Array<string | null>>();
    const backgrounds = new Map<string, SharedBackground>();
    const load = (inputs: readonly InputFile[]) => {
        const [found] = inputs.flatMap(file => {
            const layout = PD_ROMS.get(peekBuildId(file) ?? '');
            return layout ? [{ file, layout }] : [];
        });
        if (!found) throw new Error('no Perfect Dark (NTSC 1.1 or PAL) ROM in the chosen files');
        const { file, layout } = found;
        if (cached?.file !== file) {
            const rom = readRom(file);
            cached = { file, bytes: rom.bytes, layout, files: readFileTable(rom) };
            banks.clear();
            backgrounds.clear();
        }
        return cached;
    };
    return {
        listAssets(inputs): AssetList {
            const ids = inputs.map(f => ({ name: f.name, id: peekBuildId(f) }));
            if (ids.some(f => f.id !== null && PD_ROMS.has(f.id))) {
                return {
                    assets: [
                        ...STAGES.map(s => ({ id: s.locId, label: `${s.title} map` })),
                        ...pictureAssets(),
                        { id: PICTURES_ASSET, label: 'Inventory pictures' },
                        { id: CHARACTERS_ASSET, label: 'Character pictures' },
                    ],
                    notes: [],
                };
            }
            const other = ids.find(f => f.id && PD_CODE.test(f.id));
            return {
                assets: [],
                notes: [
                    other
                        ? `${other.name} is Perfect Dark ${other.id}; maps and objective text are read from the NTSC 1.1 (NPDE.1) and PAL (NPDP.0) ROMs only.`
                        : 'No Perfect Dark ROM found: choose your NTSC 1.1 or PAL dump (.z64, .v64 or .n64), the pd.ntsc-final.z64 or pd.pal-final.z64 the PC port runs from.',
                ],
            };
        },
        buildAsset(id, inputs): AssetOutput[] {
            if (id === PICTURES_ASSET || id === CHARACTERS_ASSET) {
                const { files, ...rom } = load(inputs);
                const painter = new ModelPainter(rom, files);
                return id === PICTURES_ASSET ? itemPictures(painter) : characterPictures(painter);
            }
            const [, pictured, part] = PICTURE_ASSET.exec(id) ?? [];
            const stage = STAGES.find(s => (pictured ? s.bg === pictured : s.locId === id));
            if (!stage) throw new Error(`no stage ${id}`);
            const { files, bytes, layout } = load(inputs);
            const stored = (name: string): Uint8Array => {
                const file = files.get(name);
                if (!file) throw new Error(`no ${name} in the ROM`);
                return file;
            };
            const unpacked = (name: string): Uint8Array => unzipRare(stored(name));
            const bankOf = (bank: string) => {
                let entries = banks.get(bank);
                if (!entries) {
                    entries = readLangBank(files, bank, layout.english);
                    banks.set(bank, entries);
                }
                return entries;
            };
            /* the pictures come last, a background at a time: the others' would only take up memory */
            if (pictured)
                for (const bg of backgrounds.keys()) if (bg !== pictured) backgrounds.delete(bg);
            let background = backgrounds.get(stage.bg);
            if (!background) {
                background = shareBackground(
                    stage.bg,
                    unpacked(`bgdata/bg_${stage.bg}_tilesZ`),
                    () => stored(`bgdata/bg_${stage.bg}.seg`),
                    () =>
                        sharing(stage.bg).flatMap(({ padCode }) =>
                            readWaypoints(unpacked(`bgdata/bg_${padCode}_padsZ`)),
                        ),
                );
                backgrounds.set(stage.bg, background);
            }
            if (pictured)
                return buildPictures(background, [pictured, Number(part)], { bytes, layout });
            return buildStage(stage, background, unpacked, bankOf);
        },
    };
}

function buildStage(
    stage: Stage,
    { bgi, ground, drawings }: SharedBackground,
    unpacked: (name: string) => Uint8Array,
    bankOf: (bank: string) => Array<string | null>,
): AssetOutput[] {
    const text = Object.hasOwn(PD_OBJECTIVE_TEXT, stage.locId)
        ? PD_OBJECTIVE_TEXT[stage.locId]
        : undefined;
    const objectives = text ? stageObjectives(text, bankOf) : [];
    const padFile = unpacked(`bgdata/bg_${stage.padCode}_padsZ`);
    const pads = readPads(padFile);
    const setup = readStageSetup(unpacked(`Usetup${stage.setupCode}Z`));
    const labels = new Map(objectives.map(o => [o.id, o.label]));
    const pins = extractStagePins(setup, bgi, { pads, roomCount: bgi.roomCount }, labels);
    const spawnPad = setup.spawnPad === undefined ? undefined : pads[setup.spawnPad];
    const placed = new Map(
        stage.locId === 'chicago'
            ? [[CHICAGO_STREET_LAYER, placeLandmarks(CHICAGO_STREET_LANDMARKS, setup, pads)]]
            : [],
    );
    const isCut = bgi.clusters.some(c => c.storey);
    const standsAt = isCut ? ground.standsOnStorey : ground.standsAt;
    const map = stageMap(stage, {
        bgi,
        spawn: spawnPad && toWorld(spawnPad),
        pins,
        pickups: pickupPins(stage, setup, pads),
        placed,
        groundAt: ([x, y, z]) => standsAt([num(x), num(y), num(z)]),
    });
    const navs = stageNavs(
        map.layers.map((layer, i) => ({ ...layer, storey: bgi.clusters[i]?.storey })),
        ground,
        readWaypoints(padFile),
        map.layers.flatMap(({ id, landmarks }) =>
            /* a calibration point is the middle of a room, on every floor that lists it: no place to go */
            landmarks
                .filter(l => l.kind !== 'calibration')
                .map(({ world }) => ({ layer: id, at: world })),
        ),
    );
    const location = {
        name: stage.title,
        act: stage.act,
        ...(objectives.length > 0 ? { objectives: numbered(objectives) } : {}),
        map,
    };
    /* every layer of the background is a layer of the stage: maps/<id>.svg */
    return [
        ...drawings.map((d): AssetOutput => ({ kind: 'floorplan', ...d })),
        ...[...navs].map(([layer, graph]): AssetOutput => ({ kind: 'nav', id: layer, graph })),
        { kind: 'location', id: stage.locId, location },
    ];
}
