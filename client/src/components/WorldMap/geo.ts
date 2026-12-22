/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

/** A point on the Earth, in degrees. */
export type LatLng = {lat: number; lng: number};

const EARTH_RADIUS_KM = 6371.0088;

export const radians = (degrees: number) => (degrees * Math.PI) / 180;

export const degrees = (value: number) => (value * 180) / Math.PI;

/** The shortest distance between two points on the Earth (haversine). */
export function distanceKm (a: LatLng, b: LatLng): number {
    const dLat = radians(b.lat - a.lat);
    const dLng = radians(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;

    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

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

/**
 * The points `radiusKm` away from `center` all round it, as `steps` + 1 points, the first again at the end. Longitudes
 * run on past ±180° rather than wrap, so a circle across the 180° line stays in one piece.
 */
export function circleAround (center: LatLng, radiusKm: number, steps = 64): LatLng[] {
    const angle = radiusKm / EARTH_RADIUS_KM;
    const lat = radians(center.lat);

    return Array.from({length: steps + 1}, (_, step) => {
        const bearing = (2 * Math.PI * step) / steps;
        const toLat = Math.asin(Math.sin(lat) * Math.cos(angle) + Math.cos(lat) * Math.sin(angle) * Math.cos(bearing));
        const dLng = Math.atan2(Math.sin(bearing) * Math.sin(angle) * Math.cos(lat), Math.cos(angle) - Math.sin(lat) * Math.sin(toLat));

        return {lat: degrees(toLat), lng: center.lng + degrees(dLng)};
    });
}
