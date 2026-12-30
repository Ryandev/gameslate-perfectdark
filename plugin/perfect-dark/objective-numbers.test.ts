import fs from 'node:fs';
import path from 'node:path';
import { GameManifestSchema, getActiveObjectivesForDifficulty } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { PD_OBJECTIVE_TEXT } from './data/objective-text.js';
import { numberObjectives } from './objective-numbers.js';

const ALL = ['agent', 'special_agent', 'perfect_agent', 'perfect_dark'];
const objective = (id: string, ...difficulties: string[]) => ({
    id,
    minDifficulty: difficulties[0] ?? '',
    difficulties,
});

describe('OBJECTIVES-01: an objective has the number the game’s own list gives it', () => {
    it('counts only the objectives of the difficulty being played', () => {
        const rows = numberObjectives([
            objective('a', 'perfect_agent', 'perfect_dark'),
            objective('b', ...ALL),
            objective('c', 'special_agent', 'perfect_agent'),
        ]);
        expect(
            rows.map(({ objective: o, number }) => [o.id, number, o.minDifficulty, o.difficulties]),
        ).toEqual([
            ['a', 1, 'perfect_agent', ['perfect_agent', 'perfect_dark']],
            ['b', 1, 'agent', ['agent', 'special_agent']],
            ['b', 2, 'perfect_agent', ['perfect_agent', 'perfect_dark']],
            ['c', 2, 'special_agent', ['special_agent']],
            ['c', 3, 'perfect_agent', ['perfect_agent']],
        ]);
    });

    it('numbers every mission from 1 with none left out, on every difficulty', () => {
        const file = path.join(__dirname, '../registry/games/perfect-dark/manifest.json');
        const manifest = GameManifestSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
        for (const mission of Object.keys(PD_OBJECTIVE_TEXT)) {
            for (const difficulty of ALL) {
                const rows = getActiveObjectivesForDifficulty(manifest, mission, difficulty);
                expect(
                    rows.map(o => o.label),
                    `${mission} ${difficulty}`,
                ).toEqual(rows.map((_, i) => `Objective ${i + 1}`));
                expect(rows.length, `${mission} ${difficulty}`).toBeGreaterThan(0);
            }
        }
    });
});
