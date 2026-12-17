/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo} from 'react';
import {Airport, FlightData, Live} from './flightData';
import {livePoint, trackPoints} from './flightMath';
import {cityOf, codeOf} from './flightText';
import {greatCircle, landPath, linePath, MapFrame, mapFrame, mapPoints, project, screenAngle} from './mapProjection';
import {useLandOutline} from './useLandOutline';


// A plane seen from above, nose up, in a 24 × 24 box.
const PLANE_PATH = 'M12 1.5c.9 0 1.5 1 1.5 2.2v5.4l8 4.6v2.2l-8-2.5v4.9l2.4 1.8v1.6L12 20.6l-3.9 1.1v-1.6l2.4-1.8v-4.9l-8 2.5v-2.2l8-4.6V3.7c0-1.2.6-2.2 1.5-2.2z';

/** An airport's dot and code, the code on the side away from the other airport. */
function AirportMark ({frame, airport, other}: {frame: MapFrame; airport: Airport; other: Airport}) {
    const [px, py] = project(frame, airport);
    const labelLeft = px <= project(frame, other)[0];

    return (
        <g className="flight-map-airport">
            <circle cx={px} cy={py} r={4.5} />
            <text x={labelLeft ? px - 9 : px + 9} y={py + 4} textAnchor={labelLeft ? 'end' : 'start'}>{codeOf(airport)}</text>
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

/** The flight on a map: the land, the shortest route dashed, the path flown and the plane where it is now (faded: where it was last seen). */
export function FlightMap ({data, stale = false}: {data: FlightData; stale?: boolean}) {
    const outline = useLandOutline();
    const frame = useMemo(() => mapFrame(mapPoints(data)), [data]);
    const land = useMemo(() => (outline ? landPath(frame, outline.rings) : ''), [frame, outline]);
    const route = useMemo(() => linePath(frame, greatCircle(data.from, data.to)), [frame, data]);
    const flown = useMemo(() => flownPath(frame, data), [frame, data]);

    return (
        <svg className="flight-map" viewBox={`0 0 ${frame.width} ${frame.height}`} role="img" aria-label={`Map of ${data.flight}, ${cityOf(data.from)} to ${cityOf(data.to)}`}>
            <rect className="flight-map-sea" width={frame.width} height={frame.height} />
            {land && <path className="flight-map-land" d={land} fillRule="evenodd" />}
            <path className="flight-map-route" d={route} />
            {flown && <path className="flight-map-flown" d={flown} />}
            <AirportMark frame={frame} airport={data.from} other={data.to} />
            <AirportMark frame={frame} airport={data.to} other={data.from} />
            {data.live && <PlaneMark frame={frame} live={data.live} stale={stale} />}
            {flown && <text className="flight-map-caption" x={10} y={frame.height - 10}>Solid: flown so far · dashed: shortest route</text>}
        </svg>
    );
}
