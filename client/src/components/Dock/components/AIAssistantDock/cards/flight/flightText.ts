/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {Airport, FlightData, Live} from "./flightData";
import {clockAt, FlightState, FlightView, flightView, isDoubted, kmhOf} from "./flightMath";


type Told = (data: FlightData, view: FlightView) => string | undefined;


export const codeOf = (airport: Airport) => airport.iata ?? airport.icao;

export const cityOf = (airport: Airport) => airport.city ?? airport.name;

/** A time at an airport, "21:49, London time"; in the viewer's own time, said so, when the airport's time zone is unknown. */
export const timeAt = (at: number, airport: Airport) =>
    `${clockAt(at, airport.utcOffsetMinutes)}, ${airport.utcOffsetMinutes === undefined ? "your time" : `${cityOf(airport)} time`}`;

export const whole = (value: number) => Math.round(value).toLocaleString("en-US");

/** The departure airport, for times told in its local time; when it's in doubt, one with no time zone, so they're in the viewer's own. */
export const clockPlace = ({from}: FlightData, view: FlightView): Airport => (isDoubted(view, from) ? {...from, utcOffsetMinutes: undefined} : from);

const STATUS: Record<FlightState, string> = {
    "in-air": "In the air",
    "on-ground": "On the ground",
    "not-departed": "Not taken off yet",
    "landed": "Probably landed",
    "not-seen": "Not seen in the air",
    "not-in-air": "Not in the air",
};

export const statusLabel = ({state, groundAt}: FlightView) => (groundAt ? `${STATUS[state]} at ${codeOf(groundAt)}` : STATUS[state]);

/** Its usual times, as a web search found them, when it found either. */
export function usualTimesText ({usual}: FlightData): string | undefined {
    const times = [usual?.departs && `departs ${usual.departs}`, usual?.arrives && `arrives ${usual.arrives}`].filter(Boolean);

    return times.length > 0 ? `Usually ${times.join(", ")} (local times, from a web search).` : undefined;
}

const hemisphere = (value: number, positive: string, negative: string) => `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;

const near = ({lat, lng}: Live) => `near ${hemisphere(lat, "N", "S")}, ${hemisphere(lng, "E", "W")}`;

const groundText: Told = (data, view) => {
    const {groundAt, lastSeenAt} = view;

    if (groundAt) return `It's on the ground at ${cityOf(groundAt)} airport.`;

    if (!data.live) return undefined;

    return lastSeenAt === undefined
        ? `It's on the ground ${near(data.live)}.`
        : `Its last known position, at ${timeAt(lastSeenAt, clockPlace(data, view))}, was ${near(data.live)}.`;
};

const DETAILS: Partial<Record<FlightState, Told>> = {
    "on-ground": (data, view) => groundText(data, view),
    "not-departed": ({from, usual}) => `It usually takes off at ${usual?.departs}, ${cityOf(from)} time (from a web search).`,
    "landed": ({from, to, usual}, {lastSeenAt, landingAt}) => (lastSeenAt === undefined || landingAt === undefined
        ? `It usually lands at ${usual?.arrives}, ${cityOf(to)} time (from a web search), so it has probably landed.`
        : `Last seen at ${timeAt(lastSeenAt, from)}: at its speed then, it would have landed at about ${timeAt(landingAt, to)}.`),
    // eslint-disable-next-line max-len
    "not-seen": ({usual}) => `It's usually in the air by now (${usual?.departs} to ${usual?.arrives}, local times, from a web search), but no receiver sees it: it may be late, or out of their range.`,
    "not-in-air": data => usualTimesText(data) ?? "No live position: it may not have taken off yet, or it has already landed. Free flight data has no timetable.",
};

/** What the card says of a flight out of the receivers' range: when it was last heard. */
export const lastSeenText: Told = (data, view) =>
    (view.lastSeenAt === undefined ? undefined : `Last seen at ${timeAt(view.lastSeenAt, clockPlace(data, view))}: it's out of the receivers' range now.`);

/** What the card says of a flight no receiver sees in the air, or sees on the ground. */
export const statusDetail: Told = (data, view) => DETAILS[view.state]?.(data, view);

const aboutKm = (km: number) => `about ${whole(Math.round(km / 10) * 10)} km`;

export const routeDoubtText: Told = (data, view) => {
    const {routeDoubt, takeoffAt = 0, leftFrom} = view;
    const [from, to] = [codeOf(data.from), codeOf(data.to)];
    const takeoff = `took off at ${timeAt(takeoffAt, clockPlace(data, view))}`;

    if (!routeDoubt) return undefined;

    if (routeDoubt.tookOffKmAway !== undefined) {
        return `It ${takeoff}, ${aboutKm(routeDoubt.tookOffKmAway)} from ${from}, so the listed route, ${from} to ${to}, may be wrong.`;
    }

    return leftFrom
        ? `It ${takeoff}, from ${from}, but it's not at ${to} now: it was diverted, or ${to} isn't where it was going.`
        : `It's at neither ${from} nor ${to}, so the listed route, ${from} to ${to}, may be wrong, or it was diverted.`;
};

function liveText (live: Live): string {
    const figures = [
        live.altitudeFt === undefined ? undefined : `${whole(live.altitudeFt)} ft`,
        live.groundSpeedKt === undefined ? undefined : `${whole(kmhOf(live.groundSpeedKt))} km/h`,
        live.headingDeg === undefined ? undefined : `heading ${Math.round(live.headingDeg)}°`,
    ].filter(Boolean);

    return `In the air ${near(live)}${figures.length > 0 ? `, ${figures.join(", ")}` : ""}.`;
}

/** When it took off, or that nobody saw it: with the route in doubt, `routeDoubtText` tells it. */
function takeoffText ({track, from}: FlightData, {takeoffAt, routeDoubt}: FlightView): string | undefined {
    if (!track || routeDoubt) return undefined;

    return takeoffAt === undefined ? "Its takeoff time isn't known: its track starts in mid-flight." : `Took off at ${timeAt(takeoffAt, from)}.`;
}

function distancesText ({flownKm = 0, leftKm}: FlightView): string {
    const flown = `${whole(flownKm)} km flown`;

    return leftKm === undefined ? `${flown}. Where it will land, and when, isn't known.` : `${flown}, ${whole(leftKm)} km left.`;
}

const landingText = ({to}: FlightData, {landingAt}: FlightView) =>
    (landingAt === undefined ? undefined : `Estimated landing ${timeAt(landingAt, to)}, from the distance left and the ground speed.`);

const sentences = (parts: (string | undefined)[]) => parts.filter(Boolean).join(" ");

const inAirText = (data: FlightData, view: FlightView, live: Live) =>
    sentences([liveText(live), lastSeenText(data, view), takeoffText(data, view), distancesText(view), landingText(data, view)]);

const stateText = (data: FlightData, view: FlightView) =>
    (view.state === "in-air" && data.live ? inAirText(data, view, data.live) : sentences([`${statusLabel(view)}.`, statusDetail(data, view)]));

const placeOf = (airport: Airport) => `${cityOf(airport)} ${codeOf(airport)}`;

/** Its usual times, unless the state's own line gives them already, or they're those of a route it may not be flying. */
const usualText: Told = (data, view) => (view.state === "not-in-air" || view.routeDoubt ? undefined : usualTimesText(data));

/** The flight as the model reads it in place of the card's data: a few lines, no track points. */
export function flightSummary (data: FlightData): string {
    const {flight, callsign, airline, aircraft, checkedAt} = data;
    const view = flightView(data);
    const who = [airline, callsign === flight ? undefined : `callsign ${callsign}`].filter(Boolean).join(", ");
    const plane = [aircraft?.type, aircraft?.registration].filter(Boolean).join(", ");
    const doubt = routeDoubtText(data, view);
    const route = doubt ? "" : `, ${placeOf(data.from)} to ${placeOf(data.to)}`;

    return sentences([
        `${flight}${who ? ` (${who})` : ""}${route}, checked at ${timeAt(checkedAt, clockPlace(data, view))}.`,
        doubt && `Route not confirmed. ${doubt}`,
        stateText(data, view),
        plane && `Aircraft: ${plane}.`,
        usualText(data, view),
        "Live data: adsb.fi.",
    ]);
}
