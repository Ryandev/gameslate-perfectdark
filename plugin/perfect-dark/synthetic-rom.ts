import { append } from '@mabelguide/sdk';
import { deflateRawSync } from 'node:zlib';

/*
 * A tiny Perfect Dark ROM (NTSC 1.1, or another release) for tests (Node only, never bundled): the header, the
 * compressed data segment with its file offsets table, the files and their names table, laid
 * out as rom-files.ts reads them. The text in it is made up.
 */

const DATA_SEGMENT_ROM = 0x39850;
/* where each release's offsets table is; one the reader doesn't know gets NTSC 1.1's */
const FILE_OFFSETS_IN_DATA: Readonly<Record<Release, number>> = {
    'NPDE.0': 0x28080,
    'NPDE.1': 0x28080,
    'NPDP.0': 0x28910,
};
export type Release = 'NPDE.0' | 'NPDE.1' | 'NPDP.0';

/** A 0x1173 block: the magic, the unpacked size in 3 bytes, raw DEFLATE. */
export function zipRare(data: Uint8Array): Uint8Array {
    const packed = deflateRawSync(data);
    const out = new Uint8Array(5 + packed.length);
    out.set([
        0x11,
        0x73,
        (data.length >> 16) & 0xff,
        (data.length >> 8) & 0xff,
        data.length & 0xff,
    ]);
    out.set(packed, 5);
    return out;
}

/** A language bank as mklang writes it: an offset per entry (0 for none), then the strings. */
export function langBank(entries: ReadonlyArray<string | null>): Uint8Array {
    /* mklang counts every entry, with text or without */
    let pos = entries.length * 4;
    const table: number[] = [];
    const bodies: number[] = [];
    for (const e of entries) {
        if (e === null) {
            table.push(0);
            continue;
        }
        table.push(pos);
        const bytes = [...e].map(c => c.charCodeAt(0));
        const padded = bytes.length + 4 - (bytes.length % 4);
        append(bodies, bytes);
        append(bodies, new Array<number>(padded - bytes.length).fill(0));
        pos += padded;
    }
    const out = new Uint8Array(Math.ceil((table.length * 4 + bodies.length) / 16) * 16);
    const v = new DataView(out.buffer);
    table.forEach((o, i) => v.setUint32(i * 4, o));
    out.set(bodies, entries.length * 4);
    return out;
}

/** A big-endian ROM of `release` holding `files` (name → stored bytes). */
export function syntheticPdRom(
    files: ReadonlyMap<string, Uint8Array>,
    release: Release = 'NPDE.1',
): Uint8Array {
    const offsetsAt = FILE_OFFSETS_IN_DATA[release];
    const names = ['', ...files.keys()];
    const contents = [new Uint8Array(0), ...files.values()];
    let at = DATA_SEGMENT_ROM + 0x10000;
    const offsets = contents.map(c => {
        const o = at;
        at += c.length + (4 - (c.length % 4));
        return o;
    });
    const namesAt = at;
    const nameBytes = names.map(n => [...n].map(c => c.charCodeAt(0)).concat(0));
    const nameTableBytes = (names.length + 1) * 4;
    const romSize = namesAt + nameTableBytes + nameBytes.reduce((s, b) => s + b.length, 0) + 16;
    const rom = new Uint8Array(romSize);
    const v = new DataView(rom.buffer);
    v.setUint32(0, 0x80371240);
    rom.set(
        [...release.slice(0, 4)].map(c => c.charCodeAt(0)),
        0x3b,
    );
    rom[0x3f] = Number(release.slice(5));
    contents.forEach((c, i) => rom.set(c, offsets[i] ?? 0));
    let nameAt = nameTableBytes;
    nameBytes.forEach((b, i) => {
        v.setUint32(namesAt + i * 4, nameAt);
        rom.set(b, namesAt + nameAt);
        nameAt += b.length;
    });
    const data = new Uint8Array(offsetsAt + (offsets.length + 2) * 4);
    const dv = new DataView(data.buffer);
    [...offsets, namesAt].forEach((o, i) => dv.setUint32(offsetsAt + i * 4, o));
    const segment = zipRare(data);
    if (DATA_SEGMENT_ROM + segment.length > (offsets[0] ?? 0))
        throw new Error('data segment too big');
    rom.set(segment, DATA_SEGMENT_ROM);
    return rom;
}
