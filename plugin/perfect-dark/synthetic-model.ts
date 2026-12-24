/*
 * A made-up Perfect Dark model file for tests (never bundled): nodes, vertices and display lists,
 * laid out as pictures/model.ts reads them.
 */

export type Command = readonly [number, number];
/** x, y, z, then s and t in 1/32 texels, then which colour. */
export type SyntheticVertex = readonly [number, number, number, number, number, number];

export interface SyntheticNode {
    kind:
        | 'root'
        | 'position'
        | 'held'
        | 'toggle'
        | 'far'
        | 'near'
        | 'gun'
        | 'prop'
        | 'headspot'
        | 'other';
    /** root, position, held: which matrix it sets; a position can set three */
    matrix?: number;
    moreMatrices?: readonly [number, number];
    at?: readonly [number, number, number];
    part?: number;
    children?: readonly SyntheticNode[];
    /** gun, prop */
    solid?: readonly Command[];
    blended?: readonly Command[];
    vertices?: readonly SyntheticVertex[];
    colours?: ReadonlyArray<readonly [number, number, number, number]>;
    /** the game sets the first render mode (3) or the list does (0) */
    mode?: number;
}

const TYPES = {
    root: 1,
    position: 2,
    held: 0x15,
    gun: 4,
    far: 8,
    near: 8,
    toggle: 0x12,
    prop: 0x18,
    headspot: 0x17,
    other: 0xa,
};
const FILE = 0x05000000;

export const END: Command = [0xb8000000, 0];
export const matrix = (index: number): Command => [0x01020040, 0x03000000 + index * 0x40];
/** Where a list's address is filled in: the node's vertices and its colours. */
export const VERTICES = 0xffff0001;
export const COLOURS = 0xffff0002;
export const load = (first: number, count: number): Command => [
    0x04000000 | ((count - 1) << 20) | (first << 16) | (count * 12),
    VERTICES,
];
export const setColours: Command = [0x07000000, COLOURS];
/** Up to four faces by corner. */
export function faces(...corners: ReadonlyArray<readonly [number, number, number]>): Command {
    let [w0, w1] = [0, 0];
    corners.forEach(([x, y, z], i) => {
        w0 |= z << (i * 4);
        w1 |= (x << (i * 8)) | (y << (i * 8 + 4));
    });
    return [(0xb1000000 | w0) >>> 0, w1 >>> 0];
}

/** The model file, unpacked. `own`: textures it carries, each with its bytes. */
export function syntheticModel(
    root: SyntheticNode,
    own: ReadonlyArray<{
        width: number;
        height: number;
        format: number;
        depth: number;
        bytes: readonly number[];
    }> = [],
): Uint8Array {
    const file = new Uint8Array(0x4000);
    const v = new DataView(file.buffer);
    let end = 0x20;
    const take = (size: number): number => {
        const at = end;
        end = (end + size + 7) & ~7;
        return at;
    };
    const parts: Array<readonly [number, number]> = [];

    const configs = take(own.length * 12);
    own.forEach((t, i) => {
        const at = take(t.bytes.length);
        file.set(t.bytes, at);
        v.setUint32(configs + i * 12, FILE + at);
        file.set([t.width, t.height, 1, t.format, t.depth], configs + i * 12 + 4);
    });

    const writeList = (
        commands: readonly Command[] | undefined,
        node: { kind: string; vertices: number; colours: number },
    ) => {
        if (!commands) return 0;
        const at = take((commands.length + 1) * 8);
        const inProp = node.kind === 'prop';
        [...commands, END].forEach(([w0, w1], i) => {
            v.setUint32(at + i * 8, w0 >>> 0);
            const vertices = inProp ? 0x04000000 : FILE + node.vertices;
            const colours = inProp ? 0x06000000 : FILE + node.colours;
            v.setUint32(at + i * 8 + 4, w1 === VERTICES ? vertices : w1 === COLOURS ? colours : w1);
        });
        return FILE + at;
    };
    const writeDrawing = (n: SyntheticNode, rodata: number) => {
        const vertices = take((n.vertices?.length ?? 0) * 12);
        n.vertices?.forEach(([x, y, z, s, t, colour], i) => {
            [x, y, z].forEach((c, k) => v.setInt16(vertices + i * 12 + k * 2, c));
            v.setUint8(vertices + i * 12 + 7, colour * 4);
            v.setInt16(vertices + i * 12 + 8, s);
            v.setInt16(vertices + i * 12 + 10, t);
        });
        /* a prop's colours follow its vertices, on an 8-byte edge */
        const colours = take((n.colours?.length ?? 0) * 4);
        n.colours?.forEach((c, i) =>
            file.set(
                c.map(x => x & 0xff),
                colours + i * 4,
            ),
        );
        const node = { kind: n.kind, vertices, colours };
        v.setUint32(rodata, writeList(n.solid, node));
        v.setUint32(rodata + 4, writeList(n.blended, node));
        v.setUint32(rodata + 0xc, FILE + vertices);
        v.setInt16(rodata + 0x10, n.vertices?.length ?? 0);
        v.setInt16(rodata + 0x12, n.mode ?? 3);
    };
    const writeNode = (n: SyntheticNode, parent: number): number => {
        const at = take(0x18);
        const rodata = take(0x20);
        v.setUint16(at, TYPES[n.kind]);
        v.setUint32(at + 4, FILE + rodata);
        v.setUint32(at + 8, parent === 0 ? 0 : FILE + parent);
        if (n.part !== undefined) parts.push([n.part, at]);
        let previous = 0;
        let first = 0;
        for (const child of n.children ?? []) {
            const c = writeNode(child, at);
            if (previous) v.setUint32(previous + 0xc, FILE + c);
            else first = c;
            previous = c;
        }
        const target = first === 0 ? 0 : FILE + first;
        if (n.kind === 'toggle') v.setUint32(rodata, target);
        else if (n.kind === 'near' || n.kind === 'far') {
            v.setFloat32(rodata, n.kind === 'near' ? 0 : 500);
            v.setUint32(rodata + 8, target);
        } else v.setUint32(at + 0x14, target);
        if (n.kind === 'root') v.setInt16(rodata + 2, n.matrix ?? -1);
        if (n.kind === 'position') {
            (n.at ?? [0, 0, 0]).forEach((c, i) => v.setFloat32(rodata + i * 4, c));
            [n.matrix ?? -1, ...(n.moreMatrices ?? [-1, -1])].forEach((m, i) =>
                v.setInt16(rodata + 0xe + i * 2, m),
            );
        }
        if (n.kind === 'held') {
            (n.at ?? [0, 0, 0]).forEach((c, i) => v.setFloat32(rodata + i * 4, c));
            v.setInt16(rodata + 0xc, n.matrix ?? -1);
        }
        if (n.kind === 'gun' || n.kind === 'prop') writeDrawing(n, rodata);
        return at;
    };

    v.setUint32(0, FILE + writeNode(root, 0));
    const partList = take(parts.length * 6);
    parts.forEach(([number, at], i) => {
        v.setUint32(partList + i * 4, FILE + at);
        v.setInt16(partList + parts.length * 4 + i * 2, number);
    });
    v.setUint32(8, FILE + partList);
    v.setInt16(0xc, parts.length);
    v.setUint16(0x16, own.length);
    v.setUint32(0x18, FILE + configs);
    return file.slice(0, end);
}

/** A 100-unit square facing the viewer, in one colour, `z` towards them. */
export const square = (z = 0): SyntheticVertex[] => [
    [0, 0, z, 0, 0, 0],
    [100, 0, z, 320, 0, 0],
    [100, 100, z, 320, 320, 0],
    [0, 100, z, 0, 320, 0],
];
export const squareFaces = faces([0, 1, 2], [0, 2, 3]);

/** A plain strip of one colour with a neck above it, for a head: the smallest character's body. */
export const plainBody = (colour: readonly [number, number, number, number]): Uint8Array =>
    syntheticModel({
        kind: 'root',
        matrix: 1,
        children: [
            { kind: 'position', matrix: 0, at: [50, 60, 0], children: [{ kind: 'headspot' }] },
            {
                kind: 'prop',
                vertices: square().map(([x, y, ...rest]) => [x, y * 0.3, ...rest] as const),
                colours: [colour],
                solid: [[0xb6000000, 0x3000], setColours, matrix(1), load(0, 4), squareFaces],
            },
        ],
    });

/** A plain strip of one colour, seen from both sides: the smallest model that draws in any pose. */
export const plainModel = (colour: readonly [number, number, number, number]): Uint8Array =>
    syntheticModel({
        kind: 'position',
        matrix: 0,
        children: [
            {
                kind: 'prop',
                vertices: square().map(([x, y, ...rest]) => [x, y * 0.3, ...rest] as const),
                colours: [colour],
                solid: [[0xb6000000, 0x3000], setColours, matrix(0), load(0, 4), squareFaces],
            },
        ],
    });
