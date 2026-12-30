import type { Condition, ReferenceEntry, ReferenceSection } from '@mabelguide/sdk';
import { missionDoneFlag } from './ids.js';
import { ENEMY_MODELS, PERSON_MODELS } from './pictures/character-models.js';
import {
    PD_BACKSTORY,
    PD_ENEMIES,
    PD_HOW_TO_PLAY,
    PD_PEOPLE,
    PD_STORY,
    type PdMet,
    type PdStoryStage,
} from './manual-text.js';

/*
 * The Ref page read like a game's manual (the maintainer, 2026-12-21: "think of [the Ref page] a
 * little like the manuals that used to come with some games"): the backstory, the story so far,
 * the characters, how to play and the enemies. The text is manual-text.ts; this file says when each
 * entry is safe to show.
 *
 * Each part of the story opens once the loaded save has its mission complete, on any difficulty,
 * solo or co-op (`done-<stage>`, read from g_GameFile in a mission: source.ts, decode.ts), and so do
 * the people and enemies first met in it. The read is offsetof-proven but not yet seen on a screen
 * (README, Caveats). Outside a mission the save isn't read, so every gated entry reads unknown
 * there: a "?" with a Reveal.
 */

/** The campaign's missions, in the order the game plays them (g_SoloStages, mainmenu.c). The four
 * special assignments are left out: their stories retell the campaign from the other side. */
export const PD_STORY_ORDER: readonly PdStoryStage[] = [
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

const done = (stage: PdStoryStage): Condition => ({ flag: missionDoneFlag(stage) });
const withReveal = (stage: PdStoryStage | null) => (stage ? { revealWhen: done(stage) } : {});

export const PD_STORY_SECTION_ID = 'story_so_far';
export const storyEntryId = (stage: PdStoryStage) => `story_${stage}`;
export const personEntryId = (p: Pick<PdMet, 'id'>) => `person_${p.id}`;
export const enemyEntryId = (e: Pick<PdMet, 'id'>) => `enemy_${e.id}`;

/* the entry's own id is its picture's: character-pictures.ts draws it on the player's PC. A gated
 * entry's picture is hidden with its name */
function metEntry(m: PdMet, id: string, pictured: boolean): ReferenceEntry {
    return {
        id,
        title: m.title,
        summary: m.summary,
        where: m.where,
        ...(pictured ? { icon: id } : {}),
        ...(m.notes ? { notes: [...m.notes] } : {}),
        ...withReveal(m.metIn),
    };
}

/** The manual's sections, in the order a manual reads. The three that hold gated entries draw no
 * count: "0/17" would tell how far the story goes. */
export function manualSections(): ReferenceSection[] {
    return [
        {
            id: 'backstory',
            title: 'Backstory',
            entries: PD_BACKSTORY.map(b => ({
                id: `backstory_${b.id}`,
                title: b.title,
                summary: b.summary,
                notes: [...b.notes],
            })),
        },
        {
            id: PD_STORY_SECTION_ID,
            title: 'The Story So Far',
            badge: '',
            intro: 'Each part opens once its mission is complete in the loaded save.',
            entries: PD_STORY_ORDER.map(stage => {
                const t = PD_STORY[stage];
                return {
                    id: storyEntryId(stage),
                    title: t.title,
                    summary: t.summary,
                    notes: [...t.notes],
                    revealWhen: done(stage),
                };
            }),
        },
        {
            id: 'people',
            title: 'Characters',
            badge: '',
            intro: 'Those in Joanna’s first briefing are named from the start; the rest once the mission they are met in is complete.',
            entries: PD_PEOPLE.map(p =>
                metEntry(p, personEntryId(p), Object.hasOwn(PERSON_MODELS, p.id)),
            ),
        },
        {
            id: 'how_to_play',
            title: 'How to Play',
            pad: 'n64',
            intro: 'The Nintendo 64 controller in its default layout, and the game’s rules, all from the start.',
            entries: PD_HOW_TO_PLAY.map(h => ({
                id: `how_${h.id}`,
                title: h.title,
                ...(h.summary ? { summary: h.summary } : {}),
                ...(h.rows ? { rows: h.rows.map(r => ({ ...r })) } : {}),
                ...(h.notes ? { notes: [...h.notes] } : {}),
            })),
        },
        {
            id: 'enemies',
            title: 'Enemies',
            badge: '',
            intro: 'dataDyne’s own guards from the start; the rest once the mission they are first met in is complete.',
            entries: PD_ENEMIES.map(e =>
                metEntry(e, enemyEntryId(e), Object.hasOwn(ENEMY_MODELS, e.id)),
            ),
        },
    ];
}

export const PD_MANUAL: ReferenceSection[] = manualSections();
