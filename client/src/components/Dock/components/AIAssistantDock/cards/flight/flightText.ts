/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {Airport, FlightData, Live} from "./flightData";
import {clockAt, FlightState, FlightView, flightView, kmhOf} from "./flightMath";


export const codeOf = (airport: Airport) => airport.iata ?? airport.icao;

export const cityOf = (airport: Airport) => airport.city ?? airport.name;

/** A time at an airport, "21:49, London time"; in the viewer's own time, said so, when the airport's time zone is unknown. */
export const timeAt = (at: number, airport: Airport) =>
    `${clockAt(at, airport.utcOffsetMinutes)}, ${airport.utcOffsetMinutes === undefined ? "your time" : `${cityOf(airport)} time`}`;

export const whole = (value: number) => Math.round(value).toLocaleString("en-US");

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

const DETAILS: Partial<Record<FlightState, (data: FlightData, view: FlightView) => string | undefined>> = {
    "on-ground": (_, {groundAt}) => groundAt && `It's on the ground at ${cityOf(groundAt)} airport.`,
    "not-departed": ({from, usual}) => `It usually takes off at ${usual?.departs}, ${cityOf(from)} time (from a web search).`,
    "landed": ({from, to, usual}, {lastSeenAt, landingAt}) => (lastSeenAt === undefined || landingAt === undefined
        ? `It usually lands at ${usual?.arrives}, ${cityOf(to)} time (from a web search), so it has probably landed.`
        : `Last seen at ${timeAt(lastSeenAt, from)}: at its speed then, it would have landed at about ${timeAt(landingAt, to)}.`),
    // eslint-disable-next-line max-len
    "not-seen": ({usual}) => `It's usually in the air by now (${usual?.departs} to ${usual?.arrives}, local times, from a web search), but no receiver sees it: it may be late, or out of their range.`,
    "not-in-air": data => usualTimesText(data) ?? "No live position: it may not have taken off yet, or it has already landed. Free flight data has no timetable.",
};

/** What the card says of a flight out of the receivers' range: when it was last heard, in its departure airport's time. */
export const lastSeenText = ({from}: FlightData, lastSeenAt: number) => `Last seen at ${timeAt(lastSeenAt, from)}: it's out of the receivers' range now.`;

/** What the card says of a flight no receiver sees in the air, or sees on the ground. */
export const statusDetail = (data: FlightData, view: FlightView): string | undefined => DETAILS[view.state]?.(data, view);

const hemisphere = (value: number, positive: string, negative: string) => `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;

function liveText (live: Live): string {
    const figures = [
        live.altitudeFt === undefined ? undefined : `${whole(live.altitudeFt)} ft`,
        live.groundSpeedKt === undefined ? undefined : `${whole(kmhOf(live.groundSpeedKt))} km/h`,
        live.headingDeg === undefined ? undefined : `heading ${Math.round(live.headingDeg)}°`,
    ].filter(Boolean);

    return `In the air near ${hemisphere(live.lat, "N", "S")}, ${hemisphere(live.lng, "E", "W")}${figures.length > 0 ? `, ${figures.join(", ")}` : ""}.`;
}

function inAirText (data: FlightData, view: FlightView, live: Live): string {
    const {from, to, track} = data;
    const lastSeen = view.lastSeenAt === undefined ? "" : ` ${lastSeenText(data, view.lastSeenAt)}`;
    const takeoff = track ? ` Took off at ${timeAt(track.takeoffAt, from)}.` : "";
    const distances = ` ${whole(view.flownKm ?? 0)} km flown, ${whole(view.leftKm ?? 0)} km left.`;
    const landing = view.landingAt === undefined
        ? ""
        : ` Estimated landing ${timeAt(view.landingAt, to)}, from the distance left and the ground speed.`;

    return liveText(live) + lastSeen + takeoff + distances + landing;
}

const stateText = (data: FlightData, view: FlightView) =>
    (view.state === "in-air" && data.live ? inAirText(data, view, data.live) : `${statusLabel(view)}. ${statusDetail(data, view) ?? ""}`.trim());

/** The flight as the model reads it in place of the card's data: a few lines, no track points. */
export function flightSummary (data: FlightData): string {
    const {flight, callsign, airline, from, to, aircraft, checkedAt} = data;
    const view = flightView(data);
    const who = [airline, callsign === flight ? undefined : `callsign ${callsign}`].filter(Boolean).join(", ");
    const plane = [aircraft?.type, aircraft?.registration].filter(Boolean).join(", ");
    const usual = view.state === "not-in-air" ? undefined : usualTimesText(data);

    return [
        `${flight}${who ? ` (${who})` : ""}, ${cityOf(from)} ${codeOf(from)} to ${cityOf(to)} ${codeOf(to)}, checked at ${timeAt(checkedAt, from)}.`,
        stateText(data, view),
        plane && `Aircraft: ${plane}.`,
        usual,
        "Live data: adsb.fi.",
    ].filter(Boolean).join(" ");
}
