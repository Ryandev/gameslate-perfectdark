/* A stage's objectives as the registry carries them: numbered, with their difficulty sets. */
import { numberObjectives } from '../../plugin/perfect-dark/objective-numbers.js';
import { parseObjectiveHeaders } from './setup-parse.js';

export interface Objective {
    id: string;
    label: string;
    minDifficulty: string;
    difficulties: string[];
}

/** Where an objective's official text is: entry `index` of the stage's language bank. */
export interface ObjectiveText {
    id: string;
    bank: string;
    index: number;
    minDifficulty: string;
    difficulties: string[];
}

const DIFFICULTY_BITS: Array<[string, string]> = [
    ['DIFFBIT_A', 'agent'],
    ['DIFFBIT_SA', 'special_agent'],
    ['DIFFBIT_PA', 'perfect_agent'],
    ['DIFFBIT_PD', 'perfect_dark'],
];

/** Each objective's difficulties and the language entry holding its text. */
export function parseObjectives(text: string): ObjectiveText[] {
    return parseObjectiveHeaders(text).map(({ index, langId, bank, diffBits }) => {
        const difficulties = DIFFICULTY_BITS.filter(([bit]) => diffBits.includes(bit)).map(
            ([, d]) => d,
        );
        return {
            id: `obj_${index}`,
            bank: bank.toLowerCase(),
            index: Number(langId.slice(langId.lastIndexOf('_') + 1)),
            minDifficulty: difficulties[0] ?? 'agent',
            difficulties,
        };
    });
}

/** The manifest's objectives: numbered as the game's list does, without the official text. */
export function toManifestObjectives(objectives: ObjectiveText[]): Objective[] {
    return numberObjectives(objectives).map(
        ({ objective: { id, minDifficulty, difficulties }, number }) => ({
            id,
            label: `Objective ${number}`,
            minDifficulty,
            difficulties,
        }),
    );
}
