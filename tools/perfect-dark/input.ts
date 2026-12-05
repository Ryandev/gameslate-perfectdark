/*
 * Reads the Perfect Dark decomp's setup C files and its extracted language JSON (the latter only
 * to check the ROM reader against: yarn rom:check). The map itself is built from the player's ROM
 * by plugin/perfect-dark/assets.ts.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { readPyJson } from '../py/py-json.js';
import { requireLocalEnv } from '../local-env.mjs';
import { pyStrip } from '../py/py-text.js';

export const PD_SRC = requireLocalEnv(
    'PD_SRC',
    'a checkout of the Perfect Dark decomp, with its assets extracted',
);
const ASSETS = path.join(PD_SRC, 'src/assets/pal-final');

const LangSchema = z.array(z.object({ id: z.string(), en: z.string().nullish() }));

const readJson = (file: string): unknown => readPyJson(file, 'lookup');

/** Text id → English string, trimmed and without trailing full stops. */
export function readLangBank(bank: string): Map<string, string> {
    const entries = LangSchema.parse(
        readJson(path.join(ASSETS, 'lang', `${bank.toLowerCase()}.json`)),
    );
    return new Map(entries.map(e => [e.id, pyStrip(e.en ?? '').replace(/\.+$/, '')]));
}

/** The setup C source, with line endings translated as Python's text-mode open() does. */
export function readSetup(setupCode: string): string {
    const file = path.join(PD_SRC, 'src/setups', `setup${setupCode}.c`);
    return readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
}
