/*
 * Writes the map extractor's tables of decomp facts. plugin/perfect-dark/map/ai-commands.ts: each AI command's length in bytes (the decomp's
 * `g_CommandLengths`, src/game/chrai.c) and which of its operand bytes name a prop, a character,
 * a pad or a room (the parameter names of its macro in src/include/commands.h). The map extractor
 * walks the ailists of the player's setup files with it. Lengths and operand layouts are facts of
 * the bytecode; the macros' byte layout is checked against `g_CommandLengths` here.
 * plugin/perfect-dark/map/body-labels.ts: the enemy label of each body number (src/include/
 * constants.h's BODY_ values, named by our tools/perfect-dark/data/body-labels.ts).
 *
 *   yarn registry:build   (PD_SRC from the environment or .env.local)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireLocalEnv } from '../local-env.mjs';
import { BODY_LABELS } from './data/body-labels.js';

const PD_SRC = requireLocalEnv('PD_SRC', 'a checkout of the Perfect Dark decomp');
const MAP_DIR = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../plugin/perfect-dark/map',
);
const AI_OUT = path.join(MAP_DIR, 'ai-commands.ts');
const BODY_OUT = path.join(MAP_DIR, 'body-labels.ts');
const NOTICE =
    '/*! Derived from the Perfect Dark decompilation (https://github.com/fgsfdsfgs/perfect_dark, MIT, Copyright (c) 2022 Ryan Dwyer) */';

/* What a parameter name means, as the setup files use them: a name that carries OBJ_, CHR_,
 * PAD_ or ROOM_ ids there. `entity_id` and the room-or-pad operands are read by their siblings. */
const ROLE_OF: Record<string, string> = {
    object: 'obj',
    door: 'obj',
    lift: 'obj',
    goodtag: 'obj',
    badtag: 'obj',
    chr: 'chr',
    chr1: 'chr',
    chr2: 'chr',
    achr: 'chr',
    vchr: 'chr',
    chr_src: 'chr',
    srcchr: 'chr',
    dstchr: 'chr',
    target: 'chr',
    pad: 'pad',
    padnum: 'pad',
    aimpad: 'pad',
    room: 'room',
    attackflags: 'attackflags',
    entity_id: 'entity',
    type: 'roomtype',
    room_or_pad: 'roomorpad',
    roomorpad: 'room10000pad',
};
const SET_STAGE_FLAG = 'set_stage_flag';
/* print's length is its string's: chraiGetCommandLength */
const CMD_PRINT = 0x00b5;

function stripComments(text: string): string {
    return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

function splitTopLevel(s: string): string[] {
    const out: string[] = [];
    let depth = 0;
    let cur = '';
    for (const ch of s) {
        if (ch === '(') depth++;
        if (ch === ')') depth--;
        if (ch === ',' && depth === 0) {
            out.push(cur.trim());
            cur = '';
        } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
}

function readLengths(): number[] {
    const src = readFileSync(path.join(PD_SRC, 'src/game/chrai.c'), 'utf8');
    const table = /u16 g_CommandLengths\[\] = \{([\s\S]*?)\};/.exec(src)?.[1];
    if (table === undefined) throw new Error('no g_CommandLengths in chrai.c');
    /* the #if VERSION >= VERSION_NTSC_1_0 entries apply: the extractor reads NTSC 1.1 */
    return stripComments(table)
        .replace(/^#.*$/gm, '')
        .split(',')
        .map(s => s.trim())
        .filter(s => s !== '')
        .map(s => s.replace(/^VERSION >= VERSION_NTSC_1_0 \? (\d+) : \d+$/, '$1'))
        .map(s => {
            if (!/^\d+$/.test(s)) throw new Error(`g_CommandLengths: not a length: ${s}`);
            return Number(s);
        });
}

interface Operand {
    at: number;
    size: number;
    role: string;
}

function macroOperands(name: string, params: string[], body: string[]): Operand[] {
    const ops: Operand[] = [];
    let at = 2;
    for (const item of body.slice(1)) {
        const m = /^mk(short|word)\((.*)\)$/.exec(item);
        const size = m ? (m[1] === 'short' ? 2 : 4) : 1;
        const inner = (m ? (m[2] ?? '') : item).trim();
        const role =
            name === SET_STAGE_FLAG && inner === 'stageflag'
                ? 'setsflag'
                : params.includes(inner)
                  ? ROLE_OF[inner]
                  : undefined;
        if (role) ops.push({ at, size, role });
        at += size;
    }
    return ops;
}

/* A body with no label of ours is labelled by its kind, as the registry builder did. */
function enemyLabel(body: string): string | undefined {
    const known = BODY_LABELS[body];
    if (known) return known;
    if (body.includes('GUARD') || body.includes('TROOPER') || body.includes('SEC')) return 'Guard';
    return body.includes('SKEDAR') ? 'Skedar' : undefined;
}

function writeBodyLabels(): void {
    const text = readFileSync(path.join(PD_SRC, 'src/include/constants.h'), 'utf8');
    const rows: string[] = [];
    for (const [, name = '', hex = ''] of text.matchAll(
        /#define (BODY_[A-Z0-9_]+)\s+(0x[0-9a-fA-F]+)/g,
    )) {
        const label = enemyLabel(name);
        if (label !== undefined)
            rows.push(`    0x${hex.slice(2).toLowerCase()}: '${label}', // ${name}`);
    }
    const out = [
        NOTICE,
        '// Auto-generated by tools/perfect-dark/gen-map-tables.ts from src/include/constants.h',
        '',
        "/* Enemy pins' labels by body number; a body without one isn't pinned as an enemy. */",
        'export const ENEMY_LABELS: Readonly<Record<number, string>> = {',
        ...rows,
        '};',
        '',
    ];
    writeFileSync(BODY_OUT, out.join('\n'));
    console.log(`Wrote ${BODY_OUT}: ${rows.length} labelled bodies`);
}

function writeAiCommands(): void {
    const lengths = readLengths();
    const text = stripComments(
        readFileSync(path.join(PD_SRC, 'src/include/commands.h'), 'utf8'),
    ).replace(/\\\n/g, ' ');
    const byOpcode = new Map<number, Operand[]>();
    const skipped: string[] = [];
    const macro = /#define (\w+)(?:\(([^)]*)\))?[ \t]+(mkshort\(0x[0-9a-f]+\).*)/g;
    for (const [, name = '', paramList = '', bodyText = ''] of text.matchAll(macro)) {
        const params = paramList.split(',').map(p => p.trim());
        const body = splitTopLevel(bodyText);
        const opcode = Number(/^mkshort\((0x[0-9a-f]+)\)$/.exec(body[0] ?? '')?.[1]);
        const bytes = body
            .slice(1)
            .reduce(
                (n, item) => n + (/^mkword\(/.test(item) ? 4 : /^mkshort\(/.test(item) ? 2 : 1),
                2,
            );
        /* the engine walks by g_CommandLengths; a macro that disagrees can't say where operands are */
        if (opcode !== CMD_PRINT && bytes !== lengths[opcode]) {
            skipped.push(`${name} (${bytes} bytes, the engine reads ${lengths[opcode]})`);
            continue;
        }
        const ops = macroOperands(name, params, body);
        const had = byOpcode.get(opcode);
        if (had && JSON.stringify(had) !== JSON.stringify(ops)) {
            throw new Error(`${name}: opcode 0x${opcode.toString(16)} has two layouts`);
        }
        byOpcode.set(opcode, ops);
    }
    const rows = lengths.map((len, op) => {
        const ops = (byOpcode.get(op) ?? []).map(o => `[${o.at}, ${o.size}, '${o.role}']`);
        return `    /*0x${op.toString(16).padStart(4, '0')}*/ [${len}${ops.length ? `, [${ops.join(', ')}]` : ''}],`;
    });
    const out = [
        NOTICE,
        '// Auto-generated by tools/perfect-dark/gen-map-tables.ts from src/game/chrai.c and src/include/commands.h',
        "import type { AiCommand } from './ai-list.js';",
        '',
        '/* By opcode: length in bytes, then [offset, size, role] of each operand that names something. */',
        'export const AI_COMMANDS: readonly AiCommand[] = [',
        ...rows,
        '];',
        '',
    ];
    writeFileSync(AI_OUT, out.join('\n'));
    console.log(`Wrote ${AI_OUT}: ${lengths.length} commands, ${byOpcode.size} with macros`);
    if (skipped.length > 0)
        console.log(`Macros that disagree with the engine: ${skipped.join(', ')}`);
}

writeAiCommands();
writeBodyLabels();
