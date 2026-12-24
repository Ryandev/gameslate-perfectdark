import { describe, expect, it } from 'vitest';
import { parseObjectives, toManifestObjectives } from './locations.js';

const SETUP = `
beginobjective(0, L_EAR_045, (DIFFBIT_A | DIFFBIT_SA)) // "made-up comment text"
    complete_flags(STAGEFLAG_DISK_TAKEN)
endobjective
beginobjective(1, L_EAR_006, (DIFFBIT_PD))
endobjective
`;

describe('objectives', () => {
    it('keep where their text is (bank and entry), never the text', () => {
        expect(parseObjectives(SETUP)).toEqual([
            {
                id: 'obj_0',
                bank: 'ear',
                index: 45,
                minDifficulty: 'agent',
                difficulties: ['agent', 'special_agent'],
            },
            {
                id: 'obj_1',
                bank: 'ear',
                index: 6,
                minDifficulty: 'perfect_dark',
                difficulties: ['perfect_dark'],
            },
        ]);
    });

    it('are numbered in the manifest as the game lists them, counting from 1 on each difficulty', () => {
        expect(toManifestObjectives(parseObjectives(SETUP))).toEqual([
            {
                id: 'obj_0',
                label: 'Objective 1',
                minDifficulty: 'agent',
                difficulties: ['agent', 'special_agent'],
            },
            {
                id: 'obj_1',
                /* the first the perfect_dark difficulty has */
                label: 'Objective 1',
                minDifficulty: 'perfect_dark',
                difficulties: ['perfect_dark'],
            },
        ]);
    });
});
