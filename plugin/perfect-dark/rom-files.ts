/*! Derived from the Perfect Dark decompilation's tools/extract and tools/assetmgr/mklang
 * (https://github.com/fgsfdsfgs/perfect_dark, MIT, Copyright (c) 2022 Ryan Dwyer) */
import { inflateRaw } from '../inflate.js';
import { Bytes } from '@gameslate/sdk';
import type { Rom } from '../rom.js';

/*
 * The files packed in a Perfect Dark ROM (NTSC 1.1). The compressed "data" segment holds a table
 * of each file's ROM offset; the entry after the last file points at a table of the files' names.
 */

/** Perfect Dark NTSC final (1.1): the header's game code and version. */
export const PD_NTSC_FINAL = 'NPDE.1';

/* NTSC final's layout (the decomp's tools/extract `vals`): where the data segment starts in the
 * ROM, and where the file offsets table starts in the unpacked segment. */
const DATA_SEGMENT_ROM = 0x39850;
const FILE_OFFSETS_IN_DATA = 0x28080;
/* a 0x1173 file: the magic, 3 bytes of unpacked size, then raw DEFLATE */
const RAREZIP_MAGIC = 0x1173;
const RAREZIP_HEADER_BYTES = 5;
/* a sanity bound on the tables: NTSC final has 2014 files */
const MAX_FILES = 4096;

const u16 = (b: Uint8Array, at: number) => ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);
const u32 = (b: Uint8Array, at: number) =>
    (((b[at] ?? 0) << 24) |
        ((b[at + 1] ?? 0) << 16) |
        ((b[at + 2] ?? 0) << 8) |
        (b[at + 3] ?? 0)) >>>
    0;

/** A 0x1173-compressed block, unpacked. */
export function unzipRare(bytes: Uint8Array): Uint8Array {
    if (u16(bytes, 0) !== RAREZIP_MAGIC) throw new Error('not a 0x1173-compressed block');
    return inflateRaw(bytes.subarray(RAREZIP_HEADER_BYTES));
}

/* Big-endian words from `at` up to (not including) the first zero after the first word. */
function readTable(b: Uint8Array, at: number): number[] {
    const words: number[] = [];
    for (let i = at; ; i += 4) {
        if (i + 4 > b.length) throw new Error(`a table at 0x${at.toString(16)} runs off the end`);
        const w = u32(b, i);
        if (w === 0 && words.length > 0) return words;
        words.push(w);
        if (words.length > MAX_FILES) throw new Error(`a table at 0x${at.toString(16)} never ends`);
    }
}

function readName(rom: Uint8Array, at: number): string {
    const end = rom.indexOf(0, at);
    if (end < 0) throw new Error(`a file name at 0x${at.toString(16)} never ends`);
    return new Bytes(rom).toString('latin1', at, end);
}

/** Each file's bytes in the ROM, by name (still compressed). */
export function readFileTable(rom: Rom): Map<string, Uint8Array> {
    const data = unzipRare(rom.bytes.subarray(DATA_SEGMENT_ROM));
    const offsets = readTable(data, FILE_OFFSETS_IN_DATA);
    const namesAt = offsets[offsets.length - 1] ?? 0;
    const names = readTable(rom.bytes, namesAt).map(o => readName(rom.bytes, namesAt + o));
    if (names.length !== offsets.length - 1) {
        throw new Error(`${offsets.length - 1} file offsets but ${names.length} names`);
    }
    const files = new Map<string, Uint8Array>();
    names.forEach((name, i) => {
        const start = offsets[i] ?? 0;
        const end = offsets[i + 1] ?? 0;
        if (end < start || end > rom.bytes.length)
            throw new Error(`file ${name} is out of the ROM`);
        files.set(name, rom.bytes.subarray(start, end));
    });
    return files;
}

/**
 * An English language bank (`L<bank>E`): its entries in order, null where an entry has no text.
 * The bank starts with one offset per entry (0 for none); the first string follows the offsets.
 */
export function readLangBank(
    files: ReadonlyMap<string, Uint8Array>,
    bank: string,
): Array<string | null> {
    const packed = files.get(`L${bank}E`);
    if (!packed) throw new Error(`no language bank L${bank}E in the ROM`);
    const b = unzipRare(packed);
    let tableEnd = b.length;
    const offsets: number[] = [];
    for (let i = 0; i * 4 < tableEnd; i++) {
        const o = u32(b, i * 4);
        if (o !== 0) tableEnd = Math.min(tableEnd, o);
        offsets.push(o);
    }
    return offsets.map(o => {
        if (o === 0) return null;
        const end = b.indexOf(0, o);
        if (end < 0) throw new Error(`L${bank}E: a string at 0x${o.toString(16)} never ends`);
        /* the banks are Latin-1 (mklang encodes them so) */
        return new Bytes(b).toString('latin1', o, end);
    });
}
