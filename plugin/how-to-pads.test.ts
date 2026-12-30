import { padProblems, padSets, padUses, type GamePack } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import plugin from './live.js';

/*
 * How to Play's rows on the game's pad (the core's docs/specs/pad-ref.md, #537): each row says in
 * words which buttons it takes, and in ids for the drawing (`buttons`, `with`). The words are what
 * the sources were read for, so the ids are checked against them. The same test is in every plugin
 * repo with a pad; only what's above `howTo` is the repo's own.
 */

const PAD = 'n64';

/** The words a row uses for a button, and the pad's ids for it. */
const BUTTON_WORDS: ReadonlyArray<readonly [RegExp, ...string[]]> = [
    [/\bControl Stick\b/, 'stick'],
    [/\bC Buttons up and down\b|\bup C Button\b/, 'cup'],
    [/\bC Buttons up and down\b|\bdown C Button\b/, 'cdown'],
    [/\bC Buttons left and right\b|\bsideways C Button\b/, 'cleft', 'cright'],
    [/\bStart\b/, 'start'],
    [/\bA\b/, 'A'],
    [/\bB\b/, 'B'],
    [/\bZ\b/, 'Z'],
    [/\bL\b/, 'L'],
    [/\bR\b/, 'R'],
];

/** The words that say a button is held. */
const HOLDING = /\b(hold|held|holding|let go|lets? go)\b/i;

interface PadNotes {
    /** the pads drawn: `shared`, or one for each entry with moves of its own */
    sets: string[];
    /** the buttons held while another is pressed, by entry and label */
    heldWith?: Record<string, string[]>;
    /** a button a row's words mention that the row isn't for, by entry and label */
    unjoined?: Record<string, string[]>;
    /** entries, or an entry's rows, that are about no button */
    withoutButtons?: string[];
    /** rows whose words say "hold" of something but the button */
    notHeld?: string[];
}
const GAMES: Readonly<Record<string, PadNotes>> = {
    'perfect-dark': {
        sets: ['shared'],
        heldWith: {
            'how_controls/A and B Buttons together': ['A'],
            'how_aiming/Look round a corner': ['R'],
            'how_crouching/Crouch': ['R'],
            'how_crouching/Stand again': ['R'],
        },
        unjoined: { 'how_controls/A Button, held': ['stick'] },
        withoutButtons: ['how_functions'],
    },
};

const howTo = (pack: GamePack) => {
    const section = (pack.catalogue.reference ?? []).find(s => s.id === 'how_to_play');
    if (!section) throw new Error(`${pack.id} has no How to Play`);
    return section;
};
/** Every row that names a button, by its entry and label. */
const buttonRows = (pack: GamePack) =>
    howTo(pack).entries.flatMap(e =>
        (e.rows ?? [])
            .filter(r => r.buttons)
            .map(r => ({ at: `${e.id}/${r.label}`, words: `${r.label}. ${r.detail}`, row: r })),
    );
const idsInWords = (text: string) =>
    BUTTON_WORDS.flatMap(([word, ...ids]) => (word.test(text) ? ids : []));
/** Each pad drawn, with every use shown. */
const everyPad = (pack: GamePack) =>
    padSets(howTo(pack)).map(set => ({ set, ...padUses(set.pad, set.entries, () => 'shown') }));

describe('how to play on the pad', () => {
    it('PAD-01: covers every game', () =>
        expect(plugin.packs.map(p => p.id)).toEqual(Object.keys(GAMES)));

    describe.each(plugin.packs.map(p => [p.id, p] as const))('%s', (id, pack) => {
        const game = GAMES[id];
        if (!game) throw new Error(`no pad notes for ${id}`);

        it('PAD-01: draws the game’s own pad, naming only buttons it has', () => {
            expect(padProblems([howTo(pack)])).toEqual([]);
            expect(everyPad(pack).map(({ set }) => [set.id, set.pad])).toEqual(
                game.sets.map(s => [s, PAD]),
            );
            expect(howTo(pack).pad).toBe(PAD);
        });

        it('PAD-01: gives each row the buttons its own words name, and no others', () => {
            const unjoined = Object.fromEntries(
                buttonRows(pack).flatMap(({ at, words, row }) => {
                    const joined = [...(row.buttons ?? []), ...(row.with ?? [])];
                    const named = idsInWords(words);
                    expect(
                        joined.filter(b => !named.includes(b)),
                        `${at}: joined, not named`,
                    ).toEqual([]);
                    const rest = named.filter(b => !joined.includes(b));
                    return rest.length > 0 ? [[at, rest]] : [];
                }),
            );
            expect(unjoined).toEqual(game.unjoined ?? {});
        });

        it('PAD-01: leaves only the rows about no button without one', () => {
            const without = howTo(pack).entries.flatMap(e => {
                const rows = (e.rows ?? []).filter(r => !r.buttons);
                return rows.length === e.rows?.length
                    ? [e.id]
                    : rows.map(r => `${e.id}/${r.label}`);
            });
            expect(without).toEqual(game.withoutButtons ?? []);
        });

        it('PAD-01: says which buttons are held, and which are pressed together', () => {
            const rows = buttonRows(pack);
            const heldWith = rows.flatMap(({ at, row }) => (row.with ? [[at, row.with]] : []));
            expect(Object.fromEntries(heldWith)).toEqual(game.heldWith ?? {});
            for (const { at, words, row } of rows) {
                if (/\btogether\b/i.test(words)) expect(row.with, at).toBeDefined();
                if (row.with) expect(words, at).toMatch(/\b(together|hold|held)\b/i);
                if (row.when?.includes('held')) expect(words, at).toMatch(HOLDING);
            }
            const loose = rows.filter(
                ({ words, row }) => HOLDING.test(words) && !row.with && !row.when?.includes('held'),
            );
            expect(loose.map(r => r.at)).toEqual(game.notHeld ?? []);
        });

        it('PAD-02: gives no button two uses in the same words', () => {
            for (const { set, byButton } of everyPad(pack)) {
                expect(byButton.size, set.id).toBeGreaterThan(0);
                for (const [button, uses] of byButton) {
                    const words = uses.map(u => u.text.toLowerCase());
                    expect(new Set(words).size, `${set.id}, ${button}: ${words.join(' / ')}`).toBe(
                        words.length,
                    );
                }
            }
        });

        it('PAD-02: keeps the words on a line short', () => {
            for (const { uses } of everyPad(pack))
                for (const u of uses) expect(u.text, u.label).toMatch(/^[^;]{1,32}$/);
        });

        /* the app draws a row by its label */
        it('PAD-02: gives no two rows of an entry the same label', () => {
            for (const e of howTo(pack).entries) {
                const labels = (e.rows ?? []).map(r => r.label);
                expect(new Set(labels).size, e.id).toBe(labels.length);
            }
        });
    });
});
