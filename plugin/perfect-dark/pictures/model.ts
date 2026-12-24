/*! Derived from the Perfect Dark decompilation's src/lib/model.c and src/include/types.h, and the
 * port's port/fast3d/gfx_pc.cpp (https://github.com/fgsfdsfgs/perfect_dark, MIT, Copyright (c)
 * 2022 Ryan Dwyer; fast3d Copyright (c) 2020 Emill, MaikelChan) */
import { guard } from './guard.js';

/*
 * A model file, unpacked: a tree of nodes, some placing their children, some holding an F3DEX
 * display list of Rare's dialect (12-byte vertices, four triangles to a command). Read into the
 * faces a picture draws, already turned to the pose it is drawn in, since the light and the shine
 * depend on it. Big-endian; an address is 0x05xxxxxx, an offset in the file.
 */

/** Three rows: where the drawn x, y and z come from. */
export type Rotation = readonly [Axis, Axis, Axis];
export type Axis = readonly [number, number, number];

/** A texture in the ROM's bank, or one the model file carries itself. */
export type TextureRef = { from: 'bank'; id: number } | { from: 'model'; config: OwnTexture };

export interface OwnTexture {
    at: number;
    width: number;
    height: number;
    /** G_IM_FMT_* and G_IM_SIZ_* */
    format: number;
    depth: number;
    /** where its colours start, for a texture of palette indices */
    paletteAt: number | null;
}

export type Wrap = 'repeat' | 'clamp' | 'mirror';

export interface Corner {
    x: number;
    y: number;
    z: number;
    /** in texels */
    s: number;
    t: number;
    /** 0 to 1 */
    r: number;
    g: number;
    b: number;
    a: number;
}

export interface Material {
    texture: TextureRef | null;
    wrapS: Wrap;
    wrapT: Wrap;
    /** drawn over what's behind it by its alpha; otherwise solid */
    blend: boolean;
    /** lies on the surface it was drawn on */
    decal: boolean;
    writesDepth: boolean;
    cullBack: boolean;
}

export interface Face {
    corners: readonly [Corner, Corner, Corner];
    material: Material;
}

const NODE = {
    root: 0x01,
    position: 0x02,
    gunList: 0x04,
    distance: 0x08,
    toggle: 0x12,
    held: 0x15,
    headspot: 0x17,
    list: 0x18,
};
const OP = {
    matrix: 0x01,
    vertices: 0x04,
    colours: 0x07,
    fourTriangles: 0xb1,
    clearGeometry: 0xb6,
    setGeometry: 0xb7,
    end: 0xb8,
    otherModeLow: 0xb9,
    texture: 0xbb,
    bankTexture: 0xc0,
    loadPalette: 0xf0,
    tile: 0xf5,
    tileSize: 0xf2,
    imageAt: 0xfd,
};
/* commands that change nothing a picture shows: how the console syncs and loads, the filter, and
 * the combiner, which every item's model sets to texture times shade */
const IGNORED = new Set([0xb3, 0xb4, 0xba, 0xe6, 0xe7, 0xe8, 0xe9, 0xf3, 0xfc]);
const CULL_BACK = 0x2000;
const LIGHTING = 0x20000;
const SHINE = 0x40000;
const BLEND = 0x4000;
const DECAL = 0xc00;
const WRITES_DEPTH = 0x20;
/* which bits of the mode word a command sets: these are the render mode's */
const RENDER_MODE = 0x031d;
const VERTEX_BYTES = 12;
const NODE_BYTES = 0x18;
const MATRIX_BYTES = 0x40;
const CONFIG_BYTES = 12;
const MAX_NODES = 2000;
const HALF_TEXEL = 0.5;

/* the menu's light: grey from all round, white from up and left behind the viewer
 * (menuRenderModel's lights) */
const AMBIENT = 0x96 / 255;
const LIGHT = unit([-0x4e, 0x4d, 0x2e]);

function unit(v: Axis): Axis {
    const length = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
}
const dot = (a: Axis, b: Axis) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const turn = (r: Rotation, v: Axis): Axis => [dot(r[0], v), dot(r[1], v), dot(r[2], v)];
/* `b`'s turn, then `a`'s */
function both(a: Rotation, b: Rotation): Rotation {
    const row = ([x, y, z]: Axis): Axis => [
        x * b[0][0] + y * b[1][0] + z * b[2][0],
        x * b[0][1] + y * b[1][1] + z * b[2][1],
        x * b[0][2] + y * b[1][2] + z * b[2][2],
    ];
    return [row(a[0]), row(a[1]), row(a[2])];
}

/** Where a part of a model stands, and how it is turned there. */
export interface Placement {
    at: Axis;
    turned: Rotation;
}
export const UNMOVED: Placement = {
    at: [0, 0, 0],
    turned: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
    ],
};
const wrapOf = (bits: number): Wrap => (bits & 2 ? 'clamp' : bits & 1 ? 'mirror' : 'repeat');

interface ListNode {
    solidAt: number;
    blendedAt: number;
    /** where segments 4 (vertices) and 6 (their colours) stand, in a prop's list */
    verticesAt: number;
    coloursAt: number;
    /** the game sets the first render mode; else the list goes on in the one before it */
    setsMode: boolean;
}

class ModelFile {
    readonly view: DataView;
    constructor(bytes: Uint8Array) {
        this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
    pointer(at: number): number {
        return this.view.getUint32(at) & 0xffffff;
    }
    s16(at: number): number {
        return this.view.getInt16(at);
    }

    /** Part number → the node that carries it. */
    parts(): Map<number, number> {
        const at = this.pointer(8);
        const count = this.s16(0xc);
        const parts = new Map<number, number>();
        for (let i = 0; i < count; i++)
            parts.set(this.s16(at + count * 4 + i * 2), this.pointer(at + i * 4));
        return parts;
    }

    ownTextures(): Map<number, OwnTexture> {
        const at = this.pointer(0x18);
        const textures = new Map<number, OwnTexture>();
        for (let i = 0; i < this.view.getUint16(0x16); i++) {
            const c = at + i * CONFIG_BYTES;
            if (this.view.getUint8(c) !== 5) continue;
            textures.set(this.pointer(c), {
                at: this.pointer(c),
                width: this.view.getUint8(c + 4),
                height: this.view.getUint8(c + 5),
                format: this.view.getUint8(c + 7),
                depth: this.view.getUint8(c + 8),
                paletteAt: null,
            });
        }
        return textures;
    }
}

interface Posture {
    hidden: ReadonlySet<number>;
    joints: ReadonlyMap<number, Rotation>;
    base: Placement;
}

/* the tree, walked once: where each matrix stands, and the display lists in drawing order */
function walk(file: ModelFile, { hidden, joints, base }: Posture) {
    /* a head draws by its body's neck, which every body has as its matrix 0 */
    const matrices = new Map<number, Placement>(base === UNMOVED ? [] : [[0, base]]);
    const lists: ListNode[] = [];
    let headspot: Placement | null = null;
    let seen = 0;

    const place = (at: number, rodata: number, parent: Placement): Placement => {
        /* the menu animates the model from its root, whose own position it then ignores */
        if (file.pointer(at + 8) === 0) return parent;
        const own = (i: number) => file.view.getFloat32(rodata + i * 4);
        const [x, y, z] = turn(parent.turned, [own(0), own(1), own(2)]);
        return {
            at: [parent.at[0] + x, parent.at[1] + y, parent.at[2] + z],
            turned: parent.turned,
        };
    };
    const visit = (at: number, parent: Placement): void => {
        guard(++seen <= MAX_NODES, 'a model has no end of nodes');
        guard(at + NODE_BYTES <= file.view.byteLength, 'a model node runs off the file');
        const type = file.view.getUint16(at) & 0xff;
        const rodata = file.pointer(at + 4);
        let here = parent;
        let child = file.pointer(at + 0x14);
        if (type === NODE.root) {
            matrices.set(file.s16(rodata + 2), parent);
        } else if (type === NODE.position || type === NODE.held) {
            here = place(at, rodata, parent);
            /* only a position names its joint; a held part has its matrix there */
            const joint = type === NODE.position ? joints.get(file.s16(rodata + 0xc)) : undefined;
            if (joint) {
                /* the game turns a joint's second and third matrices, which blend the skin over
                 * it, only part of the way; no joint turned here has one */
                const blends = [0x10, 0x12].some(i => file.s16(rodata + i) >= 0);
                guard(!blends, 'a turned joint blends its skin, which this does not draw');
                here = { ...here, turned: both(here.turned, joint) };
            }
            const indices = type === NODE.held ? [0xc] : [0xe, 0x10, 0x12];
            for (const i of indices) {
                const index = file.s16(rodata + i);
                if (index >= 0) matrices.set(index, here);
            }
        } else if (type === NODE.headspot) {
            headspot = parent;
        } else if (type === NODE.toggle) {
            child = hidden.has(at) ? 0 : file.pointer(rodata);
        } else if (type === NODE.distance) {
            /* the near version: the one drawn from no distance at all */
            child = file.view.getFloat32(rodata) <= 0 ? file.pointer(rodata + 8) : 0;
        } else if (type === NODE.gunList || type === NODE.list) {
            const verticesAt = file.pointer(rodata + 0xc);
            const modeAt = rodata + 0x12;
            lists.push({
                solidAt: file.pointer(rodata),
                blendedAt: file.pointer(rodata + 4),
                verticesAt,
                coloursAt: (verticesAt + file.s16(rodata + 0x10) * VERTEX_BYTES + 7) & ~7,
                setsMode: file.s16(modeAt) !== 0,
            });
        }
        for (let c = child; c !== 0; c = file.pointer(c + 0xc)) visit(c, here);
    };
    for (let n = file.pointer(0); n !== 0; n = file.pointer(n + 0xc)) visit(n, base);
    return { matrices, lists, headspot };
}

/* One reader for the whole model: corners, texture and modes carry over from one list to the next,
 * as they stay in the console, and some lists start by drawing corners the last one loaded. */
class ListReader {
    readonly faces: Face[] = [];
    private readonly corners: Array<Corner | undefined> = [];
    private place = UNMOVED;
    private coloursAt = 0;
    private geometry = CULL_BACK;
    private scale = { s: 1, t: 1 };
    private origin = 0;
    private own: OwnTexture | null = null;
    private node: ListNode | null = null;
    private material: Material = {
        texture: null,
        wrapS: 'repeat',
        wrapT: 'repeat',
        blend: false,
        decal: false,
        writesDepth: true,
        cullBack: true,
    };

    constructor(
        private readonly file: ModelFile,
        private readonly scene: {
            matrices: ReadonlyMap<number, Placement>;
            ownTextures: ReadonlyMap<number, OwnTexture>;
            pose: Rotation;
            hasSmallerCopies: (texture: number) => boolean;
        },
    ) {}

    /* segment 4 is a prop's vertices, 6 their colours, 5 the file itself */
    private address(w1: number): number {
        const offset = w1 & 0xffffff;
        guard(this.node !== null, 'a model list belongs to no node');
        switch (w1 >>> 24) {
            case 4:
                return this.node.verticesAt + offset;
            case 5:
                return offset;
            case 6:
                return this.node.coloursAt + offset;
            default:
                throw new Error(`a model list points into segment ${w1 >>> 24}`);
        }
    }

    private corner(at: number): Corner {
        const { view } = this.file;
        const { pose } = this.scene;
        const { at: stand, turned } = this.place;
        const own = turn(turned, [this.file.s16(at), this.file.s16(at + 2), this.file.s16(at + 4)]);
        const [x, y, z] = turn(pose, [own[0] + stand[0], own[1] + stand[1], own[2] + stand[2]]);
        const c = this.coloursAt + view.getUint8(at + 7);
        const a = view.getUint8(c + 3) / 255;
        const st = {
            s: (this.file.s16(at + 8) * this.scale.s) / 32,
            t: (this.file.s16(at + 10) * this.scale.t) / 32,
        };
        if ((this.geometry & LIGHTING) === 0) {
            const colour = (i: number) => view.getUint8(c + i) / 255;
            return { x, y, z, ...st, r: colour(0), g: colour(1), b: colour(2), a };
        }
        const raw: Axis = [view.getInt8(c), view.getInt8(c + 1), view.getInt8(c + 2)];
        const normal = unit(turn(pose, turn(turned, raw)));
        const light = Math.min(1, AMBIENT + Math.max(0, dot(normal, LIGHT)));
        if ((this.geometry & SHINE) !== 0) {
            /* a texture that stands still while the model turns: placed by where the face looks */
            st.s = (((normal[0] + 1) / 4) * this.scale.s * 0x10000) / 32;
            st.t = (((normal[1] + 1) / 4) * this.scale.t * 0x10000) / 32;
        }
        return { x, y, z, ...st, r: light, g: light, b: light, a };
    }

    private vertices(w0: number, w1: number): void {
        const first = (w0 >>> 16) & 15;
        const count = Math.floor((w0 & 0xffff) / VERTEX_BYTES);
        const at = this.address(w1);
        for (let i = 0; i < count; i++)
            this.corners[first + i] = this.corner(at + i * VERTEX_BYTES);
    }

    private triangles(w0: number, w1: number): void {
        const material = { ...this.material, cullBack: (this.geometry & CULL_BACK) !== 0 };
        const shift = (c: Corner): Corner => ({ ...c, s: c.s - this.origin, t: c.t - this.origin });
        for (let i = 0; i < 4; i++) {
            const x = (w1 >>> (i * 8)) & 15;
            const y = (w1 >>> (i * 8 + 4)) & 15;
            const z = (w0 >>> (i * 4)) & 15;
            if (x === y && y === z) continue;
            const [a, b, c] = [this.corners[x], this.corners[y], this.corners[z]];
            guard(a !== undefined && b !== undefined && c !== undefined, 'a face has no corner');
            this.faces.push({ corners: [shift(a), shift(b), shift(c)], material });
        }
    }

    private bankTexture(w0: number, w1: number): void {
        this.own = null;
        const id = w1 & 0xfff;
        /* the game leaves the half texel out for a texture that comes with smaller copies */
        this.origin = ((w0 >>> 18) & 3) === 2 && !this.scene.hasSmallerCopies(id) ? HALF_TEXEL : 0;
        this.material = {
            ...this.material,
            texture: { from: 'bank', id },
            wrapS: TILE_WRAPS[(w0 >>> 22) & 3] ?? 'repeat',
            wrapT: TILE_WRAPS[(w0 >>> 20) & 3] ?? 'repeat',
        };
    }

    private imageAt(w1: number): void {
        const config = this.scene.ownTextures.get(this.address(w1));
        guard(config !== undefined, 'a model draws a texture it does not list');
        this.own = { ...config };
        this.material = { ...this.material, texture: { from: 'model', config: this.own } };
    }

    /* the first tile is the full-size image; the rest are its smaller copies */
    private tile(op: number, w0: number, w1: number): void {
        if (((w1 >>> 24) & 7) !== 0) return;
        if (op === OP.tileSize) {
            this.origin = ((w0 >>> 12) & 0xfff) / 4;
            return;
        }
        guard(this.own !== null, 'a model sets a tile for no texture of its own');
        /* the tile's word is how it is drawn: the IR Scanner's own list calls a 4-bit one 16-bit */
        this.own.format = (w0 >>> 21) & 7;
        this.own.depth = (w0 >>> 19) & 3;
        this.material = {
            ...this.material,
            wrapS: wrapOf((w1 >>> 8) & 3),
            wrapT: wrapOf((w1 >>> 18) & 3),
        };
    }

    private otherMode(w1: number): void {
        this.material = {
            ...this.material,
            blend: (w1 & BLEND) !== 0,
            decal: (w1 & DECAL) === DECAL,
            writesDepth: (w1 & WRITES_DEPTH) !== 0,
        };
    }

    /** Both of a node's lists: the solid one, then the see-through one laid over it. */
    draw(node: ListNode): void {
        this.node = node;
        for (const [at, blend] of [
            [node.solidAt, false],
            [node.blendedAt, true],
        ] as const) {
            if (at === 0) continue;
            if (node.setsMode)
                this.material = { ...this.material, blend, decal: false, writesDepth: !blend };
            this.read(at);
        }
    }

    private read(start: number): void {
        for (let at = start; ; at += 8) {
            const w0 = this.file.view.getUint32(at);
            const w1 = this.file.view.getUint32(at + 4);
            const op = w0 >>> 24;
            if (op === OP.end) return;
            this.command(op, w0, w1);
        }
    }

    private command(op: number, w0: number, w1: number): void {
        switch (op) {
            case OP.matrix: {
                const index = (w1 & 0xffffff) / MATRIX_BYTES;
                const place = this.scene.matrices.get(index);
                guard(place !== undefined, `a model list uses matrix ${index}, which no node sets`);
                this.place = place;
                return;
            }
            case OP.colours:
                this.coloursAt = this.address(w1);
                return;
            case OP.vertices:
                return this.vertices(w0, w1);
            case OP.fourTriangles:
                return this.triangles(w0, w1);
            case OP.clearGeometry:
                this.geometry &= ~w1;
                return;
            case OP.setGeometry:
                this.geometry |= w1;
                return;
            case OP.texture:
                this.scale = { s: (w1 >>> 16) / 0x10000, t: (w1 & 0xffff) / 0x10000 };
                return;
            case OP.bankTexture:
                return this.bankTexture(w0, w1);
            case OP.imageAt:
                return this.imageAt(w1);
            case OP.loadPalette:
                guard(this.own !== null, 'a model loads colours for no texture');
                this.own.paletteAt = this.own.at + (((w0 >>> 12) & 0xfff) / 4) * 2;
                return;
            case OP.tile:
            case OP.tileSize:
                return this.tile(op, w0, w1);
            case OP.otherModeLow:
                /* the render mode; the same command sets the alpha test, which nothing here uses */
                if ((w0 & 0xffff) === RENDER_MODE) this.otherMode(w1);
                return;
            default:
                guard(IGNORED.has(op), `a model list has a command 0x${op.toString(16)}`);
        }
    }
}

const TILE_WRAPS: readonly Wrap[] = ['repeat', 'clamp', 'mirror'];

/** The numbers of the parts a model names. */
export const modelParts = (bytes: Uint8Array): number[] => [...new ModelFile(bytes).parts().keys()];

interface ModelView {
    pose: Rotation;
    hiddenParts: readonly number[];
    hasSmallerCopies: (texture: number) => boolean;
    /** by joint number, how a character's joint is turned from the model's rest pose */
    joints?: ReadonlyMap<number, Rotation>;
    /** where the model stands: a head, at its body's neck */
    base?: Placement;
}

/** A model's faces in its rest pose but for `joints`, turned by `pose`, in the order the game draws them.
 * Parts numbered in `hiddenParts` are left out, `headspot` is where a body's head goes; `hasSmallerCopies` is asked by texture number. */
export function readModel(
    bytes: Uint8Array,
    view: ModelView,
): { faces: Face[]; headspot: Placement | null } {
    const file = new ModelFile(bytes);
    const parts = file.parts();
    const hidden = new Set<number>();
    for (const part of view.hiddenParts) {
        const node = parts.get(part);
        if (node !== undefined) hidden.add(node);
    }
    const { matrices, lists, headspot } = walk(file, {
        hidden,
        joints: view.joints ?? new Map(),
        base: view.base ?? UNMOVED,
    });
    const reader = new ListReader(file, {
        matrices,
        ownTextures: file.ownTextures(),
        pose: view.pose,
        hasSmallerCopies: view.hasSmallerCopies,
    });
    for (const node of lists) reader.draw(node);
    return { faces: reader.faces, headspot };
}

/** The faces alone, of a model that takes no other. */
export const readModelFaces = (bytes: Uint8Array, view: ModelView): Face[] =>
    readModel(bytes, view).faces;
