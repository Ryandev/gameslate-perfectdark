import fs from 'node:fs';
import path from 'node:path';
import {
    createEvaluationContext,
    evaluate,
    namesMatcher,
    referenceFound,
    spoilerProblems,
    spoilerView,
    type GameState,
    type ReferenceEntry,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { decodePerfectDarkSnapshot, type PerfectDarkRawSnapshot } from './decode.js';
import { fakePdProcess } from './fake-pd.js';
import { PD_ENEMIES, PD_PEOPLE, type PdStoryStage } from './manual-text.js';
import { PD_STORY_ORDER, PD_STORY_SECTION_ID, storyEntryId } from './manual.js';
import { PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';
import pack from './pack.js';
import { readMissionsDone } from './source.js';

const cat = pack.catalogue;
const section = (id: string) => {
    const s = cat.reference.find(x => x.id === id);
    if (!s) throw new Error(`no Ref section ${id}`);
    return s;
};
const MANUAL_SECTIONS = ['backstory', PD_STORY_SECTION_ID, 'people', 'how_to_play', 'enemies'];
const manual = () => cat.reference.filter(s => MANUAL_SECTIONS.includes(s.id));
const allEntries = () => manual().flatMap(s => s.entries);
const story = () => section(PD_STORY_SECTION_ID).entries;
const texts = (e: ReferenceEntry) => [
    e.title,
    e.summary ?? '',
    e.where ?? '',
    ...(e.notes ?? []),
    ...(e.rows ?? []).flatMap(r => [r.label, r.detail]),
];

/* the campaign's missions in play order, by solo stage index, written out here, not read from
 * ids.ts or manual.ts */
const CAMPAIGN: readonly PdStoryStage[] = [
    'defection',
    'investigation',
    'extraction',
    'villa',
    'chicago',
    'g5_building',
    'infiltration',
    'rescue',
    'escape',
    'air_base',
    'air_force_one',
    'crash_site',
    'pelagic_ii',
    'deep_sea',
    'defense',
    'attack_ship',
    'skedar_ruins',
];

/* Joanna in a mission (Chicago), as the live pack reads her */
const inStage: PerfectDarkRawSnapshot = {
    timestamp: 0,
    frame: 0,
    stageNum: 0x1d,
    difficulty: 0,
    stageFlags: 0,
    missionsDone: null,
    tickMode: 1,
    inCutscene: 0,
    pauseMode: 0,
    health: 1,
    armour: 0,
    pos: null,
    thetaDeg: 0,
    roomId: undefined,
    equippedWeaponNum: 0x02,
    weaponNums: [0x02],
    ammo: null,
    objectiveStatuses: [],
};

/* a save with these missions done, decoded from fake memory as the live pack reads g_GameFile:
 * each mission by a best time on Agent, Special Agent or Perfect Agent or a co-op win on Agent or
 * Special Agent, in turn, so the sweep runs through every way a save marks one done */
const SAVE_AT = 0x100000n;
function save(done: readonly PdStoryStage[]): GameState {
    const p = fakePdProcess(SAVE_AT, O.gamefile.size, new Map());
    const coop = [0, 0];
    for (const stage of done) {
        const index = CAMPAIGN.indexOf(stage);
        const way = index % 5;
        if (way < 3) {
            p.i16(SAVE_AT + BigInt(O.gamefile.besttimes + (index * 3 + way) * 2), 300);
        } else {
            coop[way - 3] = (coop[way - 3] ?? 0) | (1 << index);
        }
    }
    coop.forEach((bits, d) => p.u32(SAVE_AT + BigInt(O.gamefile.coopcompletions + d * 4), bits));
    const missionsDone = readMissionsDone(p.memory, SAVE_AT);
    if (!missionsDone) throw new Error('no read');
    return decodePerfectDarkSnapshot({ ...inStage, missionsDone });
}
/* the state on the title, where the save isn't read: seeded with every mission done, so a
 * missing gate would open every part */
const onTitle = (): GameState =>
    decodePerfectDarkSnapshot({
        ...inStage,
        stageNum: 0,
        missionsDone: Array.from({ length: 21 }, () => true),
    });

const reveal = (e: ReferenceEntry, s: GameState) =>
    e.revealWhen ? evaluate(e.revealWhen, s, createEvaluationContext(cat, s)) : 'met';
const views = (e: ReferenceEntry, s: GameState) => {
    const ctx = createEvaluationContext(cat, s);
    return (['found', 'left', 'all'] as const).map(level =>
        spoilerView(level, {
            found: referenceFound(e, s, ctx),
            safe: e.revealWhen ? evaluate(e.revealWhen, s, ctx) : undefined,
            kind: 'title',
        }),
    );
};
const opened = (s: GameState) =>
    story()
        .filter(e => reveal(e, s) === 'met')
        .map(e => e.id);

/* the playthrough, a mission a step */
const steps: GameState[] = CAMPAIGN.map((_, i) => save(CAMPAIGN.slice(0, i))).concat(
    save(CAMPAIGN),
);

describe("PDREF-01: Ref reads like the game's manual", () => {
    it('PDREF-01: has the manual’s five sections first, in a manual’s order, then the tables', () =>
        expect(cat.reference.map(s => s.id)).toEqual([
            ...MANUAL_SECTIONS,
            'difficulties',
            'gadgets_guide',
        ]));

    it('PDREF-01: leaves no TODO in any entry', () =>
        expect(
            manual()
                .flatMap(s => [s.title, s.intro ?? '', ...s.entries.flatMap(texts)])
                .filter(t => /TODO/.test(t)),
        ).toEqual([]));

    it('PDREF-01: draws no text that names a person, enemy or part before it is shown', () =>
        expect(spoilerProblems(cat)).toEqual([]));

    it('PDREF-01: gives every person and enemy a Where line and a one-line summary that doesn’t repeat its name', () => {
        const titled = [...section('people').entries, ...section('enemies').entries];
        expect(titled).toHaveLength(PD_PEOPLE.length + PD_ENEMIES.length);
        for (const e of titled) {
            expect(e.where, e.id).toBeTruthy();
            expect(e.summary, e.id).toMatch(/^[^\n]{1,90}$/);
            const name = (e.title.split(',')[0] ?? e.title).replace(/^The /, '').trim();
            expect(e.summary?.toLowerCase(), e.id).not.toContain(name.toLowerCase());
        }
    });

    /* a section held back is titled, introduced and counted to tell nothing (the build skill):
     * pinned as drawn, so a reworded heading needs a reviewer */
    it('PDREF-01: titles and introduces the held-back sections without a twist, and counts none', () => {
        expect(
            ['story_so_far', 'people', 'enemies'].map(id => {
                const s = section(id);
                return [s.title, s.intro, s.badge];
            }),
        ).toEqual([
            [
                'The Story So Far',
                'Each part opens once its mission is complete in the loaded save.',
                '',
            ],
            [
                'Characters',
                'Those in Joanna’s first briefing are named from the start; the rest once the mission they are met in is complete.',
                '',
            ],
            [
                'Enemies',
                'dataDyne’s own guards from the start; the rest once the mission they are first met in is complete.',
                '',
            ],
        ]);
    });

    it('PDREF-01: the README’s Caveats name the story’s read as untested', () => {
        const readme = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8');
        const caveats = readme.slice(
            readme.indexOf('\n## Caveats\n'),
            readme.indexOf('\n## Limitations\n'),
        );
        expect(readme.indexOf('\n## Caveats\n')).toBeGreaterThan(0);
        expect(caveats).toMatch(/\*\*The Ref manual's story \(untested\):\*\*/);
        expect(caveats).toContain('(#limitations)');
    });
});

describe('PDREF-02: the story so far opens mission by mission', () => {
    it('PDREF-02: tells one part per campaign mission, in play order', () => {
        expect(PD_STORY_ORDER).toEqual(CAMPAIGN);
        expect(story().map(e => e.id)).toEqual(CAMPAIGN.map(storyEntryId));
    });

    it('PDREF-02: on the title, every part is "?" at level 2 and left out at level 1', () => {
        expect(story()).toHaveLength(17);
        for (const e of story()) {
            expect(reveal(e, onTitle()), e.id).toBe('unknown');
            expect(views(e, onTitle()), e.id).toEqual(['withheld', 'masked', 'shown']);
        }
    });

    it.each(CAMPAIGN)(
        'PDREF-02: %s’s part opens alone once it is done, and stays back with every other done',
        stage => {
            expect(opened(save([stage]))).toEqual([storyEntryId(stage)]);
            expect(opened(save(CAMPAIGN.filter(s => s !== stage)))).not.toContain(
                storyEntryId(stage),
            );
        },
    );

    it('PDREF-02: opens the parts in order over a playthrough, each staying open', () => {
        steps.forEach((s, i) =>
            expect(opened(s), `step ${i}`).toEqual(CAMPAIGN.slice(0, i).map(storyEntryId)),
        );
    });
});

describe('PDREF-03, PDREF-05: characters and enemies are named once the story reaches them', () => {
    /* pinned as literals, not through the lookup manual.ts makes */
    const PEOPLE_MET: Readonly<Record<string, PdStoryStage | null>> = {
        joanna: null,
        carrington: null,
        caroll: null,
        cassandra: null,
        trent: 'g5_building',
        blonde: 'g5_building',
        president: 'g5_building',
        jonathan: 'infiltration',
        elvis: 'rescue',
    };
    const ENEMIES_MET: Readonly<Record<string, PdStoryStage | null>> = {
        'datadyne-guards': null,
        bodyguards: 'extraction',
        'area51-guards': 'infiltration',
        interceptors: 'infiltration',
        'nsa-men': 'air_base',
        skedar: 'crash_site',
        'skedar-leader': 'skedar_ruins',
    };

    it('PDREF-03: lists each person with the mission they are first met in', () =>
        expect(Object.fromEntries(PD_PEOPLE.map(p => [p.id, p.metIn]))).toEqual(PEOPLE_MET));

    it('PDREF-05: lists each enemy with the mission it is first met in', () =>
        expect(Object.fromEntries(PD_ENEMIES.map(e => [e.id, e.metIn]))).toEqual(ENEMIES_MET));

    const checkNamedFrom = (
        sectionId: string,
        prefix: string,
        met: Readonly<Record<string, PdStoryStage | null>>,
    ) => {
        for (const [id, stage] of Object.entries(met)) {
            const e = section(sectionId).entries.find(x => x.id === `${prefix}${id}`);
            if (!e) throw new Error(`no entry for ${id}`);
            steps.forEach((s, i) => {
                const reached = stage === null || CAMPAIGN.slice(0, i).includes(stage);
                expect(reveal(e, s), `${id} at step ${i}`).toBe(reached ? 'met' : 'unmet');
            });
            if (stage !== null)
                expect(views(e, onTitle()), id).toEqual(['withheld', 'masked', 'shown']);
            else expect(views(e, onTitle()), id).toEqual(['shown', 'shown', 'shown']);
        }
    };

    it('PDREF-03: names each person once their mission is done, and keeps them named after', () =>
        checkNamedFrom('people', 'person_', PEOPLE_MET));

    it('PDREF-05: names each enemy once its mission is done, and keeps it named after', () =>
        checkNamedFrom('enemies', 'enemy_', ENEMIES_MET));

    /* a gated name is also met bare ("Blonde", "Easton"), which a test by the full title passes:
     * written out here, not derived from the titles */
    const BARE_NAMES: Readonly<Record<string, readonly string[]>> = {
        person_trent: ['Trent', 'Easton'],
        person_blonde: ['Blonde'],
        person_president: ['President'],
        person_jonathan: ['Jonathan'],
        person_elvis: ['Elvis', 'Maian'],
        enemy_bodyguards: ['bodyguards'],
        'enemy_area51-guards': ['Area 51'],
        enemy_interceptors: ['interceptor'],
        'enemy_nsa-men': ['NSA men'],
        enemy_skedar: ['Skedar'],
        'enemy_skedar-leader': ['Skedar leader'],
    };

    it('PDREF-03: knows the bare names of every gated person and enemy', () =>
        expect(
            [...section('people').entries, ...section('enemies').entries]
                .filter(e => e.revealWhen && !BARE_NAMES[e.id])
                .map(e => e.id),
        ).toEqual([]));

    it('PDREF-03: at every step, no entry shown names a person, enemy or part not reached there', () => {
        const gated = allEntries().filter(e => e.revealWhen !== undefined);
        steps.forEach((s, i) => {
            const shown = allEntries().filter(e => reveal(e, s) === 'met');
            for (const h of gated.filter(e => reveal(e, s) !== 'met')) {
                const named = namesMatcher([h.title, ...(BARE_NAMES[h.id] ?? [])]);
                for (const e of shown)
                    for (const t of texts(e))
                        expect(named(t), `step ${i}: ${e.id} names ${h.id}: ${t}`).toBe(false);
            }
        });
    });

    /* the twists and the later places, which no entry shown from the start may name */
    const TWIST_WORDS =
        /\b(Skedar|Maian|alien|Elvis|Trent|Easton|Blonde|President|clone|Cetan|Area 51|Pelagic|artificial|AI)\b/i;

    it('PDREF-03: no entry shown from the start names a twist or a later place', () => {
        for (const e of allEntries().filter(x => x.revealWhen === undefined))
            for (const t of texts(e)) expect(t, `${e.id}: ${t}`).not.toMatch(TWIST_WORDS);
    });
});

describe('PDREF-04: How to Play gives the N64 controller’s default layout', () => {
    const how = () => section('how_to_play').entries;

    it('PDREF-04: is drawn at every level from the start', () => {
        for (const e of [...how(), ...section('backstory').entries])
            expect(views(e, onTitle()), e.id).toEqual(['shown', 'shown', 'shown']);
    });

    it('PDREF-04: names the N64’s buttons, never a keyboard, a mouse or another pad', () => {
        const controls = how().find(e => e.id === 'how_controls');
        expect(controls?.rows?.map(r => r.label)).toEqual(
            expect.arrayContaining(['Control Stick', 'Z Button', 'A Button', 'B Button', 'Start']),
        );
        for (const t of how().flatMap(texts))
            expect(t, t).not.toMatch(/keyboard|mouse|\bkey\b|Xbox|trigger|bumper|stick click/i);
    });
});
