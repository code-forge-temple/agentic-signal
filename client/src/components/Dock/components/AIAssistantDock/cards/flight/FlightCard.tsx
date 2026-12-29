/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo} from 'react';
import './FlightCard.scss';
import {Airport, FlightData} from './flightData';
import {clockAt, FlightView, flightView, isDoubted, kmhOf} from './flightMath';
import {clockPlace, codeOf, lastSeenText, routeDoubtText, statusDetail, statusLabel, whole} from './flightText';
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

/** The takeoff (else the usual one), as local time at the departure airport; none when it took off elsewhere, or may have. */
function takeoffTime ({data: {usual, from}, view}: FlightProps): string | undefined {
    if (view.routeDoubt && !view.leftFrom) return undefined;

    return view.takeoffAt === undefined ? usual?.departs && `usually ${usual.departs}` : clockAt(view.takeoffAt, from.utcOffsetMinutes);
}

/** The estimated landing (else the usual one), as local time at the destination; none with the route in doubt. */
function landingTime ({data: {usual, to}, view}: FlightProps): string | undefined {
    if (view.routeDoubt) return undefined;

    return view.landingAt === undefined ? usual?.arrives && `usually ${usual.arrives}` : `≈ ${clockAt(view.landingAt, to.utcOffsetMinutes)}`;
}

function RouteEnd ({airport, view, time}: {airport: Airport; view: FlightView; time: string | undefined}) {
    const doubted = isDoubted(view, airport);

    return (
        <span className={doubted ? 'flight-card-doubted' : undefined}>
            <b>{codeOf(airport)}{doubted && '?'}</b>
            {time && <span className="flight-card-muted"> {time}</span>}
        </span>
    );
}

function FlightRoute ({data, view}: FlightProps) {
    return (
        <div className="flight-card-route">
            <RouteEnd airport={data.from} view={view} time={takeoffTime({data, view})} />
            <div className={`flight-card-progress${view.progress === undefined ? ' unknown' : ''}`}>
                {view.progress !== undefined && <div style={{width: `${(view.progress * 100).toFixed(1)}%`}} />}
            </div>
            <RouteEnd airport={data.to} view={view} time={landingTime({data, view})} />
        </div>
    );
}

function RouteDoubt ({data, view}: FlightProps) {
    const doubt = routeDoubtText(data, view);

    return doubt && <p className="flight-card-detail"><b className="flight-card-warning">Route not confirmed.</b> {doubt}</p>;
}

function FlightDetail ({text}: {text: string | undefined}) {
    return text && <p className="flight-card-detail">{text}</p>;
}

function FlightFigures ({data, view}: FlightProps) {
    const {live} = data;

    if (view.state !== 'in-air' || !live) return <FlightDetail text={statusDetail(data, view)} />;

    const figures = [
        ['Altitude', live.altitudeFt === undefined ? '–' : `${whole(live.altitudeFt)} ft`],
        ['Ground speed', live.groundSpeedKt === undefined ? '–' : `${whole(kmhOf(live.groundSpeedKt))} km/h`],
        view.leftKm === undefined ? ['Flown', `${whole(view.flownKm ?? 0)} km`] : ['Left', `${whole(view.leftKm)} km`],
    ];

    return (
        <>
            <dl className="flight-card-figures">
                {figures.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
            </dl>
            <FlightDetail text={lastSeenText(data, view)} />
        </>
    );
}

function FlightFooter ({data, view}: FlightProps) {
    const {utcOffsetMinutes} = clockPlace(data, view);
    const zonesKnown = utcOffsetMinutes !== undefined && data.to.utcOffsetMinutes !== undefined;
    const notes = [
        zonesKnown ? 'Local times' : 'Times in your time zone',
        `checked ${clockAt(data.checkedAt, utcOffsetMinutes)}`,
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
            <FlightMap data={data} view={view} />
            <div className="flight-card-body">
                <FlightHeader data={data} view={view} />
                <FlightRoute data={data} view={view} />
                <RouteDoubt data={data} view={view} />
                <FlightFigures data={data} view={view} />
                <FlightFooter data={data} view={view} />
            </div>
        </section>
    );
}
