import fs from 'node:fs';
import path from 'node:path';
import {
    GameManifestSchema,
    LocalManifestSchema,
    mergeLocalManifest,
    selectMapLayer,
    signedTriangleArea2D,
    worldToMapPoint,
    type GameManifest,
    type InputFile,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { findLocalEnv } from '../../tools/local-env.mjs';
import { perfectDarkExtractor } from './assets.js';
import { PD_SOLO_STAGE_IDS } from './ids.js';
import pack from './pack.js';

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

let cache: { manifest: GameManifest; floorplans: Set<string> } | undefined;
function extracted(): { manifest: GameManifest; floorplans: Set<string> } {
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
    for (const { id } of ex.listAssets([input], 'files').assets) {
        for (const out of ex.buildAsset(id, [input])) {
            if (out.kind === 'location') locations[out.id] = out.location;
            else if (out.kind === 'floorplan') floorplans.add(`${LOCAL_BASE}/maps/${out.id}.svg`);
        }
    }
    const registry = GameManifestSchema.parse(
        JSON.parse(fs.readFileSync(REGISTRY_MANIFEST, 'utf8')),
    );
    const local = LocalManifestSchema.parse({ schemaVersion: 1, locations });
    cache = { manifest: mergeLocalManifest(registry, local, LOCAL_BASE), floorplans };
    return cache;
}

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

describe.skipIf(!haveRom)('game text', () => {
    it("labels the objectives with the ROM's text and the pins by number", () => {
        const { manifest } = extracted();
        const defection = manifest.locations.defection;
        expect(
            defection?.objectives?.map(o => o.label).every(l => !l.startsWith('Objective ')),
        ).toBe(true);
        for (const loc of Object.values(manifest.locations)) {
            for (const layer of loc.map?.layers ?? []) {
                for (const lm of layer.landmarks.filter(l => l.id.startsWith('pin_obj_'))) {
                    expect(lm.label, `${layer.id}:${lm.id}`).toMatch(/^Objective \d+$/);
                }
            }
        }
    });
});
