/* Regex readers for a stage's setup*.c: defines and objective headers (the extractor reads the
 * rest from the player's ROM: plugin/perfect-dark/map/setup.ts). */

function parseHex(hex: string): number {
    return Number.parseInt(hex.slice(2), 16);
}

/** `#define <PREFIX>_NAME 0x..` → full name → value (a redefinition keeps its first position). */
export function parseHexDefines(text: string, prefix: string): Map<string, number> {
    const re = new RegExp(`#define\\s+(${prefix}_[A-Z0-9_]+)\\s+(0x[0-9a-fA-F]+)`, 'g');
    const defs = new Map<string, number>();
    for (const [, name = '', hex = ''] of text.matchAll(re)) defs.set(name, parseHex(hex));
    return defs;
}

/** STAGEFLAG_* defines keyed by lower-case name without the prefix, in file order. */
export function parseStageFlags(text: string): Map<string, number> {
    const flags = new Map<string, number>();
    for (const [name, value] of parseHexDefines(text, 'STAGEFLAG')) {
        flags.set(name.slice('STAGEFLAG_'.length).toLowerCase(), value);
    }
    return flags;
}

export interface ObjectiveHeader {
    index: string;
    langId: string;
    bank: string;
    diffBits: string;
}

export function parseObjectiveHeaders(text: string): ObjectiveHeader[] {
    const re = /beginobjective\(\s*(\d+)\s*,\s*(L_([A-Z0-9]+)_(\d+))\s*,\s*([^)]+\)?)\s*\)/g;
    return [...text.matchAll(re)].map(
        ([, index = '', langId = '', bank = '', , diffBits = '']) => ({
            index,
            langId,
            bank,
            diffBits,
        }),
    );
}
