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
    type Position3D,
    navGraphProblems,
} from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { findLocalEnv } from '../../tools/local-env.mjs';
import { CHARACTERS_ASSET, perfectDarkExtractor, PICTURE_PARTS, PICTURES_ASSET } from './assets.js';
import { PD_SOLO_STAGE_IDS, PD_WEAPON_IDS } from './ids.js';
import pack from './pack.js';
import { gapAt, way } from './nav/find-way.js';
import { Ground, isOver, type FloorTile } from './nav/ground.js';
import { walkedGround } from './nav/walked.js';
import { extractBackground } from './map/background.js';
import { readTiles, readWalkTiles, readWaypoints } from './map/level-files.js';
import { HEAD } from './map/painted/brush.js';
import { paintedFloor, readLevel } from './map/painted/pictures.js';
import { floorsByStorey } from './map/storeys.js';
import { withoutCeilings } from './map/ceilings.js';
import { STAGES } from './data/stages.js';
import { ENEMY_MODELS, NAMED_ACTORS, PERSON_MODELS } from './pictures/character-models.js';
import { ITEM_MODELS, poseOf } from './pictures/item-models.js';
import { modelParts, readModelFaces } from './pictures/model.js';
import { GUN_TABLE } from './gun-table.js';
import { PD_ROMS, readFileTable, readLangBank, unzipRare } from './rom-files.js';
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
    /** the pictures of a part, by its id */
    pictureOf: (part: string) => Image[];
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
    const pictureOf = (id: string): Image[] =>
        ex.buildAsset(id, [input]).flatMap(o => (o.kind === 'image' ? [o] : []));
    const locations: Record<string, unknown> = {};
    const floorplans = new Set<string>();
    const pictures = new Map<string, Image>();
    const characters = new Map<string, Image>();
    const navs: Record<string, NavGraph> = {};
    const heights = new Map<string, HeightsData>();
    for (const { id } of ex.listAssets([input], 'files').assets) {
        /* the Map's pictures are looked at one at a time: together they are most of a gigabyte */
        if (id.startsWith('map-picture.')) continue;
        for (const out of ex.buildAsset(id, [input])) {
            if (out.kind === 'location') locations[out.id] = out.location;
            else if (out.kind === 'nav') navs[out.id] = out.graph;
            else if (out.kind === 'image' && id === PICTURES_ASSET) pictures.set(out.id, out);
            else if (out.kind === 'image' && id === CHARACTERS_ASSET) characters.set(out.id, out);
            else if (out.kind === 'image') throw new Error(`${id}: ${out.id} is no one's picture`);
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
        pictureOf,
    };
    return cache;
}

/** The ROM as the painter reads its textures. */
function textureRom() {
    if (romPath === undefined) throw new Error('N64_ROMS is not set');
    const bytes = new Uint8Array(fs.readFileSync(romPath));
    const input = {
        name: ROM_NAME,
        size: bytes.length,
        read: (o: number, n: number) => bytes.subarray(o, o + n),
    };
    const rom = readRom(input);
    const layout = PD_ROMS.get(rom.buildId);
    if (!layout) throw new Error(`${ROM_NAME} is not one the pack reads`);
    return { bytes: rom.bytes, layout };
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
            const isCut = layers.some(l => l.name.startsWith('Level '));
            const standsAt = isCut ? ground.standsOnStorey : ground.standsAt;
            for (const { id: pin, kind, world, layer } of pins) {
                const room = standsAt([world[0], world[1], world[2]])?.room;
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
            attack_ship: ['pin_obj_3', 'pin_obj_3_2', 'pin_obj_1', 'pin_obj_1_2'],
            skedar_ruins: ['pin_obj_1', 'pin_obj_4', 'enemy_21', 'enemy_22'],
        });
    }, 120_000);

    it("ROUTES-03: leads from no floor to another's calibration point, which is no place to go", () => {
        const { manifest, navs } = extracted();
        const led: string[] = [];
        let points = 0;
        for (const { locId } of STAGES) {
            const layers = manifest.locations[locId]?.map?.layers ?? [];
            for (const layer of layers)
                for (const { id, kind, world } of layer.landmarks) {
                    if (kind !== 'calibration') continue;
                    points++;
                    /* the small square a pin's area is, round the point */
                    const isRound = (loop: readonly number[]) =>
                        loop.length === 8 &&
                        loop.every((n, i) => Math.abs(Math.abs(n - world[i % 2 ? 2 : 0]) - 15) < 1);
                    const areas = navs[layer.id]?.areas ?? [];
                    for (const from of layers)
                        for (const { toLayer, to } of navs[from.id]?.links ?? [])
                            if (toLayer === layer.id && areas[to]?.loops.some(isRound))
                                led.push(`${from.id} to ${layer.id} ${id}`);
                }
        }
        expect(points).toBeGreaterThan(100);
        expect([...new Set(led)]).toEqual([]);
    }, 120_000);

    it('ROUTES-03: marks every way to another floor on ground of the floor it leaves', () => {
        const { manifest, navs, models } = extracted();
        const off: string[] = [];
        let ways = 0;
        for (const id of PD_SOLO_STAGE_IDS) {
            const layers = manifest.locations[id]?.map?.layers ?? [];
            const isCut = layers.some(l => l.name.startsWith('Level '));
            const { tiles } = groundOf(models, STAGES.find(s => s.locId === id)?.bg ?? '');
            for (const layer of layers) {
                const [low, high] = layer.yRange ?? [0, 0];
                /* as the shaded floor draws it: a storey is told by eyes, its ground 60 units over */
                const own = tiles.filter(
                    ({ room, middle: [, y] }) =>
                        layer.rooms?.includes(room) && (!isCut || (y + 60 >= low && y + 60 < high)),
                );
                for (const { a, b, kind, toLayer } of navs[layer.id]?.links ?? []) {
                    if (toLayer === undefined) continue;
                    ways++;
                    /* where the app marks it; two units of slack, as marks are in whole units and may be on
                     * a tile's very edge */
                    const at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
                    if (!own.some(tile => farFromEdge(tile, at) <= 2))
                        off.push(`${layer.id} to ${toLayer} ${kind} at ${at.join()}`);
                }
            }
        }
        expect(ways).toBeGreaterThan(1000);
        expect([...new Set(off)]).toEqual([]);
    }, 300_000);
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

/** Whether a pixel is the tint of ground nothing is painted on. */
function isPlain({ pixels, width }: Image, x: number, y: number): boolean {
    const o = (y * width + x) * 4;
    return [0, 1, 2].every(part => pixels[o + part] === [38, 41, 54][part]);
}

const isPainted = ({ pixels, width }: Image, x: number, y: number): boolean =>
    pixels[(y * width + x) * 4 + 3] === 255;

/** Whether anything is painted within some pixels of one. */
function isPaintedNear(picture: Image, x: number, y: number, by: number): boolean {
    for (let row = Math.max(0, y - by); row <= y + by; row++)
        for (let column = Math.max(0, x - by); column <= x + by; column++)
            if (Math.hypot(column - x, row - y) <= by && isPainted(picture, column, row))
                return true;
    return false;
}

/** How far a place is from a floor tile, by its corners' plane or its sides. */
function farFrom({ vertices, plane }: FloorTile, [x, y, z]: readonly number[]): number {
    const at = [x ?? 0, y ?? 0, z ?? 0] as const;
    if (isOver(vertices, at[0], at[2]))
        return Math.abs(plane[0] * at[0] + plane[1] * at[2] + plane[2] - at[1]);
    const sides = vertices.map((a, i) => {
        const b = vertices[(i + 1) % vertices.length] ?? a;
        const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
        const along = (at[0] - a.x) * dx + (at[1] - a.y) * dy + (at[2] - a.z) * dz;
        const share = Math.max(0, Math.min(1, along / (dx * dx + dy * dy + dz * dz || 1)));
        return Math.hypot(
            a.x + share * dx - at[0],
            a.y + share * dy - at[1],
            a.z + share * dz - at[2],
        );
    });
    return Math.min(...sides);
}

/** How far a spot is from a tile, seen from above; 0 over it. */
function farFromEdge({ vertices }: FloorTile, [x, z]: readonly [number, number]): number {
    if (isOver(vertices, x, z)) return 0;
    const sides = vertices.map((a, i) => {
        const b = vertices[(i + 1) % vertices.length] ?? a;
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const along = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1);
        const share = Math.max(0, Math.min(1, along));
        return Math.hypot(a.x + share * dx - x, a.z + share * dz - z);
    });
    return Math.min(...sides);
}

/** Whether a spot of the page is in a triangle, and not within a hair of its sides. */
function isWellIn(us: readonly number[], vs: readonly number[], u: number, v: number): boolean {
    const past = [0, 1, 2].map(i => {
        const [au = 0, bu = 0] = [us[i], us[(i + 1) % 3]];
        const [av = 0, bv = 0] = [vs[i], vs[(i + 1) % 3]];
        return ((bu - au) * (v - av) - (bv - av) * (u - au)) / Math.hypot(bu - au, bv - av);
    });
    return past.every(far => far > 0.01) || past.every(far => far < -0.01);
}

type Layers = NonNullable<GameManifest['locations'][string]['map']>['layers'];

/** The floor the app shows Joanna on, standing on some ground. */
function shownOn(
    layers: Layers,
    [x, , z]: readonly [number, number, number],
    { height, tile }: { height: number; tile: { room: number } },
): string {
    const at = { x, y: height + 159, z, headingDeg: 0, roomId: tile.room };
    return selectMapLayer({ viewBox: [1000, 950], hysteresisMs: 0, layers }, at, null, 0).layerId;
}

/** Whether a floor shows ground at a height, and none more than a step over it. */
function isOnTop(shown: HeightsData | undefined, layer: Layers[number], at: Position3D): boolean {
    const { u, v } = worldToMapPoint(layer, at);
    const found = shown ? heightsAt(shown, u, v) : [];
    return found.some(h => Math.abs(h - at.y) < 25) && found.every(h => h < at.y + 100);
}

describe.skipIf(!haveRom)('the shaded floors', () => {
    it("HEIGHTS-06: cuts the levels whose floors lie over themselves by storey, so that few of the characters' places are hidden, and puts every pin on its ground's storey", () => {
        const { manifest, models, heights } = extracted();
        const file = (name: string) => unzipRare(models.get(name) ?? new Uint8Array());
        const cut = new Set<string>();
        for (const { locId, bg, padCode } of STAGES) {
            const layers = manifest.locations[locId]?.map?.layers ?? [];
            if (!layers.some(l => l.name.startsWith('Level '))) continue;
            cut.add(bg);
            const ground = groundOf(models, bg);
            const places = readWaypoints(file(`bgdata/bg_${padCode}_padsZ`)).flatMap(({ at }) => {
                const floor = ground.underPad(at);
                return floor ? [{ at, floor }] : [];
            });
            const hidden = places.filter(({ at, floor }) => {
                const layer = layers.find(l => l.id === shownOn(layers, at, floor));
                const position = { x: at[0], y: floor.height + 159, z: at[2], headingDeg: 0 };
                return !layer || !isOnTop(heights.get(layer.svg), layer, position);
            });
            expect(hidden.length / places.length, locId).toBeLessThan(0.12);
            /* by the ground nearest it that isn't over its head, however the pack looks for it */
            const astray = layers.flatMap(layer =>
                layer.landmarks
                    .filter(l => l.kind !== 'calibration')
                    .flatMap(({ id, world }) => {
                        const near = ground.tiles
                            .filter(t => t.reach.y.min <= world[1] + 50)
                            .map(t => ({ y: t.middle[1], far: farFrom(t, world) }))
                            .reduce((best, t) => (t.far < best.far ? t : best));
                        /* a floor is told from 60 over its lowest ground */
                        const own = layers.find(
                            ({ yRange: [low, high] = [0, 0] }) =>
                                near.y + 60 >= low && near.y + 60 < high,
                        );
                        return own === layer ? [] : [`${layer.id} ${id}`];
                    }),
            );
            expect(astray, locId).toEqual([]);
        }
        expect([...cut].sort()).toEqual(['ame', 'dam', 'dish', 'lee', 'rit']);
    }, 120_000);

    it('DRAWN-01: draws the ground of every floor just where its outline has it, and little past it', () => {
        const { manifest, heights, pictureOf } = extracted();
        const [width, height] = [1000, 950];
        const MIDDLE = 0.25;
        for (const bg of new Set(STAGES.map(s => s.bg))) {
            const stages = STAGES.filter(s => s.bg === bg);
            const count = manifest.locations[stages[0]?.locId ?? '']?.map?.layers.length ?? 0;
            expect(count, bg).toBeGreaterThan(0);
            for (let n = 0; n < count; n++) {
                /* a part draws every fourth floor, each under every mission's id for it */
                const pictures = pictureOf(`map-picture.${bg}.${n % PICTURE_PARTS}`).slice(
                    Math.floor(n / PICTURE_PARTS) * stages.length,
                    (Math.floor(n / PICTURE_PARTS) + 1) * stages.length,
                );
                const layers = stages.map(s => manifest.locations[s.locId]?.map?.layers[n]);
                expect(pictures.map(p => p.id)).toEqual(layers.map(l => l?.id));
                const [picture] = pictures;
                const outline = heights.get(layers[0]?.svg ?? '');
                if (!picture || !outline) throw new Error(`${bg} ${n}: no picture or outline`);
                expect([picture.width, picture.height]).toEqual([width * 2, height * 2]);
                const alphaAt = (u: number, v: number) =>
                    picture.pixels[(Math.floor(v * 2) * width * 2 + Math.floor(u * 2)) * 4 + 3];
                /* the outline's ground at the middle of one pixel of the picture in each unit of the page */
                const isGround = new Uint8Array(width * height);
                const { triangles: t } = outline;
                for (let i = 0; i < t.length; i += 9) {
                    const us = [t[i] ?? 0, t[i + 3] ?? 0, t[i + 6] ?? 0];
                    const vs = [t[i + 1] ?? 0, t[i + 4] ?? 0, t[i + 7] ?? 0];
                    for (let v = Math.floor(Math.min(...vs)); v <= Math.max(...vs); v++)
                        for (let u = Math.floor(Math.min(...us)); u <= Math.max(...us); u++)
                            if (isWellIn(us, vs, u + MIDDLE, v + MIDDLE))
                                isGround[v * width + u] = 1;
                }
                /* 60 units of the world past it, and a unit of the page for the rounding */
                const past = Math.ceil(60 * (layers[0]?.affine[0] ?? 0)) + 1;
                let bare = 0;
                let [ground, plain] = [0, 0];
                let astray = 0;
                for (let v = 0; v < height; v++)
                    for (let u = 0; u < width; u++) {
                        const painted = alphaAt(u + MIDDLE, v + MIDDLE) === 255;
                        if (isGround[v * width + u]) {
                            bare += painted ? 0 : 1;
                            ground++;
                            plain += isPlain(picture, 2 * u, 2 * v) ? 1 : 0;
                        } else if (painted) {
                            let near = false;
                            for (let y = Math.max(0, v - past); y <= v + past && !near; y++)
                                near = isGround
                                    .subarray(
                                        y * width + Math.max(0, u - past),
                                        y * width + u + past + 1,
                                    )
                                    .includes(1);
                            astray += near ? 0 : 1;
                        }
                    }
                expect([bare, astray], `${bg} ${n}`).toEqual([0, 0]);
                /* painted by the rooms, not left the tint of bare ground */
                /* the Skedar Ruins' lower floor is one ledge the rooms leave bare */
                if (ground > 1000) expect(plain / ground, `${bg} ${n}`).toBeLessThan(0.1);
            }
        }
        /* a slow synchronous test, not a budget: every picture drawn and looked over */
    }, 600_000);

    it('DRAWN-04: has painted ground under Joanna wherever the game’s characters walk, and under or beside every pin', () => {
        const { manifest, models, pictureOf } = extracted();
        const file = (name: string) => unzipRare(models.get(name) ?? new Uint8Array());
        const unpainted: string[] = [];
        const farOff: string[] = [];
        let [walked, plain] = [0, 0];
        for (const bg of new Set(STAGES.map(s => s.bg))) {
            const pictures = new Map(
                Array.from({ length: PICTURE_PARTS }, (_, part) => part)
                    .flatMap(part => pictureOf(`map-picture.${bg}.${part}`))
                    .map(picture => [picture.id, picture]),
            );
            const ground = groundOf(models, bg);
            for (const { locId, padCode } of STAGES.filter(s => s.bg === bg)) {
                const layers = manifest.locations[locId]?.map?.layers ?? [];
                /* the picture of a floor, and the pixel of it a place is on */
                const spotOn = (id: string, [x, y, z]: readonly [number, number, number]) => {
                    const layer = layers.find(l => l.id === id);
                    const picture = pictures.get(id);
                    if (!layer || !picture) throw new Error(`${id}: no floor or picture`);
                    const { u, v } = worldToMapPoint(layer, { x, y, z, headingDeg: 0 });
                    return [picture, Math.floor(u * 2), Math.floor(v * 2)] as const;
                };
                for (const { at } of readWaypoints(file(`bgdata/bg_${padCode}_padsZ`))) {
                    const floor = ground.underPad(at);
                    if (!floor) continue;
                    const spot = spotOn(shownOn(layers, at, floor), at);
                    walked++;
                    if (!isPainted(...spot)) unpainted.push(`${locId} ${at.join()}`);
                    else if (isPlain(...spot)) plain++;
                }
                for (const { id, landmarks } of layers)
                    for (const { id: pin, kind, world } of landmarks) {
                        if (kind === 'calibration') continue;
                        /* what hangs on a wall or lies off the ground is no farther from it than
                         * its own pin is wide */
                        const [picture, x, y] = spotOn(id, world);
                        if (!isPaintedNear(picture, x, y, 16)) farOff.push(`${id} ${pin}`);
                    }
            }
        }
        expect(walked).toBeGreaterThan(1000);
        expect(unpainted).toEqual([]);
        expect(farOff).toEqual([]);
        /* spots no room paints, and what the game has black: the Institute's grid floor */
        expect(plain / walked).toBeLessThan(0.02);
        /* a slow synchronous test, not a budget: every picture drawn */
    }, 600_000);

    it('DRAWN-04: paints the ground the characters stand on, or other ground they walk over it, never a roof', () => {
        const { manifest, models } = extracted();
        const packed = (name: string) => models.get(name) ?? new Uint8Array();
        const file = (name: string) => unzipRare(packed(name));
        const roofs: string[] = [];
        const astray: string[] = [];
        for (const bg of new Set(STAGES.map(s => s.bg))) {
            const stages = STAGES.filter(s => s.bg === bg);
            const ground = groundOf(models, bg);
            const traced = extractBackground(bg, readTiles(file(`bgdata/bg_${bg}_tilesZ`)));
            const bgi = { ...traced, clusters: floorsByStorey(bg, traced, ground) };
            const waypoints = stages.map(s => readWaypoints(file(`bgdata/bg_${s.padCode}_padsZ`)));
            const walked = walkedGround(ground, waypoints.flat());
            const level = readLevel(
                { bgi, ground, waypoints: waypoints.flat() },
                packed(`bgdata/bg_${bg}.seg`),
                textureRom(),
            );
            for (const floor of bgi.clusters.keys()) {
                const { crop, shown } = paintedFloor(level, floor);
                stages.forEach(({ locId }, s) => {
                    const layers = manifest.locations[locId]?.map?.layers ?? [];
                    const layer = layers[floor];
                    if (!layer) throw new Error(`${locId} has no floor ${floor}`);
                    /* how far what is painted at a place is over the height given, and the ground it is of */
                    const paintedAt = ([x, , z]: readonly [number, number, number], y: number) => {
                        const { u, v } = worldToMapPoint(layer, { x, y, z, headingDeg: 0 });
                        const i =
                            (Math.floor(v * 2) - crop.y) * crop.width + Math.floor(u * 2) - crop.x;
                        const top = shown.ground[i] ?? NaN;
                        const height = shown.painted[i] ?? -Infinity;
                        return {
                            over: (height === -Infinity ? top : height) - y,
                            /* a pixel is some units across: its ground can end beside the place */
                            isWalked: [-15, 0, 15].some(dx =>
                                [-15, 0, 15].some(dz => {
                                    const under = ground.under([x + dx, top, z + dz], 30, 30);
                                    return under !== null && walked.has(under.tile);
                                }),
                            ),
                        };
                    };
                    let [places, hidden] = [0, 0];
                    for (const { at } of waypoints[s] ?? []) {
                        const under = ground.underPad(at);
                        if (!under || shownOn(layers, at, under) !== layer.id) continue;
                        places++;
                        const { over, isWalked } = paintedAt(at, under.height);
                        if (Math.abs(over) <= HEAD) continue;
                        hidden++;
                        if (!isWalked || over < 0) roofs.push(`${layer.id} ${at.join()}`);
                    }
                    /* a floor a quarter of which lies under itself is cut in two (HEIGHTS-06) */
                    expect(hidden / Math.max(1, places), layer.id).toBeLessThanOrEqual(0.25);
                    for (const { id, kind, world } of layer.landmarks) {
                        if (kind === 'calibration') continue;
                        const at = [world[0], world[1], world[2]] as const;
                        const under = ground.under([at[0], at[1] + 50, at[2]], 0, 10_000);
                        if (!under) continue;
                        const { over, isWalked } = paintedAt(at, under.height);
                        if (over < -HEAD || (over > HEAD && !isWalked))
                            astray.push(`${layer.id} ${id}`);
                    }
                });
            }
        }
        expect(roofs).toEqual([]);
        /* a pickup over a gap down to the foot of dataDyne's tower, in two missions, and the Villa's objective on a
         * roof no waypoint leads to, over a room they walk */
        expect(astray.sort()).toEqual([
            'defection-ame-s3 pickup_467',
            'mbr-ame-s3 pickup_440',
            'villa-eld-l2 pin_obj_1',
        ]);
        /* a slow synchronous test, not a budget: every floor painted */
    }, 900_000);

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
                    .filter(l => l.id === shownOn(layers, at, floor))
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
