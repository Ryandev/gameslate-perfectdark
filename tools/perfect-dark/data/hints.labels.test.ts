import fs from 'node:fs';
import path from 'node:path';
import type { InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { perfectDarkExtractor } from '../../../plugin/perfect-dark/assets.js';
import { findLocalEnv } from '../../local-env.mjs';
import { HINTS } from './hints.js';

/*
 * Hints are our own words: they never quote the game's on-screen objective labels
 * (data-licensing). The real labels come from the extractor's output over the player's own ROM
 * (N64_ROMS, as in plugin/perfect-dark/assets.rom.test.ts) and are never committed, so the check
 * against them is skipped without it. The matcher itself is pinned on made-up labels.
 */

/* A run this long, copied from a label, reads as a quote rather than a shared phrase. */
const QUOTED_RUN_WORDS = 5;

const words = (s: string): string[] =>
    s
        .toLowerCase()
        .replace(/[^a-z0-9' ]+/g, ' ')
        .split(' ')
        .filter(w => w !== '');

/* The labels a hint text quotes: whole, in quote marks, or as a long enough run of words. */
function findQuotedLabels(text: string, labels: readonly string[]): string[] {
    const hint = ` ${words(text).join(' ')} `;
    const quoted = [...text.matchAll(/[`'"‘“]([^`'"’”]+)[`'"’”]/g)].map(m =>
        words(m[1] ?? '').join(' '),
    );
    return labels.filter(label => {
        const w = words(label);
        if (hint.includes(` ${w.join(' ')} `)) return true;
        if (
            w.length > 1 &&
            quoted.some(q => q.split(' ').length > 1 && ` ${w.join(' ')} `.includes(` ${q} `))
        ) {
            return true;
        }
        for (let i = 0; i + QUOTED_RUN_WORDS <= w.length; i++) {
            if (hint.includes(` ${w.slice(i, i + QUOTED_RUN_WORDS).join(' ')} `)) return true;
        }
        return false;
    });
}

describe('findQuotedLabels', () => {
    const labels = [
        'Polish the brass lamp',
        'Open the door',
        'Carry the very heavy sack of oats home',
    ];
    it.each([
        ['quotes nothing', 'Shine the lamp until it gleams.', []],
        ['a whole label, any case', 'First, polish the brass lamp.', ['Polish the brass lamp']],
        ['a short whole label', 'Then open the door.', ['Open the door']],
        ['not a label inside a longer word', 'Then reopen the doorway.', []],
        [
            'a quoted part of a label',
            "Look for the 'brass lamp' objective.",
            ['Polish the brass lamp'],
        ],
        ['a backticked part of a label', 'Finish `the door` next.', ['Open the door']],
        ['a one-word quote is not a quote of the label', "The 'lamp' is upstairs.", []],
        [
            'a five-word run of a long label',
            'You must carry the very heavy sack yourself.',
            ['Carry the very heavy sack of oats home'],
        ],
        ['a four-word run is a shared phrase', 'Carry the very heavy load.', []],
    ])('%s', (_, text, expected) => {
        expect(findQuotedLabels(text, labels)).toEqual(expected);
    });
});

const ROM_NAME = 'Perfect Dark (U) (V1.1) [!].z64';
const romDir = findLocalEnv('N64_ROMS');
const romPath = romDir === undefined ? undefined : path.join(romDir, ROM_NAME);
const haveRom = romPath !== undefined && fs.existsSync(romPath);

/** Every stage's objective labels, as the extractor builds them from the player's ROM. */
function extractedLabels(file: string): string[] {
    const bytes = new Uint8Array(fs.readFileSync(file));
    const input: InputFile = {
        name: ROM_NAME,
        size: bytes.length,
        read: (o, n) => bytes.subarray(o, o + n),
    };
    const ex = perfectDarkExtractor();
    return ex
        .listAssets([input], 'files')
        .assets.flatMap(({ id }) =>
            ex
                .buildAsset(id, [input])
                .flatMap(out =>
                    out.kind === 'location'
                        ? (out.location.objectives ?? []).map(o => o.label)
                        : [],
                ),
        );
}

describe.skipIf(!haveRom)(
    `hints and the game's objective labels (needs ${ROM_NAME} in N64_ROMS)`,
    () => {
        it('quotes no objective label in any tier of any hint', () => {
            const labels = extractedLabels(romPath ?? '');
            expect(labels.length).toBeGreaterThan(0);
            const quotes = HINTS.flatMap(hint =>
                Object.entries(hint.tiers).flatMap(([tier, text]) =>
                    findQuotedLabels(text, labels).length > 0 ? [`${hint.id} tier ${tier}`] : [],
                ),
            );
            /* names only the hint and tier, so a failure never prints a label */
            expect(quotes).toEqual([]);
        }, 120_000);
    },
);
