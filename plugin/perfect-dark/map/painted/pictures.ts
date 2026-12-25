/*
 * A map floor's picture: the level's own floor, from the player's ROM, seen from straight above in the
 * frame of its outline (drawing.ts), which the app draws its lines from (DRAWN-01, DRAWN-02).
 */
import {
    decodeTexture,
    hasSmallerCopies,
    packedTexture,
    type TextureRom,
} from '../../pictures/textures.js';
import type { Ground } from '../../nav/ground.js';
import type { Background } from '../background.js';
import { PAGE_HEIGHT, PAGE_WIDTH } from '../drawing.js';
import { readRooms } from '../rooms.js';
import { surfaceOf } from '../surface.js';
import { paint, type Drawn } from './brush.js';
import { floorOf, REACH, type Floor, type Tiles } from './floor.js';
import { finish, gainOf, lightOf } from './light.js';
import { cropTo, type Page } from './page.js';
import { TextureSizes } from './texture-sizes.js';

/** What a background's pictures are made of. */
export interface PaintedLevel {
    bgi: Background;
    ground: Ground;
    /** the file its rooms are drawn from */
    rooms: Uint8Array;
    rom: TextureRom;
}

/** pixels to a unit of the outline's page: sharp on an iPad at the zoom the Map opens at */
export const PICTURE_SCALE = 2;
/* the light is measured on small pictures: it takes every floor's, and a part makes only one */
const MEASURED_SCALE = 0.25;

export function pageOf({ transform: { scale, tx, ty } }: Background, size: number): Page {
    return {
        width: PAGE_WIDTH * size,
        height: Math.round(PAGE_HEIGHT * size),
        scale: scale.value * size,
        left: tx.value * size,
        top: ty.value * size,
    };
}

function tilesOf({ bgi, ground }: PaintedLevel): Tiles {
    const { tiles } = surfaceOf(bgi.clusters, bgi.outlines, ground);
    return bgi.clusters.map((_, i) =>
        tiles.flatMap(({ tile, floor }) => (floor === i ? [tile] : [])),
    );
}

/** Paints every room onto some floors of a level, before the light is evened out. */
function paintRooms({ rooms, rom }: PaintedLevel, page: Page, floors: readonly Floor[]): void {
    const textures = new Map<number, TextureSizes>();
    const textureOf = (id: number): TextureSizes => {
        const known = textures.get(id) ?? new TextureSizes(decodeTexture(packedTexture(rom, id)));
        textures.set(id, known);
        return known;
    };
    const seenThrough: Drawn[] = [];
    const paintAll = (drawn: Drawn): void => floors.forEach(floor => paint(page, floor, drawn));
    for (const { number, surfaces } of readRooms(rooms, id =>
        hasSmallerCopies(packedTexture(rom, id)),
    ))
        for (const surface of surfaces) {
            const drawn = { room: number, surface, texture: textureOf(surface.texture) };
            if (surface.blend) seenThrough.push(drawn);
            else paintAll(drawn);
        }
    seenThrough.forEach(paintAll);
}

/** How much a level's pictures are raised. */
export function gainOfLevel(level: PaintedLevel): number {
    const page = pageOf(level.bgi, MEASURED_SCALE);
    const tiles = tilesOf(level);
    const floors = tiles.map((_, i) => floorOf(page, tiles, i));
    paintRooms(level, page, floors);
    return gainOf(floors.map(lightOf));
}

export interface Picture {
    width: number;
    height: number;
    /** RGBA */
    pixels: Uint8Array;
}

/** The picture of one floor of a level, by its place among them, upper first. */
export function floorPicture(level: PaintedLevel, floor: number, gain: number): Picture {
    const { width, height, ...frame } = pageOf(level.bgi, PICTURE_SCALE);
    const tiles = tilesOf(level);
    /* worked on no larger than its ground: a level often fills a fifth of its page */
    const shownTiles = tiles.slice(floor).flat();
    const crop = cropTo(
        { width, height, ...frame },
        shownTiles.flatMap(({ vertices }) => vertices),
        REACH,
    );
    const shown = floorOf(crop, tiles, floor);
    paintRooms(level, crop, [shown]);
    finish(crop, shown, gain);
    const pixels = new Uint8Array(width * height * 4);
    for (let row = 0; row < crop.height; row++)
        pixels.set(
            shown.pixels.subarray(row * crop.width * 4, (row + 1) * crop.width * 4),
            ((crop.y + row) * width + crop.x) * 4,
        );
    return { width, height, pixels };
}
