import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { STAGES } from '../data/stages.js';
import { PD_ENEMIES } from '../manual-text.js';
import { PD_STORY_ORDER } from '../manual.js';
import { ENEMY_MODELS } from './character-models.js';

describe('CHARPICS-03: an enemy’s picture is of the body its missions give it', () => {
    it('CHARPICS-03: Cassandra’s bodyguards are the women of Extraction, bare-headed', () =>
        expect(ENEMY_MODELS.bodyguards).toEqual({ body: 'Cfem_guardZ', head: 'CheadalexZ' }));

    it('PDREF-05: Trent’s NSA men are placed in Air Base and the two missions after it', () =>
        expect(PD_ENEMIES.find(e => e.id === 'nsa-men')?.where).toBe(
            'Air Base: Espionage, and the two missions after it.',
        ));
});

/* the decomp's setup scripts: chr(...) places a character with its team, try_spawn_chr_at_pad
 * brings one in during the mission. Left out: Joanna's friends, the figures not to be interacted
 * with, and the scripts no list registers, which never run */
const decomp = process.env.PD_SRC;
describe.skipIf(!decomp)('CHARPICS-03: by the game’s own mission scripts', () => {
    const NOT_FOUGHT = /TEAM_(ALLY|NONCOMBAT)|SPAWNFLAG_ANTINONINTERACTABLE/;
    const NEVER_RUN = /^u8 unregistered_function\w*\[\] = \{[\s\S]*?^\};/gm;
    const read = (file: string) => fs.readFileSync(path.join(decomp ?? '', 'src', file), 'utf8');
    const setupOf = (stage: string): string => {
        const setup = STAGES.find(s => s.locId === stage)?.setupCode;
        if (!setup) throw new Error(`no setup script for ${stage}`);
        return read(`setups/setup${setup}.c`).replace(NEVER_RUN, '');
    };
    const bodiesAgainstJoanna = (stage: string): string[] =>
        setupOf(stage)
            .split('\n')
            .filter(l => /^\s*(chr|try_spawn_chr_at_pad)\(/.test(l) && !NOT_FOUGHT.test(l))
            .flatMap(l => /BODY_[A-Z0-9_]+/.exec(l)?.[0] ?? []);

    /* a body's number is its row in g_HeadsAndBodies, which names its file */
    const fileOfBody = (body: string): string => {
        const constant = new RegExp(`#define ${body}\\s+0x([0-9a-f]+)`);
        const number = constant.exec(read('include/constants.h'))?.[1]?.padStart(4, '0');
        const row = new RegExp(`/\\*0x${number}\\*/.*?FILE_(\\w+)`);
        const file = row.exec(read('game/modeldata/robot.c'))?.[1];
        if (!file) throw new Error(`no file for ${body}`);
        return file.toLowerCase();
    };

    const people = PD_ENEMIES.filter(e => e.id !== 'interceptors');
    it.each(people.map(e => [e.id, e.metIn ?? 'defection'] as const))(
        'CHARPICS-03: %s, in %s',
        (id, mission) => {
            const files = new Set(bodiesAgainstJoanna(mission).map(fileOfBody));
            const picture = ENEMY_MODELS[id]?.body.replace(/Z$/, '').toLowerCase();
            expect([...files]).toContain(picture);
        },
    );

    it('CHARPICS-03: everyone Cassandra’s bodyguards’ objective counts has their body', () => {
        /* chrs 0x11 to 0x1b, which func1005_check_bodyguards_dead asks after */
        const theirs = setupOf('extraction')
            .split('\n')
            .filter(l => /^\s*chr\([^,]*, 0x1[1-9ab], /.test(l));
        expect(theirs.length).toBeGreaterThan(0);
        const bodies = new Set(theirs.flatMap(l => /BODY_[A-Z0-9_]+/.exec(l)?.[0] ?? []));
        const picture = ENEMY_MODELS.bodyguards?.body.replace(/Z$/, '').toLowerCase();
        expect([...bodies].map(fileOfBody)).toEqual([picture]);
    });

    it('PDREF-05: Trent’s NSA men, in the missions their Where line gives', () => {
        const from = PD_STORY_ORDER.indexOf('air_base');
        const met = PD_STORY_ORDER.filter(stage =>
            bodiesAgainstJoanna(stage).some(b => /^BODY_(NSA_LACKEY|STRIPES)$/.test(b)),
        );
        expect(met).toEqual(PD_STORY_ORDER.slice(from, from + 3));
    });
});
