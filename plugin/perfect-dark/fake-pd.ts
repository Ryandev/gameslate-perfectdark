import { Bytes } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';

/*
 * A synthetic PC-port process for tests: `size` bytes of little-endian memory at `base`, with the
 * symbols the session resolves. What the core hands a session, without a real process.
 */
export function fakePdProcess(
    base: bigint,
    size: number,
    symbols: ReadonlyMap<string, bigint>,
    buildId: string | null = null,
) {
    const mem = new Uint8Array(size);
    const view = new DataView(mem.buffer);
    const inRange = (a: bigint, n: number) => a >= base && a + BigInt(n) <= base + BigInt(size);
    const memory: GameMemory = {
        buildId,
        commandLine: [],
        moduleBase: 0n,
        read: (a, n) => {
            if (!inRange(a, n)) return null;
            const at = Number(a - base);
            return new Bytes(mem.slice(at, at + n));
        },
        isValidRange: inRange,
        resolveSymbol: name => symbols.get(name) ?? null,
        refreshMappings: () => undefined,
    };
    const off = (a: bigint) => Number(a - base);
    return {
        memory,
        i8: (a: bigint, v: number) => view.setInt8(off(a), v),
        u8: (a: bigint, v: number) => view.setUint8(off(a), v),
        i16: (a: bigint, v: number) => view.setInt16(off(a), v, true),
        i32: (a: bigint, v: number) => view.setInt32(off(a), v, true),
        u32: (a: bigint, v: number) => view.setUint32(off(a), v, true),
        f32: (a: bigint, v: number) => view.setFloat32(off(a), v, true),
        ptr: (a: bigint, v: bigint) => view.setBigUint64(off(a), v, true),
    };
}
