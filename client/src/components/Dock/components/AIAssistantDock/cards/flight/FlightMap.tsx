/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo} from 'react';
import {greatCircle, LatLng, linePath, MapFrame, mapFrame, project, screenAngle, WorldMap} from '../../../../../WorldMap';
import {Airport, FlightData, Live} from './flightData';
import {FlightView, isDoubted, livePoint} from './flightMath';
import {trackPoints} from './flightTrack';
import {cityOf, codeOf} from './flightText';


// A plane seen from above, nose up, in a 24 × 24 box.
const PLANE_PATH = 'M12 1.5c.9 0 1.5 1 1.5 2.2v5.4l8 4.6v2.2l-8-2.5v4.9l2.4 1.8v1.6L12 20.6l-3.9 1.1v-1.6l2.4-1.8v-4.9l-8 2.5v-2.2l8-4.6V3.7c0-1.2.6-2.2 1.5-2.2z';

/** An airport's dot and code, the code on the side away from the other airport; faded, with a "?", when it may not be the flight's. */
function AirportMark ({frame, airport, other, doubted}: {frame: MapFrame; airport: Airport; other: Airport; doubted: boolean}) {
    const [px, py] = project(frame, airport);
    const labelLeft = px <= project(frame, other)[0];

    return (
        <g className={`flight-map-airport${doubted ? ' doubted' : ''}`}>
            <circle cx={px} cy={py} r={4.5} />
            <text x={labelLeft ? px - 9 : px + 9} y={py + 4} textAnchor={labelLeft ? 'end' : 'start'}>{codeOf(airport)}{doubted && '?'}</text>
        </g>
    );
}

/** The height of a label at `py`, moved a line away from the code of an airport marked close to it. */
function clearOf (airports: [number, number][], [px, py]: [number, number]): number {
    const close = airports.find(([ax, ay]) => Math.abs(ax - px) < 60 && Math.abs(ay - py) < 14);

    if (!close) return py + 2;

    return py > close[1] ? close[1] + 18 : close[1] - 9;
}

/** Where the track starts, for a flight that took off from another airport than the listed one; its label on the side away from the plane. */
function StartMark ({frame, data, live}: {frame: MapFrame; data: FlightData; live: Live}) {
    const start = project(frame, trackPoints(data)[0]);
    const [px, py] = start;
    const labelLeft = px <= project(frame, livePoint(live))[0];
    const labelY = clearOf([project(frame, data.from), project(frame, data.to)], start);

    return (
        <g className="flight-map-start">
            <circle cx={px} cy={py} r={4.5} />
            <text x={labelLeft ? px - 9 : px + 9} y={labelY} textAnchor={labelLeft ? 'end' : 'start'}>Took off</text>
        </g>
    );
}

function PlaneMark ({frame, live, stale}: {frame: MapFrame; live: Live; stale: boolean}) {
    const [px, py] = project(frame, livePoint(live));
    const angle = live.headingDeg === undefined ? 0 : screenAngle(live.headingDeg, live.lat, frame);

    const transform = `translate(${(px - 12).toFixed(1)} ${(py - 12).toFixed(1)}) rotate(${angle.toFixed(0)} 12 12)`;

    return <path className={`flight-map-plane${stale ? ' stale' : ''}`} d={PLANE_PATH} transform={transform} />;
}

/** The path flown: the track, then where it is now while it's in the air. None without a track. */
function flownPath (frame: MapFrame, data: FlightData): string {
    if (!data.track) return '';

    const now = data.live && !data.live.onGround ? [livePoint(data.live)] : [];

    return linePath(frame, [...trackPoints(data), ...now]);
}

/** Everything a flight's map has to show, in the order it's flown: its departure, the path so far, where it is now, its destination. */
const mapPoints = (data: FlightData): LatLng[] => [data.from, ...trackPoints(data), ...(data.live ? [livePoint(data.live)] : []), data.to];

const mapLabel = ({flight, from, to}: FlightData, {routeDoubt}: FlightView) =>
    `Map of ${flight}, ${routeDoubt ? 'listed as ' : ''}${cityOf(from)} to ${cityOf(to)}`;

/**
 * The flight on a map: the land, the shortest route dashed, the path flown and the plane where it is now (faded: where
 * it was last seen). A route in doubt is faded, and where the flight did take off is marked.
 */
export function FlightMap ({data, view}: {data: FlightData; view: FlightView}) {
    const frame = useMemo(() => mapFrame(mapPoints(data)), [data]);
    const route = useMemo(() => linePath(frame, greatCircle(data.from, data.to)), [frame, data]);
    const flown = useMemo(() => flownPath(frame, data), [frame, data]);
    const {routeDoubt} = view;

    return (
        <WorldMap frame={frame} className="flight-map" label={mapLabel(data, view)}>
            <path className={`flight-map-route${routeDoubt ? ' doubted' : ''}`} d={route} />
            {flown && <path className="flight-map-flown" d={flown} />}
            <AirportMark frame={frame} airport={data.from} other={data.to} doubted={isDoubted(view, data.from)} />
            <AirportMark frame={frame} airport={data.to} other={data.from} doubted={isDoubted(view, data.to)} />
            {data.live && routeDoubt?.tookOffKmAway !== undefined && <StartMark frame={frame} data={data} live={data.live} />}
            {data.live && <PlaneMark frame={frame} live={data.live} stale={view.lastSeenAt !== undefined} />}
            {flown && <text className="flight-map-caption" x={10} y={frame.height - 10}>Solid: flown so far · dashed: {routeDoubt ? 'listed' : 'shortest'} route</text>}
        </WorldMap>
    );
}
