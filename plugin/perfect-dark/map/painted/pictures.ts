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
import { walkedGround } from '../../nav/walked.js';
import type { Background } from '../background.js';
import type { Waypoint } from '../level-files.js';
import { PAGE_HEIGHT, PAGE_WIDTH } from '../drawing.js';
import { readRooms } from '../rooms.js';
import { surfaceOf } from '../surface.js';
import { paint, type Drawn } from './brush.js';
import { floorOf, REACH, type Floor, type Tiles } from './floor.js';
import { finish, gainOf, lightOf } from './light.js';
import { cropTo, type Crop, type Page } from './page.js';
import { TextureSizes } from './texture-sizes.js';

/** What a background's pictures are made of: all of its floors and rooms, read once. */
export interface PaintedLevel {
    bgi: Background;
    tiles: Tiles;
    /** the solid surfaces, then those seen through */
    drawn: readonly Drawn[];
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

function tilesOf({ bgi, ground, waypoints }: LevelGround): Tiles {
    const { tiles } = surfaceOf(bgi.clusters, bgi.outlines, ground);
    const walked = walkedGround(ground, waypoints);
    return bgi.clusters.map((_, i) =>
        tiles.flatMap(({ tile, floor }) =>
            floor === i ? [{ ...tile, isRoof: !walked.has(tile) }] : [],
        ),
    );
}

/** A level's floors, its ground, and the waypoints of every mission on it. */
interface LevelGround {
    bgi: Background;
    ground: Ground;
    waypoints: readonly Waypoint[];
}

/** Reads a level for its pictures. `rooms`: the file its rooms are drawn from. */
export function readLevel(level: LevelGround, rooms: Uint8Array, rom: TextureRom): PaintedLevel {
    const textures = new Map<number, TextureSizes>();
    const textureOf = (id: number): TextureSizes => {
        const known = textures.get(id) ?? new TextureSizes(decodeTexture(packedTexture(rom, id)));
        textures.set(id, known);
        return known;
    };
    const solid: Drawn[] = [];
    const seenThrough: Drawn[] = [];
    for (const { number, surfaces } of readRooms(rooms, id =>
        hasSmallerCopies(packedTexture(rom, id)),
    ))
        for (const { corners, ...surface } of surfaces)
            (surface.blend ? seenThrough : solid).push({
                room: number,
                /* a list of numbers takes twice the memory */
                surface: { ...surface, corners: Float64Array.from(corners) },
                texture: textureOf(surface.texture),
            });
    return { bgi: level.bgi, tiles: tilesOf(level), drawn: [...solid, ...seenThrough] };
}

/** Paints every room onto some floors of a level, before the light is evened out. */
function paintRooms({ drawn }: PaintedLevel, page: Page, floors: readonly Floor[]): void {
    for (const surface of drawn) for (const floor of floors) paint(page, floor, surface);
}

/** How much a level's pictures are raised. */
export function gainOfLevel(level: PaintedLevel): number {
    const page = pageOf(level.bgi, MEASURED_SCALE);
    const floors = level.tiles.map((_, i) => floorOf(page, level.tiles, i));
    paintRooms(level, page, floors);
    return gainOf(floors.map(lightOf));
}

export interface Picture {
    width: number;
    height: number;
    /** RGBA */
    pixels: Uint8Array;
}

/** One floor of a level, by its place among them, upper first, as the rooms paint it. */
export function paintedFloor(level: PaintedLevel, floor: number): { crop: Crop; shown: Floor } {
    const page = pageOf(level.bgi, PICTURE_SCALE);
    /* worked on no larger than its ground: a level often fills a fifth of its page */
    const shownTiles = level.tiles.slice(floor).flat();
    const crop = cropTo(
        page,
        shownTiles.flatMap(({ vertices }) => vertices),
        REACH,
    );
    const shown = floorOf(crop, level.tiles, floor);
    paintRooms(level, crop, [shown]);
    return { crop, shown };
}

/** The picture of one floor of a level. */
export function floorPicture(level: PaintedLevel, floor: number, gain: number): Picture {
    const { width, height } = pageOf(level.bgi, PICTURE_SCALE);
    const { crop, shown } = paintedFloor(level, floor);
    finish(crop, shown, gain);
    const pixels = new Uint8Array(width * height * 4);
    for (let row = 0; row < crop.height; row++)
        pixels.set(
            shown.pixels.subarray(row * crop.width * 4, (row + 1) * crop.width * 4),
            ((crop.y + row) * width + crop.x) * 4,
        );
    return { width, height, pixels };
}
