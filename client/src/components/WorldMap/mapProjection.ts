/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {degrees, LatLng, radians} from "./geo";


export const MAP_WIDTH = 440;
// The least a map shows, in degrees, so two nearby points don't fill it.
const MIN_SPAN = 6;
// Added on each side, as a share of what the points span.
const MARGIN = 0.25;
// The map's width over its height, so points spread north to south don't make a strip.
const MIN_ASPECT = 1.2;
const MAX_ASPECT = 1.8;
const MAX_LAT = 82;
// A world map leaves out Antarctica's coast, where quakes are rare: it would take a sixth of the map's height.
const WORLD_SOUTH = -65;

/** An equirectangular map: x by longitude, scaled by `k` (the cosine of its middle latitude), y by latitude. */
export type MapFrame = {width: number; height: number; west: number; east: number; south: number; north: number; centerLng: number; k: number};

type Span = {min: number; max: number};

/** `lng` moved by whole turns to within half a turn of `centerLng`, so a route across the 180° line stays in one piece. */
export const unwrapLng = (lng: number, centerLng: number) => centerLng + ((((lng - centerLng + 180) % 360) + 360) % 360) - 180;

const spanOf = (values: number[]): Span => ({min: Math.min(...values), max: Math.max(...values)});

const sizeOf = ({min, max}: Span) => max - min;

/** `span` widened about its middle to at least `size`. */
function widened (span: Span, size: number): Span {
    const extra = Math.max(0, size - sizeOf(span)) / 2;

    return {min: span.min - extra, max: span.max + extra};
}

const padded = (span: Span): Span => widened(span, sizeOf(span) * (1 + 2 * MARGIN));

/** A map never shows more than a turn of longitude, whatever its margins ask for. */
function withinTurn (lng: Span): Span {
    const middle = (lng.min + lng.max) / 2;

    return sizeOf(lng) > 360 ? {min: middle - 180, max: middle + 180} : lng;
}

const clampedLat = (lat: Span): Span => ({min: Math.max(lat.min, -MAX_LAT), max: Math.min(lat.max, MAX_LAT)});

/** The longitudes along a path, each within half a turn of the one before: a path past half a turn keeps going its way. */
function lngsAlong (points: LatLng[]): number[] {
    const lngs = [points[0].lng];

    points.slice(1).forEach((point, index) => lngs.push(unwrapLng(point.lng, lngs[index])));

    return lngs;
}

/**
 * The map that shows `points` with room around them, in a shape that suits a reply. They're a path, in its order: one
 * going the long way round, such as Singapore to New York over the Pacific, ends on the side it heads for.
 */
export function mapFrame (points: LatLng[], width = MAP_WIDTH): MapFrame {
    const path = spanOf(lngsAlong(points));
    // The middle, not the start: `project` then puts every point of the path where it was unwrapped to.
    const centerLng = (path.min + path.max) / 2;
    let lng = withinTurn(padded(widened(path, MIN_SPAN)));
    let lat = padded(widened(spanOf(points.map(point => point.lat)), MIN_SPAN));
    const k = Math.cos(radians((lat.min + lat.max) / 2));
    const aspect = (sizeOf(lng) * k) / sizeOf(lat);

    if (aspect > MAX_ASPECT) lat = widened(lat, (sizeOf(lng) * k) / MAX_ASPECT);

    if (aspect < MIN_ASPECT) lng = withinTurn(widened(lng, (sizeOf(lat) * MIN_ASPECT) / k));

    lat = clampedLat(lat);

    return {width, height: Math.round((width * sizeOf(lat)) / (sizeOf(lng) * k)), west: lng.min, east: lng.max, south: lat.min, north: lat.max, centerLng, k};
}

/** The whole world, a turn of longitude about `centerLng`, unstretched (k = 1). */
export function worldFrame (centerLng: number, width = MAP_WIDTH): MapFrame {
    const height = Math.round((width * (MAX_LAT - WORLD_SOUTH)) / 360);

    return {width, height, west: centerLng - 180, east: centerLng + 180, south: WORLD_SOUTH, north: MAX_LAT, centerLng, k: 1};
}

/**
 * `frame` widened about its middle to the shape of a box `width` × `height` px, such as an Open large dialog, with a
 * unit to a pixel: west and east for a wider box, south and north for a taller one. A map can't go past a turn of
 * longitude or the poles' limit, so it may end up smaller than the box on one side.
 */
export function fitFrame (frame: MapFrame, width: number, height: number): MapFrame {
    const box = width / height;
    const lng = widened({min: frame.west, max: frame.east}, Math.min(360, ((frame.north - frame.south) * box) / frame.k));
    const lat = clampedLat(widened({min: frame.south, max: frame.north}, (sizeOf(lng) * frame.k) / box));
    const shape = (sizeOf(lng) * frame.k) / sizeOf(lat);
    const size = shape >= box ? {width, height: Math.round(width / shape)} : {width: Math.round(height * shape), height};

    return {...frame, ...size, west: lng.min, east: lng.max, south: lat.min, north: lat.max};
}

const x = (frame: MapFrame, lng: number) => ((lng - frame.west) / (frame.east - frame.west)) * frame.width;

const y = (frame: MapFrame, lat: number) => ((frame.north - lat) / (frame.north - frame.south)) * frame.height;

export const project = (frame: MapFrame, {lat, lng}: LatLng): [number, number] => [x(frame, unwrapLng(lng, frame.centerLng)), y(frame, lat)];

// How far inside its edge a map marks a point beyond it, so the mark isn't cut off.
const EDGE = 8;

/** Where to mark a point: at the map's edge when it's too far north or south for the map to reach. */
export function projectOnMap (frame: MapFrame, point: LatLng): [number, number] {
    const [px, py] = project(frame, point);

    if (py < 0) return [px, EDGE];

    return [px, py > frame.height ? frame.height - EDGE : py];
}

const pathOf = (points: [number, number][], close = false) =>
    points.map(([px, py], index) => `${index === 0 ? "M" : "L"}${px.toFixed(1)} ${py.toFixed(1)}`).join("") + (close ? "Z" : "");

/** `points` as a line, broken where it leaves one side of the map to come back on the other. */
export function linePath (frame: MapFrame, points: LatLng[]): string {
    const halfTurn = (180 / (frame.east - frame.west)) * frame.width;
    const pieces: [number, number][][] = [];

    points.map(point => project(frame, point)).forEach((point, index, all) => {
        if (index === 0 || Math.abs(point[0] - all[index - 1][0]) > halfTurn) pieces.push([]);

        pieces[pieces.length - 1].push(point);
    });

    return pieces.map(piece => pathOf(piece)).join("");
}

// A map spans a turn at most, about a centre within a turn of 0°: one of these shifts puts any longitude on it.
const TURNS = [-360, 0, 360];

/**
 * A ring of the land outline or a border ([lng, lat, lng, lat, …]) as a path, closed for a ring, once for each whole
 * turn it's shifted by that puts it on the map: a ring as wide as Afro-Eurasia (-17° to 180°) may only reach the map
 * one turn away. "" when it's off the map.
 */
function shapePath (points: number[], frame: MapFrame, close: boolean): string {
    const lngs = points.filter((_, index) => index % 2 === 0);
    const lats = points.filter((_, index) => index % 2 === 1);
    const lngSpan = spanOf(lngs);
    const latSpan = spanOf(lats);

    if (latSpan.max < frame.south || latSpan.min > frame.north) return "";

    return TURNS
        .filter(shift => lngSpan.max + shift >= frame.west && lngSpan.min + shift <= frame.east)
        .map(shift => pathOf(lngs.map((lng, index) => [x(frame, lng + shift), y(frame, lats[index])]), close))
        .join("");
}

/** The land outline's rings on the map, as one path. */
export const landPath = (frame: MapFrame, rings: number[][]) => rings.map(ring => shapePath(ring, frame, true)).join("");

/** The countries' borders on the map, as one path of open lines. */
export const bordersPath = (frame: MapFrame, lines: number[][]) => lines.map(line => shapePath(line, frame, false)).join("");

/** A heading's angle on this map, clockwise from up: east-west distances are stretched by 1 / cos(lat), then scaled by k. */
export function screenAngle (headingDeg: number, lat: number, frame: MapFrame): number {
    const heading = radians(headingDeg);

    return degrees(Math.atan2((Math.sin(heading) * frame.k) / Math.cos(radians(lat)), Math.cos(heading)));
}
