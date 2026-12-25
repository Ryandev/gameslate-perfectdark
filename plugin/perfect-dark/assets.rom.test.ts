import fs from 'node:fs';
import path from 'node:path';
import {
    decodeHeights,
    GameManifestSchema,
    isValidAssetOutput,
    LocalManifestSchema,
    mergeLocalManifest,
    selectMapLayer,
    signedTriangleArea2D,
    actorLabelToSlug,
    worldToMapPoint,
    type AssetOutput,
    type GameManifest,
    type HeightsData,
    type InputFile,
    type NavGraph,
    navGraphProblems,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { findLocalEnv } from '../../tools/local-env.mjs';
import { CHARACTERS_ASSET, perfectDarkExtractor } from './assets.js';
import { PD_SOLO_STAGE_IDS, PD_WEAPON_IDS } from './ids.js';
import pack from './pack.js';
import { gapAt, way } from './nav/find-way.js';
import { Ground } from './nav/ground.js';
import { readWalkTiles, readWaypoints } from './map/level-files.js';
import { withoutCeilings } from './map/ceilings.js';
import { STAGES } from './data/stages.js';
import { ENEMY_MODELS, NAMED_ACTORS, PERSON_MODELS } from './pictures/character-models.js';
import { ITEM_MODELS, poseOf } from './pictures/item-models.js';
import { modelParts, readModelFaces } from './pictures/model.js';
import { GUN_TABLE } from './gun-table.js';
import { readFileTable, readLangBank, unzipRare } from './rom-files.js';
import { readRom } from '../rom.js';

/*
 * The extractor over the player's real ROM, every stage, merged over the committed registry as
 * the web merges local-assets: every stage mapped, landmarks inside the floorplans, Chicago's
 * layers chosen by room, then height. These were the registry's map checks (moved from the core's
 * tests/milestone1.test.ts) when the maps were committed. Needs N64_ROMS (.env.local.example).
 */
const ROM_NAME = 'Perfect Dark (U) (V1.1) [!].z64';
const romDir = findLocalEnv('N64_ROMS');
const romPath = romDir === undefined ? undefined : path.join(romDir, ROM_NAME);
const haveRom = romPath !== undefined && fs.existsSync(romPath);
if (!haveRom) {
    console.warn(
        `assets.rom.test: skipped, no ${ROM_NAME} (set N64_ROMS to the folder holding it)`,
    );
}
/* where the web serves local assets from, as it merges them */
const LOCAL_BASE = '/local-assets/perfect-dark';
const REGISTRY_MANIFEST = path.resolve(__dirname, '../registry/games/perfect-dark/manifest.json');

type Image = Extract<AssetOutput, { kind: 'image' }>;
interface Extracted {
    manifest: GameManifest;
    floorplans: Set<string>;
    pictures: Map<string, Image>;
    characters: Map<string, Image>;
    navs: Record<string, NavGraph>;
    models: Map<string, Uint8Array>;
    heights: Map<string, HeightsData>;
}
let cache: Extracted | undefined;
function extracted(): Extracted {
    if (cache) return cache;
    if (romPath === undefined) throw new Error('N64_ROMS is not set');
    const bytes = new Uint8Array(fs.readFileSync(romPath));
    const input: InputFile = {
        name: ROM_NAME,
        size: bytes.length,
        read: (o, n) => bytes.subarray(o, o + n),
    };
    const ex = perfectDarkExtractor();
    const locations: Record<string, unknown> = {};
    const floorplans = new Set<string>();
    const pictures = new Map<string, Image>();
    const characters = new Map<string, Image>();
    const navs: Record<string, NavGraph> = {};
    const heights = new Map<string, HeightsData>();
    for (const { id } of ex.listAssets([input], 'files').assets) {
        for (const out of ex.buildAsset(id, [input])) {
            if (out.kind === 'location') locations[out.id] = out.location;
            else if (out.kind === 'nav') navs[out.id] = out.graph;
            else if (out.kind === 'image')
                (id === CHARACTERS_ASSET ? characters : pictures).set(out.id, out);
            else if (out.kind === 'floorplan') {
                const svg = `${LOCAL_BASE}/maps/${out.id}.svg`;
                floorplans.add(svg);
                expect(isValidAssetOutput(out), out.id).toBe(true);
                if (out.drawing.heights) heights.set(svg, decodeHeights(out.drawing.heights.data));
            }
        }
    }
    const registry = GameManifestSchema.parse(
        JSON.parse(fs.readFileSync(REGISTRY_MANIFEST, 'utf8')),
    );
    const local = LocalManifestSchema.parse({ schemaVersion: 1, locations });
    cache = {
        manifest: mergeLocalManifest(registry, local, LOCAL_BASE),
        floorplans,
        pictures,
        characters,
        navs,
        heights,
        models: readFileTable(readRom(input)),
    };
    return cache;
}

const tilesOf = (files: ReadonlyMap<string, Uint8Array>, bg: string) =>
    readWalkTiles(unzipRare(files.get(`bgdata/bg_${bg}_tilesZ`) ?? new Uint8Array()));
/** A background's ground, as the maps are built on it. */
const groundOf = (files: ReadonlyMap<string, Uint8Array>, bg: string) =>
    new Ground(
        withoutCeilings(
            tilesOf(files, bg),
            () => files.get(`bgdata/bg_${bg}.seg`) ?? new Uint8Array(),
        ),
    );

/** A layer's first three landmarks (its calibration triangle); throws when it has fewer. */
function firstThree<T>(items: readonly T[]): [T, T, T] {
    const [a, b, c] = items;
    if (a === undefined || b === undefined || c === undefined) throw new Error('fewer than 3');
    return [a, b, c];
}

describe.skipIf(!haveRom)(
    'Layer 2: Map landmark bounds, signed-area orientation & room-first floor selection (H6, M7)',
    () => {
        /* skipIf still runs this body to collect the tests, and extracted() needs the ROM */
        if (!haveRom) return;
        const { manifest: pdManifest, floorplans } = extracted();
        const chicagoMap = pdManifest.locations.chicago!.map!;
        const streetsLayer = chicagoMap.layers.find(l => l.id === 'chicago-streets')!;

        it('projects all Chicago landmarks inside viewBox and preserves non-mirrored signed orientation', () => {
            const [vbW, vbH] = chicagoMap.viewBox;
            for (const lm of streetsLayer.landmarks) {
                const p = worldToMapPoint(streetsLayer, {
                    x: lm.world[0],
                    y: lm.world[1],
                    z: lm.world[2],
                    headingDeg: 0,
                });
                expect(p.u, `Landmark ${lm.id} u out of bounds`).toBeGreaterThan(20);
                expect(p.u, `Landmark ${lm.id} u out of bounds`).toBeLessThan(vbW - 20);
                expect(p.v, `Landmark ${lm.id} v out of bounds`).toBeGreaterThan(20);
                expect(p.v, `Landmark ${lm.id} v out of bounds`).toBeLessThan(vbH - 20);
            }

            // Signed triangle area orientation test across 3 non-collinear landmarks (M7)
            const [l0, l1, l2] = firstThree(streetsLayer.landmarks);
            const worldArea = signedTriangleArea2D(
                { x: l0.world[0], y: l0.world[2] },
                { x: l1.world[0], y: l1.world[2] },
                { x: l2.world[0], y: l2.world[2] },
            );
            const uv0 = worldToMapPoint(streetsLayer, {
                x: l0.world[0],
                y: l0.world[1],
                z: l0.world[2],
                headingDeg: 0,
            });
            const uv1 = worldToMapPoint(streetsLayer, {
                x: l1.world[0],
                y: l1.world[1],
                z: l1.world[2],
                headingDeg: 0,
            });
            const uv2 = worldToMapPoint(streetsLayer, {
                x: l2.world[0],
                y: l2.world[1],
                z: l2.world[2],
                headingDeg: 0,
            });
            const svgArea = signedTriangleArea2D(
                { x: uv0.u, y: uv0.v },
                { x: uv1.u, y: uv1.v },
                { x: uv2.u, y: uv2.v },
            );
            expect(Math.abs(svgArea)).toBeGreaterThan(1000);
            expect(Math.sign(svgArea)).toBe(Math.sign(worldArea));

            // Verified live in Chicago: walking along vv_theta=194.6° moves (+X, -Z) (~14.6° right of North),
            // and turning right to vv_theta=298.3° rotates clockwise to ~118.3° (facing East-Southeast).
            const hWalk = worldToMapPoint(streetsLayer, {
                x: 417.4,
                y: 159,
                z: 3358.9,
                headingDeg: 194.6,
            });
            const hTurnRight = worldToMapPoint(streetsLayer, {
                x: 612,
                y: 157.6,
                z: 2506.4,
                headingDeg: 298.3,
            });
            expect(hWalk.screenHeadingDeg).toBeCloseTo(14.6, 1);
            expect(hTurnRight.screenHeadingDeg).toBeCloseTo(118.3, 1);
        });

        it("splits Chicago into the streets and the drains, room 14's stairs in both", () => {
            const drains = chicagoMap.layers.find(l => l.id === 'chicago-drains');
            expect(drains?.rooms).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
            expect(streetsLayer.rooms).toContain(14);
            expect(streetsLayer.rooms.filter(r => r >= 4 && r <= 13)).toEqual([]);
            expect([streetsLayer.yRange, drains?.yRange]).toEqual([
                [-350, 600],
                [-850, -350],
            ]);
        });

        it("shows Chicago's street landmarks, placed from the setup, on the street layer only", () => {
            /* the pickups' pins, which have a category, join them (PICKUPS-01) */
            const placed = streetsLayer.landmarks.filter(l => l.category === undefined);
            expect(placed.map(l => [l.id, l.kind, l.requiresObjective])).toEqual([
                ['spawn_alley', 'entry', undefined],
                ['drop_point', 'objective', 'obj_0'],
                ['vcab_taxi', 'objective', 'obj_3'],
                ['fbi_limo', 'objective', 'obj_1'],
                ['g5_switch', 'exit', 'obj_4'],
            ]);
            const drains = chicagoMap.layers.find(l => l.id === 'chicago-drains');
            expect(drains?.landmarks.some(l => l.id === 'drop_point')).toBe(false);
        });

        it('keeps calibration points 30 px inside the floorplan, clear of its edge', () => {
            for (const loc of Object.values(pdManifest.locations)) {
                for (const layer of loc.map?.layers ?? []) {
                    for (const lm of layer.landmarks.filter(l => l.kind === 'calibration')) {
                        const p = worldToMapPoint(layer, {
                            x: lm.world[0],
                            y: lm.world[1],
                            z: lm.world[2],
                            headingDeg: 0,
                        });
                        expect(
                            Math.min(p.u, p.v, 1000 - p.u, 950 - p.v),
                            `${layer.id}:${lm.id}`,
                        ).toBeGreaterThan(30);
                    }
                }
            }
        });

        it('selects layers by roomId first, uses yRange on shared stairs Room 14, and enforces 500ms hysteresis', () => {
            const s1 = selectMapLayer(
                chicagoMap,
                { x: 528, y: 77, z: 3494, headingDeg: 0, roomId: 103 },
                null,
                1000,
            );
            expect(s1.layerId).toBe('chicago-streets');

            // Hysteresis holds layer at t=1200ms (<500ms), switches at t=1600ms
            const s2Hold = selectMapLayer(
                chicagoMap,
                { x: -300, y: -711, z: 600, headingDeg: 0, roomId: 5 },
                s1,
                1200,
            );
            expect(s2Hold.layerId).toBe('chicago-streets');

            const s2Switch = selectMapLayer(
                chicagoMap,
                { x: -300, y: -711, z: 600, headingDeg: 0, roomId: 5 },
                s1,
                1600,
            );
            expect(s2Switch.layerId).toBe('chicago-drains');

            // Shared staircase Room 14 breaks ties using Y coordinate
            const stairTop = selectMapLayer(
                chicagoMap,
                { x: 0, y: -50, z: -200, headingDeg: 0, roomId: 14 },
                null,
                3000,
            );
            expect(stairTop.layerId).toBe('chicago-streets');
            const stairBot = selectMapLayer(
                chicagoMap,
                { x: 0, y: -600, z: -200, headingDeg: 0, roomId: 14 },
                null,
                3000,
            );
            expect(stairBot.layerId).toBe('chicago-drains');
        });

        it('validates all 22 playable Perfect Dark stages, multi-floor SVG layers, landmarks, and non-monotonic objectives', () => {
            const playableLocs = Object.entries(pdManifest.locations).filter(([, loc]) =>
                Boolean(loc.map),
            );
            expect(playableLocs.length).toBe(22);

            for (const [locId, loc] of playableLocs) {
                const map = loc.map!;
                const [vbW, vbH] = map.viewBox;
                expect(map.layers.length, `No layers for ${locId}`).toBeGreaterThanOrEqual(1);

                for (const layer of map.layers) {
                    expect(floorplans.has(layer.svg), `Missing SVG ${layer.svg} for ${locId}`).toBe(
                        true,
                    );
                    expect(
                        layer.landmarks.length,
                        `Need >=3 landmarks on ${layer.id}`,
                    ).toBeGreaterThanOrEqual(3);

                    for (const lm of layer.landmarks) {
                        const p = worldToMapPoint(layer, {
                            x: lm.world[0],
                            y: lm.world[1],
                            z: lm.world[2],
                            headingDeg: 0,
                        });
                        expect(p.u, `${layer.id}:${lm.id} u=${p.u} out of bounds`).toBeGreaterThan(
                            15,
                        );
                        expect(p.u, `${layer.id}:${lm.id} u=${p.u} out of bounds`).toBeLessThan(
                            vbW - 15,
                        );
                        expect(p.v, `${layer.id}:${lm.id} v=${p.v} out of bounds`).toBeGreaterThan(
                            15,
                        );
                        expect(p.v, `${layer.id}:${lm.id} v=${p.v} out of bounds`).toBeLessThan(
                            vbH - 15,
                        );
                    }

                    const [l0, l1, l2] = firstThree(layer.landmarks);
                    const worldArea = signedTriangleArea2D(
                        { x: l0.world[0], y: l0.world[2] },
                        { x: l1.world[0], y: l1.world[2] },
                        { x: l2.world[0], y: l2.world[2] },
                    );
                    const uv0 = worldToMapPoint(layer, {
                        x: l0.world[0],
                        y: l0.world[1],
                        z: l0.world[2],
                        headingDeg: 0,
                    });
                    const uv1 = worldToMapPoint(layer, {
                        x: l1.world[0],
                        y: l1.world[1],
                        z: l1.world[2],
                        headingDeg: 0,
                    });
                    const uv2 = worldToMapPoint(layer, {
                        x: l2.world[0],
                        y: l2.world[1],
                        z: l2.world[2],
                        headingDeg: 0,
                    });
                    const svgArea = signedTriangleArea2D(
                        { x: uv0.u, y: uv0.v },
                        { x: uv1.u, y: uv1.v },
                        { x: uv2.u, y: uv2.v },
                    );
                    expect(Math.abs(svgArea), `Collinear landmarks on ${layer.id}`).toBeGreaterThan(
                        150,
                    );
                    expect(Math.sign(svgArea), `Mirrored orientation on ${layer.id}`).toBe(
                        Math.sign(worldArea),
                    );
                }
            }

            // Verify compiler-extracted objective & entry pins across Perfect Dark stages
            const defPins = pdManifest.locations.defection!.map!.layers.flatMap(l =>
                l.landmarks.filter(lm => lm.kind !== 'calibration'),
            );
            expect(
                defPins.some(lm => lm.kind === 'objective' && Boolean(lm.requiresObjective)),
            ).toBe(true);
            expect(defPins.some(lm => lm.kind === 'entry')).toBe(true);
        });
    },
);

describe.skipIf(!haveRom)('pickups', () => {
    it('PICKUPS-01: pins the pickups of every mission, each named once per floor in a declared category', () => {
        const { manifest } = extracted();
        const declared = (pack.catalogue.pinCategories ?? []).map(c => c.id);
        const seen = new Set<string>();
        for (const id of PD_SOLO_STAGE_IDS) {
            for (const layer of manifest.locations[id]?.map?.layers ?? []) {
                const pins = layer.landmarks.filter(l => l.id.startsWith('pickup_'));
                expect(new Set(pins.map(p => p.id)).size, layer.id).toBe(pins.length);
                for (const pin of pins) {
                    expect(declared, `${layer.id}:${pin.id}`).toContain(pin.category);
                    expect(pin.collectedBy, `${layer.id}:${pin.id}`).toBeDefined();
                    seen.add(pin.category ?? '');
                }
            }
        }
        expect([...seen].sort()).toEqual([...declared].sort());
    });
});

describe.skipIf(!haveRom)('routes', () => {
    it('ROUTES-01: leads from where Joanna starts to the pins of every stage', () => {
        const { manifest, navs, models } = extracted();
        const cutOff: Record<string, string[]> = {};
        const elsewhere: string[] = [];
        for (const id of PD_SOLO_STAGE_IDS) {
            const layers = manifest.locations[id]?.map?.layers ?? [];
            const graphs = Object.fromEntries(
                layers.map(l => [
                    l.id,
                    navs[l.id] ?? { schemaVersion: 1 as const, areas: [], links: [] },
                ]),
            );
            expect(navGraphProblems(graphs), id).toEqual([]);
            const pins = layers.flatMap(l => l.landmarks.map(p => ({ ...p, layer: l.id })));
            /* on one floor each, the one the app takes it to be on ("ref_" pins are per floor) */
            const listed = pins.filter(p => p.kind !== 'calibration').map(p => p.id);
            expect(listed, id).toEqual([...new Set(listed)]);
            /* a floor that draws the room of the ground a pin stands on */
            const bg = STAGES.find(s => s.locId === id)?.bg;
            const ground = groundOf(models, bg ?? '');
            for (const { id: pin, kind, world, layer } of pins) {
                const room = ground.roomAt([world[0], world[1], world[2]]);
                const drawing = layers.filter(l => room !== undefined && l.rooms?.includes(room));
                if (kind === 'calibration' || drawing.length === 0 || id === 'chicago') continue;
                elsewhere.push(...(drawing.some(l => l.id === layer) ? [] : [`${id} ${pin}`]));
            }
            const start = pins.find(p => p.id === 'entry_spawn' || p.id === 'spawn_alley');
            if (!start) throw new Error(`${id} has no entry pin`);
            /* "ref_" pins mark a room's middle, which can be a hole or a table */
            const lost = pins
                .filter(({ id: pin, world, layer }) => {
                    if (pin.startsWith('ref_')) return false;
                    /* to its own area, not to ground far above or below */
                    expect(gapAt(graphs, [layer, world]), `${id} ${pin}`).toBeLessThanOrEqual(1);
                    return way(graphs, [start.layer, start.world], [layer, world]) === null;
                })
                .map(p => p.id);
            if (lost.length > 0) cutOff[id] = [...new Set(lost)];
        }
        /* Chicago left out: its street pins are placed by hand, and two floors draw its stairs */
        expect(elsewhere).toEqual([]);
        /* Deep Sea's halves are joined by teleports, which the waypoints don't cross */
        const { deep_sea: deepSea, ...others } = cutOff;
        expect(deepSea).toContain('pin_obj_1');
        /* these stand on, or over, no ground the waypoints' ways come within 240 units of */
        expect(others).toEqual({
            villa: ['pin_obj_1'],
            g5_building: ['pin_obj_1_2'],
            infiltration: ['pin_obj_1'],
            escape: ['pin_obj_4'],
            air_force_one: ['pin_obj_0', 'pin_obj_1', 'enemy_2', 'enemy_3', 'enemy_22'],
            defense: ['pin_obj_0_2'],
            attack_ship: ['pin_obj_1', 'pin_obj_1_2', 'pin_obj_3', 'pin_obj_3_2'],
            skedar_ruins: ['pin_obj_1', 'pin_obj_4', 'enemy_21', 'enemy_22'],
        });
    }, 120_000);
});

/* The heights of a shaded floor at a spot of its map. */
function heightsAt({ triangles: t }: HeightsData, u: number, v: number): number[] {
    const found: number[] = [];
    for (let i = 0; i < t.length; i += 9) {
        const [ax = 0, ay = 0, a = 0, bx = 0, by = 0, b = 0, cx = 0, cy = 0, c = 0] = t.subarray(
            i,
            i + 9,
        );
        const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        const wb = ((u - ax) * (cy - ay) - (cx - ax) * (v - ay)) / area;
        const wc = ((bx - ax) * (v - ay) - (u - ax) * (by - ay)) / area;
        /* a little room: the map's numbers are kept in 32 bits */
        if (wb >= -1e-3 && wc >= -1e-3 && wb + wc <= 1 + 1e-3)
            found.push(a + wb * (b - a) + wc * (c - a));
    }
    return found;
}

describe.skipIf(!haveRom)('the shaded floors', () => {
    it("HEIGHTS-01: has ground at Joanna's height wherever the game's characters walk, on the floor they'd be on", () => {
        const { manifest, models, heights } = extracted();
        const file = (name: string) => unzipRare(models.get(name) ?? new Uint8Array());
        for (const { locId, bg, padCode } of STAGES) {
            const layers = manifest.locations[locId]?.map?.layers ?? [];
            const ground = groundOf(models, bg);
            let looked = 0;
            const missing = readWaypoints(file(`bgdata/bg_${padCode}_padsZ`)).flatMap(({ at }) => {
                const floor = ground.underPad(at);
                if (!floor) return [];
                const eyes = floor.height + 159;
                return layers
                    .filter(l => l.rooms?.includes(floor.tile.room))
                    .filter(layer => {
                        looked++;
                        const position = { x: at[0], y: eyes, z: at[2], headingDeg: 0 };
                        const { u, v } = worldToMapPoint(layer, position);
                        const shown = heights.get(layer.svg);
                        if (!shown) return true;
                        const off = heightsAt(shown, u, v).map(h => Math.abs(h - eyes));
                        /* a few tiles of four corners aren't quite flat: under a kerb's height off */
                        return !off.some(n => n < 25);
                    })
                    .map(l => `${l.id} ${at.join()}`);
            });
            expect(missing, locId).toEqual([]);
            expect(looked, locId).toBeGreaterThan(0);
        }
    }, 120_000);

    it('HEIGHTS-03: leaves ceilings out of every background that has them, and none of what the game’s characters walk on', () => {
        const { models } = extracted();
        const none: string[] = [];
        for (const { bg, padCode } of STAGES) {
            const all = new Ground(tilesOf(models, bg));
            const ground = groundOf(models, bg);
            if (ground.tiles.length === all.tiles.length) none.push(bg);
            const pads = unzipRare(models.get(`bgdata/bg_${padCode}_padsZ`) ?? new Uint8Array());
            for (const { at } of readWaypoints(pads))
                expect(ground.underPad(at)?.height, `${bg} ${at.join()}`).toBe(
                    all.underPad(at)?.height,
                );
        }
        /* every background has some but dataDyne's tower */
        expect([...new Set(none)]).toEqual(['ame']);
        /* the Institute's hangar: a catwalk wound as a ceiling is, which people walk on */
        expect(groundOf(models, 'dish').underPad([1507, -263, -411])?.height).toBe(-350);
    }, 60_000);

    it('HEIGHTS-04: draws walls on every floor', () => {
        const { heights, floorplans } = extracted();
        expect([...heights.keys()].sort()).toEqual([...floorplans].sort());
        for (const [svg, { walls }] of heights) expect(walls.length, svg).toBeGreaterThan(0);
    });
});

describe.skipIf(!haveRom)('item pictures', () => {
    it('INVPICS-01: draws every item, each different from every item of another model', () => {
        const { pictures } = extracted();
        expect([...pictures.keys()]).toEqual(Object.keys(ITEM_MODELS));
        const byPixels = new Map<string, string[]>();
        for (const [id, { pixels }] of pictures) {
            const covered = pixels.filter((v, i) => i % 4 === 3 && v > 0).length;
            /* the long, thin guns (the FarSight, the AR53) cover the least */
            expect(covered / (pixels.length / 4), id).toBeGreaterThan(0.05);
            const key = pixels.join();
            byPixels.set(key, [...(byPixels.get(key) ?? []), id]);
        }
        /* what the game shows one model for */
        expect([...byPixels.values()].filter(ids => ids.length > 1)).toEqual([
            ['tranquilizer', 'psychosis_gun'],
            ['eyespy', 'drugspy', 'bombspy'],
            ['rtracker', 'president_scanner'],
            ['comms_rider', 'tracer_bug'],
            [1, 2, 3, 4, 5, 6, 7, 8].map(n => `keycard_${n}`),
        ]);
    }, 60_000);

    it('leaves out something for each item with hidden parts', () => {
        const { models } = extracted();
        for (const [id, model] of Object.entries(ITEM_MODELS)) {
            if (!model.hidden) continue;
            const file = unzipRare(models.get(model.file) ?? new Uint8Array());
            const count = (hiddenParts: readonly number[]) =>
                readModelFaces(file, {
                    pose: poseOf(model),
                    hiddenParts,
                    hasSmallerCopies: () => false,
                }).length;
            for (const part of model.hidden)
                expect(modelParts(file), `${id} part ${part}`).toContain(part);
            expect(count(model.hidden), id).toBeLessThan(count([]));
        }
    });
});

describe.skipIf(!haveRom)('character pictures', () => {
    it('CHARPICS-01: draws each person and enemy different, the people’s heads all one size', () => {
        const { characters } = extracted();
        const refs = [...characters].filter(([id]) => /^(person|enemy)_/.test(id));
        expect(refs.map(([id]) => id)).toEqual([
            ...Object.keys(PERSON_MODELS).map(id => `person_${id}`),
            ...Object.keys(ENEMY_MODELS).map(id => `enemy_${id}`),
        ]);
        expect(new Set(refs.map(([, { pixels }]) => pixels.join())).size).toBe(refs.length);
        for (const [id, { pixels, width }] of refs) {
            const alpha = (x: number, y: number) => pixels[(y * width + x) * 4 + 3] ?? 0;
            const columns = Array.from({ length: width }, (_, i) => i);
            const covered = columns.flatMap(y => columns.filter(x => alpha(x, y) > 0)).length;
            expect(covered / width ** 2, id).toBeGreaterThan(0.2);
            const model = PERSON_MODELS[id.slice(7)];
            if (!model) continue;
            /* the crown just under the top edge, the body cut by the bottom one */
            const rows = columns.filter(y => columns.some(x => alpha(x, y) > 0));
            expect(rows[0], id).toBeLessThan(8);
            expect(rows.at(-1), id).toBe(width - 1);
        }
    });

    it('CHARPICS-02: gives a named person’s dot the picture Ref has of them', () => {
        const { characters } = extracted();
        for (const [label, id] of Object.entries(NAMED_ACTORS))
            expect(characters.get(actorLabelToSlug(label))?.pixels, label).toEqual(
                characters.get(`person_${id}`)?.pixels,
            );
    });
});

describe.skipIf(!haveRom)('game text', () => {
    it("VALUES-03: names each item as the game's weapon table does, but where a mission renames it", () => {
        const { manifest, models } = extracted();
        const names = readLangBank(models, 'gun', 'E');
        const plain = (name: string) => name.trim().toLowerCase();
        const others = GUN_TABLE.flatMap(([weapon, , entry]) => {
            const item = manifest.items[PD_WEAPON_IDS[weapon] ?? '']?.name ?? '';
            const theirs = names[entry] ?? '';
            return plain(theirs) === plain(item) ? [] : [[item, theirs.trim()]];
        });
        /* [ours, the table's]: as the mission's own text calls it, or (an empty name, the
         * necklace) ours, as the README's Verification says */
        expect(others).toEqual([
            ['Data Uplink / Reprogrammer', 'Data Uplink'],
            ['Presidential Scanner', 'President Scanner'],
            ['Alien Medpack', 'AutoSurgeon'],
            ['Lab Clothes', 'Disguise'],
            ['Stewardess Disguise', 'Disguise'],
            ['Research Data Disk', 'Research Tape'],
            ...[
                'Level 1 Key Card',
                'Level 2 Key Card',
                'Medlab 2 Key Card',
                'Op Room Key Card',
                'Door Key',
                'Lift Key Card',
                'Office Key Card',
            ].map(name => [name, 'Key Card']),
            ['Shield Tech Item', 'Shield'],
            ["De Vries' Necklace", 'Necklace'],
            ['Hammer', ''],
            ['Screwdriver', ''],
            ['Watch Laser', ''],
        ]);
    });

    it("OBJECTIVES-02: gives a pin the ROM's text its row in Missions has, but for the number", () => {
        const { manifest } = extracted();
        let pins = 0;
        for (const loc of Object.values(manifest.locations)) {
            for (const layer of loc.map?.layers ?? []) {
                for (const lm of layer.landmarks.filter(l => l.id.startsWith('pin_obj_'))) {
                    const rows = (loc.objectives ?? []).filter(o => o.id === lm.requiresObjective);
                    expect(rows.length, `${layer.id}:${lm.id}`).toBeGreaterThan(0);
                    for (const { label } of rows) expect(label).toMatch(/^[1-6]\. \S/);
                    expect(new Set(rows.map(o => o.label.slice(3)))).toEqual(new Set([lm.label]));
                    pins += 1;
                }
            }
        }
        expect(pins).toBeGreaterThan(50);
    });
});
