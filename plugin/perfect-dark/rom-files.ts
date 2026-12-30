/*! Derived from the Perfect Dark decompilation's tools/extract and tools/assetmgr/mklang
 * (https://github.com/fgsfdsfgs/perfect_dark, MIT, Copyright (c) 2022 Ryan Dwyer) */
import { inflateRaw } from '../inflate.js';
import { Bytes } from '@mabelguide/sdk';
import type { Rom } from '../rom.js';

/*
 * The files packed in a Perfect Dark ROM (NTSC 1.1 or PAL). The compressed "data" segment holds a table
 * of each file's ROM offset; the entry after the last file points at a table of the files' names.
 */

/** Where one release of the game keeps what the asset step reads. */
export interface PdRomLayout {
    /** where the file offsets table starts in the unpacked data segment */
    fileOffsetsInData: number;
    /** the "textures" segment, and its table of 8-byte entries */
    textureData: number;
    textureList: number;
    /** the letter its English language files end in (`LgunE`) */
    english: 'E' | 'P';
}

/* The decomp's tools/extract `vals`, ntsc-final and pal-final; a texture list ends where the
 * copyright segment starts, and both releases have as many textures. */
/** The releases that are read, by the header's game code and version. */
export const PD_ROMS: ReadonlyMap<string, PdRomLayout> = new Map([
    [
        'NPDE.1',
        {
            fileOffsetsInData: 0x28080,
            textureData: 0x1d65f40,
            textureList: 0x1ff7ca0,
            english: 'E',
        },
    ],
    [
        'NPDP.0',
        {
            fileOffsetsInData: 0x28910,
            textureData: 0x1d5ca20,
            textureList: 0x1fee780,
            english: 'P',
        },
    ],
]);

/* where the data segment starts in the ROM, the same in every release after the betas */
const DATA_SEGMENT_ROM = 0x39850;
/* a 0x1173 file: the magic, 3 bytes of unpacked size, then raw DEFLATE */
const RAREZIP_MAGIC = 0x1173;
const RAREZIP_HEADER_BYTES = 5;
/* a sanity bound on the tables: NTSC final has 2014 files, PAL a few more */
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
    const layout = PD_ROMS.get(rom.buildId);
    if (!layout) throw new Error(`no known layout for Perfect Dark ${rom.buildId}`);
    const data = unzipRare(rom.bytes.subarray(DATA_SEGMENT_ROM));
    const offsets = readTable(data, layout.fileOffsetsInData);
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
 * An English language bank (`L<bank>E`, or `L<bank>P` in the PAL release): its entries in order, null where an entry has no text.
 * The bank starts with one offset per entry (0 for none); the first string follows the offsets.
 */
export function readLangBank(
    files: ReadonlyMap<string, Uint8Array>,
    bank: string,
    english: PdRomLayout['english'],
): Array<string | null> {
    const name = `L${bank}${english}`;
    const packed = files.get(name);
    if (!packed) throw new Error(`no language bank ${name} in the ROM`);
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
        if (end < 0) throw new Error(`${name}: a string at 0x${o.toString(16)} never ends`);
        /* the banks are Latin-1 (mklang encodes them so) */
        return new Bytes(b).toString('latin1', o, end);
    });
}
