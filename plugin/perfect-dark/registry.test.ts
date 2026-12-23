import fs from 'node:fs';
import path from 'node:path';
import {
    filterHintGraph,
    GameManifestSchema,
    LocalManifestSchema,
    mergeLocalManifest,
    getActiveObjectivesForDifficulty,
    HintGraphSchema,
    type Catalogue,
    type GameState,
    variantShuffling,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { PD_WEAPON_IDS } from './ids.js';
import { PD_OBJECTIVE_TEXT } from './data/objective-text.js';
import { PD_ALL_STAGE_FLAGS } from './data/stage-flags.js';
import { STAGES } from './data/stages.js';
import { decodePerfectDarkSnapshot } from './decode.js';
import pdPack from './pack.js';

/*
 * The committed registry data (yarn registry:build), checked as the core's milestone tests
 * checked it: every stage listed, hints that name real objectives, flags and items. Moved from
 * the core's tests/milestone1.test.ts; its map checks run on the player's ROM (assets.rom.test.ts).
 */
const REGISTRY_DIR = path.resolve(__dirname, '../registry');

describe('stages and objectives', () => {
    const pdManifest = GameManifestSchema.parse(
        JSON.parse(
            fs.readFileSync(path.join(REGISTRY_DIR, 'games/perfect-dark/manifest.json'), 'utf8'),
        ),
    );

    it('labels each chip in words, with no decorative symbol before them (design rule 1)', () => {
        expect(pdManifest.chips?.length).toBeGreaterThan(0);
        for (const chip of pdManifest.chips ?? []) expect(chip.label, chip.id).toMatch(/^[A-Za-z]/);
    });

    it("lists every stage, with no map: the maps are built from the player's ROM", () => {
        for (const stage of STAGES) {
            expect(pdManifest.locations[stage.locId], stage.locId).toMatchObject({
                name: stage.title,
                act: stage.act,
            });
        }
        expect(Object.values(pdManifest.locations).filter(l => l.map)).toEqual([]);
    });

    it('VALUES-03: names each item as the game does, the same in the list and in a clue', () => {
        const { items } = pdManifest;
        for (const { id, label } of pdPack.catalogue.items) expect(items[id]?.name, id).toBe(label);
        const named = (id: string) => items[id]?.name;
        /* the ones a mission's setup file or the gun table names, by weapon number */
        expect([0x36, 0x37, 0x3b, 0x3d, 0x57].map(n => named(PD_WEAPON_IDS[n] ?? ''))).toEqual([
            'Data Uplink / Reprogrammer',
            'R-Tracker',
            'Explosives',
            'Comms Rider',
            'Briefcase',
        ]);
        expect(
            [0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x4b, 0x4c].map(n =>
                named(PD_WEAPON_IDS[n] ?? ''),
            ),
        ).toEqual([
            'Level 1 Key Card',
            'Level 2 Key Card',
            'Medlab 2 Key Card',
            'Op Room Key Card',
            'Key Card',
            'Door Key',
            'Lift Key Card',
            'Office Key Card',
        ]);
    });

    it('keeps the non-monotonic difficulty objectives', () => {
        // Non-monotonic difficulty objectives in Defection (obj_4 Agent-only) and Villa (obj_0 Agent/SA-only)
        expect(
            getActiveObjectivesForDifficulty(pdManifest, 'defection', 'agent').map(o => o.id),
        ).toEqual(['obj_4']);
        expect(
            getActiveObjectivesForDifficulty(pdManifest, 'defection', 'special_agent').map(
                o => o.id,
            ),
        ).toEqual(['obj_0', 'obj_1', 'obj_3', 'obj_5']);
        expect(
            getActiveObjectivesForDifficulty(pdManifest, 'defection', 'perfect_agent').map(
                o => o.id,
            ),
        ).toEqual(['obj_0', 'obj_1', 'obj_2', 'obj_3', 'obj_5']);

        expect(
            getActiveObjectivesForDifficulty(pdManifest, 'villa', 'agent').map(o => o.id),
        ).toContain('obj_0');
        expect(
            getActiveObjectivesForDifficulty(pdManifest, 'villa', 'special_agent').map(o => o.id),
        ).toContain('obj_0');
        expect(
            getActiveObjectivesForDifficulty(pdManifest, 'villa', 'perfect_agent').map(o => o.id),
        ).not.toContain('obj_0');
    });
});

/* Hints are withheld unless the pack's declared variant says items are where the game put them. */
const hintOpts = (state: GameState, catalogue: Catalogue) => ({
    shuffled: variantShuffling(state, catalogue) !== 'plain',
});

describe('Layer 1: Perfect Dark snapshot decoder & spoiler-safe gated hint filtering (C7, H3)', () => {
    const pdHints = HintGraphSchema.parse(
        JSON.parse(
            fs.readFileSync(path.join(REGISTRY_DIR, 'games/perfect-dark/hints.json'), 'utf8'),
        ),
    );

    const chicago = {
        timestamp: 1795685000000,
        frame: 420,
        stageNum: 0x1d, // STAGE_CHICAGO
        difficulty: 1, // DIFF_SA
        stageFlags: 0x00000800, // STAGEFLAG_TAXI_REPROGRAMMED
        missionsDone: null,
        tickMode: 1,
        inCutscene: 0,
        pauseMode: 0,
        health: 1.0,
        armour: 0.5,
        pos: { x: -1412, y: -75, z: 1930 },
        thetaDeg: 90,
        roomId: 78,
        equippedWeaponNum: 0x36, // WEAPON_DATAUPLINK: Chicago calls it the Reprogrammer
        weaponNums: [0x01, 0x04, 0x22, 0x36],
        ammo: null,
        objectiveStatuses: [1, 0, 0, 0, 0],
    };

    it('decodes Chicago Special Agent state and filters hints strictly by flags, difficulty & tier', () => {
        const state = decodePerfectDarkSnapshot(chicago);

        expect(state.locationId).toBe('chicago');
        expect(state.difficulty).toBe('special_agent');
        expect(state.flags.taxi_reprogrammed).toBe(true);
        expect(state.flags.diversion_created).toBe(false);
        expect(state.inventory).toContain('data_uplink');
        expect(state.objectives.obj_0).toBe('complete');

        const tier1Hints = filterHintGraph(pdHints, state, 1, { shuffled: false });
        const ids = tier1Hints.map(h => h.id);

        // Perfect Agent limo objective MUST be excluded on Special Agent
        expect(ids).not.toContain('chicago-obj1-limo-tracer-place');
        // Drop point obj_0 is already complete -> excluded
        expect(ids).not.toContain('chicago-obj0-drop-point');
        // Taxi is already reprogrammed -> "reprogram" hint excluded, "wait/head to street" hint active!
        expect(ids).not.toContain('chicago-obj3-diversion-reprogram');
        expect(ids).toContain('chicago-obj3-diversion-wait');
        expect(ids).toContain('chicago-obj2-escape-mine');

        // Tier 1 output MUST NOT leak Tier 2 or Tier 3 strings!
        for (const h of tier1Hints) {
            expect(h.availableTiers[1]).toBeTruthy();
            expect(h.availableTiers[2]).toBeUndefined();
            expect(h.availableTiers[3]).toBeUndefined();
        }

        // Randomizer variant disables static walkthrough hints completely
        expect(
            filterHintGraph(
                pdHints,
                { ...state, variant: 'randomizer' },
                3,
                hintOpts({ ...state, variant: 'randomizer' }, pdPack.catalogue),
            ),
        ).toEqual([]);
    });

    it('VALUES-03: offers the clue about the cab while Joanna holds what Chicago calls the Reprogrammer', () => {
        const holding = (weapon: number) => {
            const state = decodePerfectDarkSnapshot({
                ...chicago,
                stageFlags: 0,
                equippedWeaponNum: weapon,
                weaponNums: [0x01, weapon],
            });
            return filterHintGraph(pdHints, state, 3, { shuffled: false }).map(h => h.id);
        };
        expect(holding(0x36)).toContain('chicago-obj3-diversion-reprogram');
        expect(holding(0x37)).not.toContain('chicago-obj3-diversion-reprogram');
    });

    it('verifies full referential integrity of all 98+ hint nodes across all 22 locations', () => {
        const pdManifest = GameManifestSchema.parse(
            JSON.parse(
                fs.readFileSync(
                    path.join(REGISTRY_DIR, 'games/perfect-dark/manifest.json'),
                    'utf8',
                ),
            ),
        );
        const coveredLocs = new Set<string>();
        for (const h of pdHints.hints) {
            for (const locId of h.locationIds) {
                const loc = pdManifest.locations[locId];
                expect(loc, `Hint ${h.id} references unknown location ${locId}`).toBeDefined();
                coveredLocs.add(locId);

                const validObjs = new Set((loc?.objectives ?? []).map(o => o.id));
                for (const oid of [
                    ...(h.requires.objectivesIncomplete ?? []),
                    ...(h.requires.objectivesComplete ?? []),
                ]) {
                    expect(
                        validObjs.has(oid),
                        `Hint ${h.id} references invalid objective ${oid} in ${locId}`,
                    ).toBe(true);
                }

                const validFlags = new Set(Object.keys(PD_ALL_STAGE_FLAGS[locId] ?? {}));
                for (const fname of [...(h.requires.flags ?? []), ...(h.excludes.flags ?? [])]) {
                    expect(
                        validFlags.has(fname),
                        `Hint ${h.id} references unknown stage flag ${fname} in ${locId}`,
                    ).toBe(true);
                }
            }
            for (const item of [...(h.requires.inventory ?? []), ...(h.excludes.inventory ?? [])]) {
                expect(
                    pdManifest.items[item],
                    `Hint ${h.id} references unknown item ${item}`,
                ).toBeDefined();
            }
        }

        const playableLocIds = STAGES.map(s => s.locId);
        for (const lid of playableLocIds) {
            expect(coveredLocs.has(lid), `Playable location ${lid} has 0 hints in hints.json`).toBe(
                true,
            );
        }
    });
});

describe('game text', () => {
    const manifest = GameManifestSchema.parse(
        JSON.parse(
            fs.readFileSync(path.join(REGISTRY_DIR, 'games/perfect-dark/manifest.json'), 'utf8'),
        ),
    );

    it('stays out of the registry: objectives are numbered', () => {
        for (const [locId, loc] of Object.entries(manifest.locations)) {
            for (const o of loc.objectives ?? []) {
                expect(o.label, `${locId}.${o.id}`).toBe(`Objective ${Number(o.id.slice(4)) + 1}`);
            }
        }
    });

    it("comes from the player's ROM for exactly the registry's objectives, over its map", () => {
        for (const [locId, stage] of Object.entries(PD_OBJECTIVE_TEXT)) {
            const loc = manifest.locations[locId];
            expect(
                stage.objectives.map(({ id, minDifficulty, difficulties }) => ({
                    id,
                    minDifficulty,
                    difficulties,
                })),
            ).toEqual(
                (loc?.objectives ?? []).map(({ id, minDifficulty, difficulties }) => ({
                    id,
                    minDifficulty,
                    difficulties,
                })),
            );
            expect([stage.name, stage.act]).toEqual([loc?.name, loc?.act]);
        }
        const withObjectives = Object.entries(manifest.locations).filter(([, l]) => l.objectives);
        expect(withObjectives.map(([id]) => id).sort()).toEqual(
            Object.keys(PD_OBJECTIVE_TEXT).sort(),
        );

        /* what the extractor writes to local-assets/perfect-dark/manifest.json, merged by the web */
        const local = LocalManifestSchema.parse({
            schemaVersion: 1,
            locations: {
                defection: {
                    name: PD_OBJECTIVE_TEXT.defection?.name,
                    act: PD_OBJECTIVE_TEXT.defection?.act,
                    objectives: [
                        {
                            id: 'obj_0',
                            label: 'Made-up text',
                            minDifficulty: 'special_agent',
                            difficulties: ['special_agent'],
                        },
                    ],
                },
            },
        });
        const merged = mergeLocalManifest(manifest, local, '/local-assets/perfect-dark');
        expect(merged.locations.defection?.objectives?.[0]?.label).toBe('Made-up text');
        expect(merged.locations.defection?.map).toEqual(manifest.locations.defection?.map);
    });
});
