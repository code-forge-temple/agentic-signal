/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {distanceKm, LatLng} from "../../../../../WorldMap";
import {Airport, FlightData, Live} from "./flightData";
import {AIRPORT_KM, Takeoff, takeoffOf, trackPoints} from "./flightTrack";


const KMH_PER_KNOT = 1.852;
const MS_PER_HOUR = 3_600_000;
const MINUTES_PER_DAY = 1440;
// Slower than this it's climbing, landing or taxiing: distance ÷ speed says nothing about when it lands.
const MIN_ESTIMATE_KMH = 200;
// A position older than this was heard before it flew out of the receivers' range.
const STALE_MS = 120_000;
// Faster than airliners fly over the ground, but for a strong tailwind.
const MAX_KM_PER_MINUTE = 17;

export const pathKm = (points: LatLng[]) => points.slice(1).reduce((sum, point, index) => sum + distanceKm(points[index], point), 0);

export const kmhOf = (knots: number) => knots * KMH_PER_KNOT;

/**
 * Where the flight stands. In the air or on the ground: a receiver sees it. Otherwise, from its usual times and the
 * time it was checked: not taken off yet, probably landed, or not seen though it's usually flying by then; or just not
 * in the air, when there are no usual times (or no airport time zones) to judge by.
 */
export type FlightState = "in-air" | "on-ground" | "not-departed" | "landed" | "not-seen" | "not-in-air";

export type FlightView = Takeoff & {
    state: FlightState;
    flownKm?: number;
    leftKm?: number;
    /** How far along its route, 0 to 1. */
    progress?: number;
    /** When it should land at the speed it was last seen at, in ms. */
    landingAt?: number;
    /** When a receiver last heard where it was, if that was a while before it was checked: it's out of their range. */
    lastSeenAt?: number;
    groundAt?: Airport;
};

export const livePoint = (live: Live): LatLng => ({lat: live.lat, lng: live.lng});

type AlongRoute = Pick<FlightView, "flownKm" | "leftKm" | "progress" | "landingAt">;

/** How far along the listed route it is, and when it should land. */
function alongRoute (data: FlightData, live: Live): AlongRoute {
    const here = livePoint(live);
    const flownKm = pathKm([data.from, ...trackPoints(data), here]);
    const leftKm = distanceKm(here, data.to);
    const speedKmh = kmhOf(live.groundSpeedKt ?? 0);
    const landingAt = speedKmh >= MIN_ESTIMATE_KMH ? live.seenAt + (leftKm / speedKmh) * MS_PER_HOUR : undefined;

    return {flownKm, leftKm, progress: flownKm / (flownKm + leftKm), ...(landingAt === undefined ? {} : {landingAt})};
}

const isStale = (data: FlightData, live: Live) => data.checkedAt - live.seenAt > STALE_MS;

function inAir (data: FlightData, live: Live): FlightView {
    const takeoff = takeoffOf(data);
    const along: AlongRoute = takeoff.routeDoubt ? {flownKm: pathKm([...trackPoints(data), livePoint(live)])} : alongRoute(data, live);
    const stale = isStale(data, live);
    const landedSince = stale && along.landingAt !== undefined && along.landingAt < data.checkedAt;

    return {state: landedSince ? "landed" : "in-air", ...takeoff, ...along, ...(stale ? {lastSeenAt: live.seenAt} : {})};
}

function onGround (data: FlightData, live: Live): FlightView {
    const here = livePoint(live);
    const takeoff = takeoffOf(data);
    const nearest = distanceKm(here, data.to) < distanceKm(here, data.from) ? data.to : data.from;
    const awayKm = distanceKm(here, nearest);

    if (awayKm <= AIRPORT_KM) {
        return {state: "on-ground", groundAt: nearest, ...takeoff, ...(takeoff.routeDoubt ? {} : {progress: nearest === data.to ? 1 : 0})};
    }

    if (!isStale(data, live)) return {state: "on-ground", routeDoubt: {}, ...takeoff};

    // An old position can be from before it landed, at the listed airport if that was within reach.
    const canHaveArrived = awayKm <= ((data.checkedAt - live.seenAt) / 60_000) * MAX_KM_PER_MINUTE;

    return {state: "on-ground", ...(canHaveArrived ? {} : {routeDoubt: {}}), ...takeoff, lastSeenAt: live.seenAt};
}

/** Whether `airport`, one of the listed route's, may not be the flight's: not when it took off there, or stands there. */
export const isDoubted = ({routeDoubt, groundAt, leftFrom}: FlightView, airport: Airport) =>
    routeDoubt !== undefined && airport !== groundAt && airport !== leftFrom;

/** "20:45" as minutes after midnight; undefined for anything else. */
export function minutesOf (time: string | undefined): number | undefined {
    const match = /^(\d{1,2}):(\d{2})$/.exec(time?.trim() ?? "");
    const minutes = match ? Number(match[1]) * 60 + Number(match[2]) : NaN;

    return match && Number(match[1]) < 24 && Number(match[2]) < 60 ? minutes : undefined;
}

const dayMinutes = (minutes: number) => ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;

type UsualTimesUtc = {departsUtc: number; minutesInAir: number};

/** The usual takeoff, as minutes after midnight UTC, and the minutes in the air: none without both times and both time zones. */
function usualTimesUtc ({usual, from, to}: FlightData): UsualTimesUtc | undefined {
    const departs = minutesOf(usual?.departs);
    const arrives = minutesOf(usual?.arrives);

    if (departs === undefined || arrives === undefined || from.utcOffsetMinutes === undefined || to.utcOffsetMinutes === undefined) return undefined;

    const departsUtc = dayMinutes(departs - from.utcOffsetMinutes);
    const minutesInAir = dayMinutes(arrives - to.utcOffsetMinutes - departsUtc);

    return minutesInAir === 0 ? undefined : {departsUtc, minutesInAir};
}

/** Where a flight no receiver sees stands by its usual times, on the day it was checked: before, during or after. */
function byUsualTimes (data: FlightData): FlightState {
    const usual = usualTimesUtc(data);

    if (!usual) return "not-in-air";

    const checked = new Date(data.checkedAt);
    const sinceTakeoff = dayMinutes(checked.getUTCHours() * 60 + checked.getUTCMinutes() - usual.departsUtc);

    if (sinceTakeoff < usual.minutesInAir) return "not-seen";

    // Nearer the next takeoff than the last landing: it hasn't left yet.
    return MINUTES_PER_DAY - sinceTakeoff < sinceTakeoff - usual.minutesInAir ? "not-departed" : "landed";
}

export function flightView (data: FlightData): FlightView {
    if (!data.live) return {state: byUsualTimes(data)};

    return data.live.onGround ? onGround(data, data.live) : inAir(data, data.live);
}

const twoDigits = (value: number) => String(value).padStart(2, "0");

/** `at` as "21:49" at a place `offsetMinutes` east of UTC; in the viewer's own time when that's unknown. */
export function clockAt (at: number, offsetMinutes: number | undefined): string {
    if (offsetMinutes === undefined) {
        const local = new Date(at);

        return `${twoDigits(local.getHours())}:${twoDigits(local.getMinutes())}`;
    }

    const shifted = new Date(at + offsetMinutes * 60_000);

    return `${twoDigits(shifted.getUTCHours())}:${twoDigits(shifted.getUTCMinutes())}`;
}
