/*
 * Checks the objective-text extractor against a real ROM: every stage's objectives, read from the
 * player's NTSC 1.1 ROM, must equal the decomp's extracted English text (the registry builder's
 * source). Prints ids and counts only, never the game's text.
 *
 *   yarn rom:check      (PD_SRC and N64_ROMS from the environment or .env.local)
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { AssetOutput } from '@mabelguide/sdk';
import { requireLocalEnv } from '../local-env.mjs';
import { objectiveLabel, perfectDarkExtractor } from '../../plugin/perfect-dark/assets.js';
import { PD_OBJECTIVE_TEXT } from '../../plugin/perfect-dark/data/objective-text.js';
import { readLangBank } from './input.js';

const ROM_NAME = 'Perfect Dark (U) (V1.1) [!].z64';
const romPath = path.join(requireLocalEnv('N64_ROMS', 'a folder holding your N64 ROMs'), ROM_NAME);
const bytes = new Uint8Array(readFileSync(romPath));
const input = {
    name: ROM_NAME,
    size: bytes.length,
    read: (o: number, n: number) => bytes.subarray(o, o + n),
};

const extractor = perfectDarkExtractor();
const { assets, notes } = extractor.listAssets([input], 'files');
if (notes.length > 0) throw new Error(notes.join('\n'));
let checked = 0;
const mismatches: string[] = [];
for (const { id } of assets) {
    const outputs: AssetOutput[] = extractor.buildAsset(id, [input]);
    const fromRom = outputs.flatMap(o =>
        o.kind === 'location' ? (o.location.objectives ?? []) : [],
    );
    for (const ref of PD_OBJECTIVE_TEXT[id]?.objectives ?? []) {
        const langId = `L_${ref.bank.toUpperCase()}_${String(ref.index).padStart(3, '0')}`;
        const expected = readLangBank(ref.bank).get(langId);
        /* the label starts with its number in Missions ("2. …") */
        const got = fromRom.find(o => o.id === ref.id)?.label.replace(/^\d+\. /, '');
        checked++;
        if (expected === undefined || got !== objectiveLabel(expected))
            mismatches.push(`${id}.${ref.id}`);
    }
}
console.log(`${assets.length} stages, ${checked} objectives checked against the decomp's text`);
if (mismatches.length > 0) throw new Error(`differs from the decomp: ${mismatches.join(', ')}`);
