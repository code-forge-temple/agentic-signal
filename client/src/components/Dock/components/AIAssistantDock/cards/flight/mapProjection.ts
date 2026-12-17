/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {FlightData} from "./flightData";
import {LatLng, livePoint, radians, trackPoints} from "./flightMath";


export const MAP_WIDTH = 440;
// The least a map shows, in degrees, so two nearby airports don't fill it.
const MIN_SPAN = 6;
// Added on each side, as a share of what the route spans.
const MARGIN = 0.25;
// The map's width over its height, so a north-south route isn't a strip.
const MIN_ASPECT = 1.2;
const MAX_ASPECT = 1.8;
const MAX_LAT = 82;

/** An equirectangular map: x by longitude, scaled by `k` (the cosine of its middle latitude), y by latitude. */
export type MapFrame = {width: number; height: number; west: number; east: number; south: number; north: number; centerLng: number; k: number};

type Span = {min: number; max: number};

const degrees = (value: number) => (value * 180) / Math.PI;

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

/** The map that shows `points` with room around them, in a shape that suits a reply. */
export function mapFrame (points: LatLng[], width = MAP_WIDTH): MapFrame {
    const centerLng = points[0].lng;
    let lng = padded(widened(spanOf(points.map(point => unwrapLng(point.lng, centerLng))), MIN_SPAN));
    let lat = padded(widened(spanOf(points.map(point => point.lat)), MIN_SPAN));
    const k = Math.cos(radians((lat.min + lat.max) / 2));
    const aspect = (sizeOf(lng) * k) / sizeOf(lat);

    if (aspect > MAX_ASPECT) lat = widened(lat, (sizeOf(lng) * k) / MAX_ASPECT);

    if (aspect < MIN_ASPECT) lng = widened(lng, (sizeOf(lat) * MIN_ASPECT) / k);

    lat = {min: Math.max(lat.min, -MAX_LAT), max: Math.min(lat.max, MAX_LAT)};

    return {width, height: Math.round((width * sizeOf(lat)) / (sizeOf(lng) * k)), west: lng.min, east: lng.max, south: lat.min, north: lat.max, centerLng, k};
}

const x = (frame: MapFrame, lng: number) => ((lng - frame.west) / (frame.east - frame.west)) * frame.width;

const y = (frame: MapFrame, lat: number) => ((frame.north - lat) / (frame.north - frame.south)) * frame.height;

export const project = (frame: MapFrame, {lat, lng}: LatLng): [number, number] => [x(frame, unwrapLng(lng, frame.centerLng)), y(frame, lat)];

const pathOf = (points: [number, number][], close = false) =>
    points.map(([px, py], index) => `${index === 0 ? "M" : "L"}${px.toFixed(1)} ${py.toFixed(1)}`).join("") + (close ? "Z" : "");

export const linePath = (frame: MapFrame, points: LatLng[]) => pathOf(points.map(point => project(frame, point)));

// A map spans less than a turn, about a centre within half a turn of 0°: one of these shifts puts any longitude on it.
const TURNS = [-360, 0, 360];

/**
 * A ring of the land outline ([lng, lat, lng, lat, …]) as a path, once for each whole turn it's shifted by that puts it on
 * the map: a ring as wide as Afro-Eurasia (-17° to 180°) may only reach the map one turn away. "" when it's off the map.
 */
function ringPath (ring: number[], frame: MapFrame): string {
    const lngs = ring.filter((_, index) => index % 2 === 0);
    const lats = ring.filter((_, index) => index % 2 === 1);
    const lngSpan = spanOf(lngs);
    const latSpan = spanOf(lats);

    if (latSpan.max < frame.south || latSpan.min > frame.north) return "";

    return TURNS
        .filter(shift => lngSpan.max + shift >= frame.west && lngSpan.min + shift <= frame.east)
        .map(shift => pathOf(lngs.map((lng, index) => [x(frame, lng + shift), y(frame, lats[index])]), true))
        .join("");
}

/** The land outline's rings on the map, as one path. */
export const landPath = (frame: MapFrame, rings: number[][]) => rings.map(ring => ringPath(ring, frame)).join("");

const toVector = ({lat, lng}: LatLng) => [Math.cos(radians(lat)) * Math.cos(radians(lng)), Math.cos(radians(lat)) * Math.sin(radians(lng)), Math.sin(radians(lat))];

/** The shortest route from `from` to `to` (a great circle), as `steps` + 1 points. */
export function greatCircle (from: LatLng, to: LatLng, steps = 64): LatLng[] {
    const a = toVector(from);
    const b = toVector(to);
    const angle = Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

    if (angle < 1e-9) return [from, to];

    return Array.from({length: steps + 1}, (_, step) => {
        const f = step / steps;
        const [p, q] = [Math.sin((1 - f) * angle) / Math.sin(angle), Math.sin(f * angle) / Math.sin(angle)];
        const [vx, vy, vz] = a.map((value, index) => value * p + b[index] * q);

        return {lat: degrees(Math.atan2(vz, Math.hypot(vx, vy))), lng: degrees(Math.atan2(vy, vx))};
    });
}

/** A heading's angle on this map, clockwise from up: east-west distances are stretched by 1 / cos(lat), then scaled by k. */
export function screenAngle (headingDeg: number, lat: number, frame: MapFrame): number {
    const heading = radians(headingDeg);

    return degrees(Math.atan2((Math.sin(heading) * frame.k) / Math.cos(radians(lat)), Math.cos(heading)));
}

/** Everything a flight's map has to show: both airports, the path flown and where it is now. */
export const mapPoints = (data: FlightData): LatLng[] => [data.from, data.to, ...trackPoints(data), ...(data.live ? [livePoint(data.live)] : [])];
