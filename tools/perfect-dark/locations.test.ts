import { describe, expect, it } from 'vitest';
import { objectiveNumberLabel } from '../../plugin/perfect-dark/map/pins.js';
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

    it('are numbered in the manifest, counting from 1', () => {
        expect(toManifestObjectives(parseObjectives(SETUP))).toEqual([
            {
                id: 'obj_0',
                label: 'Objective 1',
                minDifficulty: 'agent',
                difficulties: ['agent', 'special_agent'],
            },
            {
                id: 'obj_1',
                label: 'Objective 2',
                minDifficulty: 'perfect_dark',
                difficulties: ['perfect_dark'],
            },
        ]);
        expect(objectiveNumberLabel('obj_9')).toBe('Objective 10');
        expect(() => objectiveNumberLabel('pin_obj_1')).toThrow('not an objective id');
    });
});
