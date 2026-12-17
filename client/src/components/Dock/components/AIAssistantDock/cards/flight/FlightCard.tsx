/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo} from 'react';
import './FlightCard.scss';
import {FlightData} from './flightData';
import {clockAt, FlightView, flightView, kmhOf} from './flightMath';
import {codeOf, lastSeenText, statusDetail, statusLabel, whole} from './flightText';
import {FlightMap} from './FlightMap';


type FlightProps = {data: FlightData; view: FlightView};

function FlightHeader ({data, view}: FlightProps) {
    const about = [data.airline, data.aircraft?.type].filter(Boolean).join(' · ');

    return (
        <div className="flight-card-header">
            <div className="flight-card-title">
                <span className="flight-card-flight">{data.flight}</span>
                {about && <span className="flight-card-muted">{about}</span>}
            </div>
            <span className={`flight-card-status ${view.state}`}>{statusLabel(view)}</span>
        </div>
    );
}

/** Takeoff (else the usual one) and the estimated landing (else the usual one), as local times at each airport. */
function routeTimes ({data, view}: FlightProps): [string | undefined, string | undefined] {
    const {track, usual, from, to} = data;
    const takeoff = track ? clockAt(track.takeoffAt, from.utcOffsetMinutes) : usual?.departs && `usually ${usual.departs}`;
    const landing = view.landingAt === undefined ? usual?.arrives && `usually ${usual.arrives}` : `≈ ${clockAt(view.landingAt, to.utcOffsetMinutes)}`;

    return [takeoff, landing];
}

function FlightRoute ({data, view}: FlightProps) {
    const [takeoff, landing] = routeTimes({data, view});

    return (
        <div className="flight-card-route">
            <span><b>{codeOf(data.from)}</b>{takeoff && <span className="flight-card-muted"> {takeoff}</span>}</span>
            <div className={`flight-card-progress${view.progress === undefined ? ' unknown' : ''}`}>
                {view.progress !== undefined && <div style={{width: `${(view.progress * 100).toFixed(1)}%`}} />}
            </div>
            <span><b>{codeOf(data.to)}</b>{landing && <span className="flight-card-muted"> {landing}</span>}</span>
        </div>
    );
}

function FlightFigures ({data, view}: FlightProps) {
    const {live} = data;

    if (view.state !== 'in-air' || !live) return <p className="flight-card-detail">{statusDetail(data, view)}</p>;

    const figures = [
        ['Altitude', live.altitudeFt === undefined ? '–' : `${whole(live.altitudeFt)} ft`],
        ['Ground speed', live.groundSpeedKt === undefined ? '–' : `${whole(kmhOf(live.groundSpeedKt))} km/h`],
        ['Left', `${whole(view.leftKm ?? 0)} km`],
    ];

    return (
        <>
            <dl className="flight-card-figures">
                {figures.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
            </dl>
            {view.lastSeenAt !== undefined && <p className="flight-card-detail">{lastSeenText(data, view.lastSeenAt)}</p>}
        </>
    );
}

function FlightFooter ({data, view}: FlightProps) {
    const zonesKnown = data.from.utcOffsetMinutes !== undefined && data.to.utcOffsetMinutes !== undefined;
    const notes = [
        zonesKnown ? 'Local times' : 'Times in your time zone',
        `checked ${clockAt(data.checkedAt, data.from.utcOffsetMinutes)}`,
        view.landingAt === undefined ? undefined : 'landing estimated',
    ];

    return (
        <div className="flight-card-footer">
            <span>{notes.filter(Boolean).join(' · ')}</span>
            <a href="https://adsb.fi" target="_blank" rel="noopener noreferrer">Live data: adsb.fi</a>
        </div>
    );
}

/** A flight card: the map, then its status, route, figures and where the data comes from. */
export function FlightCard ({data}: {data: FlightData; command?: string}) {
    const view = useMemo(() => flightView(data), [data]);

    return (
        <section className="flight-card" aria-label={`Flight ${data.flight}`}>
            <FlightMap data={data} stale={view.lastSeenAt !== undefined} />
            <div className="flight-card-body">
                <FlightHeader data={data} view={view} />
                <FlightRoute data={data} view={view} />
                <FlightFigures data={data} view={view} />
                <FlightFooter data={data} view={view} />
            </div>
        </section>
    );
}
