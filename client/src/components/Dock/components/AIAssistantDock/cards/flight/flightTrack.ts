/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {distanceKm, LatLng} from "../../../../../WorldMap";
import {Airport, FlightData} from "./flightData";


// How far from an airport's own point its runways and stands reach.
export const AIRPORT_KM = 8;
// What most planes cover for each km they gain, early in their climb, and what the slowest ones do.
const CLIMB_KM_PER_KM = 10;
const SLOW_CLIMB_KM_PER_KM = 15;
// Heights come in steps of 1,000 ft, and shift with the day's air pressure.
const HEIGHT_ERROR_M = 305;
// A track starting higher than this has missed its takeoff by minutes, or hours.
const TAKEOFF_SEEN_M = 3000;
// Higher than airliners fly: OpenSky has such a height now and then, for a single point or two.
const MAX_ALTITUDE_M = 15_500;
// No plane gains or loses more than this for each km it flies: a height that does is wrong.
const MAX_SLOPE_M_PER_KM = 250;
// A change of height this large, this early, is a climb after takeoff or a descent, not a step between two cruising heights.
const MOVE_M = 500;
const MOVE_WITHIN_KM = 50;
// How far from an airport a plane can still be low on its way out or in: held there, or going round for another try.
const NEARBY_KM = 100;
// Lower than this above the airport, it has only just taken off.
const LOW_M = 610;

export type Takeoff = {
    /** When it took off, in ms; none when its track starts in mid-flight. */
    takeoffAt?: number;
    /** The listed departure airport, when its track shows it took off there. */
    leftFrom?: Airport;
    /**
     * Set when the listed route may not be the flight's: it took off this far from the listed departure airport, or,
     * with no distance, it's on the ground at neither airport. Then nothing that counts on the route is worked out.
     */
    routeDoubt?: {tookOffKmAway?: number};
};

type HeightPoint = LatLng & {altitudeM: number};

export const trackPoints = (data: FlightData): LatLng[] => (data.track?.path ?? []).map(([lat, lng]) => ({lat, lng}));

/** The track's points with a height an airliner can fly at. */
const heightPoints = (data: FlightData): HeightPoint[] => trackPoints(data).flatMap((point, index) => {
    const altitudeM = data.track?.altitudesM?.[index] ?? undefined;

    return altitudeM === undefined || altitudeM > MAX_ALTITUDE_M ? [] : [{...point, altitudeM}];
});

const isPossible = (a: HeightPoint, b: HeightPoint) =>
    Math.abs(a.altitudeM - b.altitudeM) <= HEIGHT_ERROR_M + MAX_SLOPE_M_PER_KM * distanceKm(a, b);

/** The points without a wrong height among the first two: the third tells which of them it is. */
function withoutWrongStart (points: HeightPoint[]): HeightPoint[] {
    const [first, second, third] = points;

    if (!second || isPossible(first, second)) return points;

    return third && isPossible(first, third) ? [first, ...points.slice(2)] : points.slice(1);
}

/** The points of the track's first km, and two more: with few points, a climb may show only after that distance. */
function earlyPoints (points: HeightPoint[]): HeightPoint[] {
    let flownKm = 0;
    const past = points.findIndex((point, index) => {
        flownKm += index === 0 ? 0 : distanceKm(points[index - 1], point);

        return flownKm > MOVE_WITHIN_KM;
    });

    return past < 0 ? points : points.slice(0, past + 2);
}

/** Which way the track first goes: 1 when it climbs, -1 when it descends, 0 when it does neither early on. */
function firstMove (points: HeightPoint[]): number {
    const moves = earlyPoints(points).map(({altitudeM}) => {
        const change = altitudeM - points[0].altitudeM;

        return Math.abs(change) < MOVE_M ? 0 : Math.sign(change);
    });

    // Two in a row: a single height can be wrong.
    return moves.find((move, index) => move !== 0 && move === moves[index - 1]) ?? 0;
}

const heightAbove = (airport: Airport, {altitudeM}: HeightPoint) => Math.max(0, altitudeM - (airport.elevationM ?? 0));

/** Whether a plane at `point` can be climbing out of `airport`, covering that many km for each km it gains. */
const isClimbOut = (airport: Airport, point: HeightPoint, kmPerKm: number) =>
    distanceKm(airport, point) <= AIRPORT_KM + (kmPerKm * (heightAbove(airport, point) + HEIGHT_ERROR_M)) / 1000;

/** Whether the track starts at the listed departure airport, or early in the climb out of it. */
function isTakeoffFromListed (data: FlightData, points: HeightPoint[]): boolean {
    const {from, track} = data;
    const [start] = points;
    const hasFirstHeight = typeof track?.altitudesM?.[0] === "number";

    if (!hasFirstHeight && distanceKm(from, trackPoints(data)[0]) <= AIRPORT_KM) return true;

    return start !== undefined && heightAbove(from, start) < TAKEOFF_SEEN_M && isClimbOut(from, start, CLIMB_KM_PER_KM);
}

/** Whether a plane near its destination has taken off there: it climbs higher than one going round for another try. */
function leavesDestination (to: Airport, points: HeightPoint[]): boolean {
    const isHigh = (point: HeightPoint) => heightAbove(to, point) >= TAKEOFF_SEEN_M;

    return !isHigh(points[0]) && points.some((point, index) => index > 0 && isHigh(point) && isHigh(points[index - 1]));
}

/** Whether the track shows a takeoff from another airport than the listed one. */
function isTakeoffElsewhere ({from, to}: FlightData, points: HeightPoint[]): boolean {
    const [start] = points;

    // In a slow climb it can be from the listed airport as well as from another one nearby.
    if (!start || isClimbOut(from, start, SLOW_CLIMB_KM_PER_KM)) return false;

    const climbs = firstMove(points) > 0;

    if (distanceKm(to, start) <= NEARBY_KM) return climbs && leavesDestination(to, points);

    if (start.altitudeM <= HEIGHT_ERROR_M) return true;

    return climbs && start.altitudeM < TAKEOFF_SEEN_M && (heightAbove(from, start) <= LOW_M || distanceKm(from, start) > NEARBY_KM);
}

/** What the start of the track tells of the takeoff: when it was, and whether it was at the listed departure airport. */
export function takeoffOf (data: FlightData): Takeoff {
    if (!data.track) return {};

    const {from, live, track: {takeoffAt}} = data;
    const points = withoutWrongStart(heightPoints(data));
    const move = firstMove(points);
    // On the ground with no climb behind it, it may only have taxied.
    const hasNotFlown = live?.onGround && move === 0;

    if (move < 0 || hasNotFlown) return {};

    if (isTakeoffFromListed(data, points)) return {takeoffAt, leftFrom: from};

    return isTakeoffElsewhere(data, points) ? {takeoffAt, routeDoubt: {tookOffKmAway: distanceKm(from, points[0])}} : {};
}
