/* One stage's map: its layers, each with its floorplan, affine and landmarks. */
import type { MapLandmark, MapLayer } from '@mabelguide/sdk';
import { num } from '../../py.js';
import type { Stage } from '../data/stages.js';
import type { Standing } from '../nav/ground.js';
import type { Background } from './background.js';
import { isInStorey, type Cluster } from './clusters.js';
import { PIN_MARGIN, inViewBox, pickLandmarks, type Landmark, type Vec3 } from './landmarks.js';
import type { Pin } from './pins.js';

const VIEW_BOX: [number, number] = [1000, 950];
const HYSTERESIS_MS = 500;
/* Joanna's vv_theta turns the arrow clockwise from up, half a turn out (checked live in Chicago) */
const HEADING_OFFSET_DEG = 180;

export interface StageMap {
    bgi: Background;
    spawn: Vec3 | undefined;
    pins: Pin[];
    /** pins every layer shows, one with placed landmarks too */
    pickups: Pin[];
    /** layers (by floorplan id) that show these landmarks instead of generated ones */
    placed: ReadonlyMap<string, Landmark[]>;
    /** the ground a place stands on or beside: its room and height; undefined with none near it */
    groundAt: (at: Vec3) => Standing | undefined;
}

const inRange = (y: number, [lo, hi]: [number, number]): boolean => lo <= y && y <= hi;

function toMapLandmark(lm: Landmark): MapLandmark {
    const world: [number, number, number] = [
        num(lm.world[0] ?? 0),
        num(lm.world[1] ?? 0),
        num(lm.world[2] ?? 0),
    ];
    const { id, label, kind, requiresObjective, spoilerFree } = lm;
    const out: MapLandmark = { id, label, world, kind };
    if (requiresObjective !== undefined) out.requiresObjective = requiresObjective;
    if (spoilerFree !== undefined) out.spoilerFree = spoilerFree;
    if (lm.category !== undefined) out.category = lm.category;
    if (lm.collectedBy !== undefined) out.collectedBy = lm.collectedBy;
    if (lm.hiddenWhen !== undefined) out.hiddenWhen = lm.hiddenWhen;
    if (lm.context !== undefined) out.context = lm.context;
    return out;
}

function pinToLandmark({ room: _room, ...landmark }: Pin): Landmark {
    return landmark;
}

/* A place belongs to the layer that draws its room, or that of the ground it's on. The layers'
 * heights overlap, so they decide only for a place in a room no layer draws, or two (Chicago's
 * stairs), or near no ground:
 * the app routes to the first layer that lists a pin, and a pin on a second one is on a floor it
 * isn't on. Floors cut by storey go by the height of that ground alone. */
function isOnLayer(at: Vec3, room: number | null, cluster: Cluster, m: StageMap): boolean {
    const { clusters } = m.bgi;
    if (clusters.length === 1) return true;
    const ground = m.groundAt(at);
    if (cluster.storey && ground) return isInStorey(cluster.storey, ground.height);
    const stood = room ?? ground?.room;
    const byHeight = (among: readonly Cluster[]) => among.find(c => inRange(num(at[1]), c.yRange));
    const drawing = clusters.filter(c => stood !== undefined && c.rooms.includes(stood));
    return (byHeight(drawing) ?? drawing[0] ?? byHeight(clusters)) === cluster;
}

function layerLandmarks(cluster: Cluster, m: StageMap): Landmark[] {
    const onLayer = (pins: readonly Pin[]): Landmark[] =>
        pins
            .filter(pin => inViewBox(m.bgi.transform, pin.world[0], pin.world[2], PIN_MARGIN))
            .filter(pin => isOnLayer(pin.world, pin.room, cluster, m))
            .map(pinToLandmark);
    const placed = m.placed.get(cluster.slug);
    if (placed) return [...placed, ...onLayer(m.pickups)];
    const spawnOnLayer = m.spawn !== undefined && isOnLayer(m.spawn, null, cluster, m);
    const landmarks = pickLandmarks(m.bgi, cluster.rooms, spawnOnLayer ? m.spawn : undefined);
    return [...landmarks, ...onLayer(m.pins), ...onLayer(m.pickups)];
}

/** A stage's own id for a floor of its background, which other stages may have too. */
export const layerId = ({ locId }: Stage, { slug }: Cluster): string =>
    slug.startsWith(`${locId}-`) ? slug : `${locId}-${slug}`;

/** The floorplan id of each of a stage's layers is its cluster's slug (maps/<slug>.svg). */
export function stageMap(
    stage: Stage,
    m: StageMap,
): { viewBox: [number, number]; hysteresisMs: number; layers: MapLayer[] } {
    const affine = m.bgi.affine.map(num);
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = affine;
    return {
        viewBox: VIEW_BOX,
        hysteresisMs: HYSTERESIS_MS,
        layers: m.bgi.clusters.map((cluster, i) => ({
            id: layerId(stage, cluster),
            name: cluster.name,
            priority: i + 1,
            rooms: cluster.rooms,
            yRange: cluster.yRange,
            svg: `maps/${cluster.slug}.svg`,
            affine: [a, b, c, d, e, f],
            headingOffsetDeg: HEADING_OFFSET_DEG,
            headingSign: 1,
            landmarks: layerLandmarks(cluster, m).map(toMapLandmark),
        })),
    };
}
