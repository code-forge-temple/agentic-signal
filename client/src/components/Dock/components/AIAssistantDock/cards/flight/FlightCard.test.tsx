/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {FlightCard} from './FlightCard';
import {FlightData} from './flightData';


// A square of land around London, in place of the world's outline.
vi.mock('../../../../../WorldMap/useLandOutline', () => ({useLandOutline: () => ({rings: [[-3, 50, 2, 50, 2, 54, -3, 54, -3, 50]], borders: [[-1, 50, -1, 54]]})}));

// vitest runs without `globals`, so testing-library's automatic cleanup is never registered.
afterEach(() => {
    cleanup();
});

const LHR = {icao: 'EGLL', iata: 'LHR', city: 'London', name: 'London Heathrow Airport', lat: 51.4706, lng: -0.46194, utcOffsetMinutes: 0};
const JFK = {icao: 'KJFK', iata: 'JFK', city: 'New York', name: 'John F Kennedy International Airport', lat: 40.6398, lng: -73.7789, utcOffsetMinutes: -300};
const at = (hours: number, minutes = 0) => Date.UTC(2026, 11, 17, hours, minutes);

const LIVE = {lat: 52.0123, lng: -20.5034, altitudeFt: 37000, groundSpeedKt: 480, headingDeg: 271.5, onGround: false, seenAt: at(13)};

const FLYING: FlightData = {
    flight: 'BA117',
    callsign: 'BAW117',
    airline: 'British Airways',
    from: LHR,
    to: JFK,
    checkedAt: at(13),
    aircraft: {type: 'BOEING 777-300ER', registration: 'G-STBA'},
    live: LIVE,
    track: {takeoffAt: at(11, 30), path: [[51.4775, -0.4614], [51.9, -8], [52.0123, -20.5034]]},
};

describe('a flight card', () => {
    it('shows a flight in the air on its map, with its status, route times and figures', () => {
        const {container} = render(<FlightCard data={FLYING} />);

        expect(screen.getByRole('img', {name: 'Map of BA117, London to New York'})).not.toBeNull();
        expect(container.querySelector('.world-map-land')).not.toBeNull();
        expect(container.querySelector('.world-map-borders')).not.toBeNull();
        expect(container.querySelector('.flight-map-flown')).not.toBeNull();
        expect(container.querySelector('.flight-map-plane')).not.toBeNull();
        expect(screen.getByText('In the air').className).toContain('in-air');
        expect(screen.getByText('British Airways · BOEING 777-300ER')).not.toBeNull();
        expect(screen.getByText('11:30')).not.toBeNull();
        expect(screen.getByText(/^≈ \d\d:\d\d$/)).not.toBeNull();
        expect(screen.getByText('37,000 ft')).not.toBeNull();
        expect(screen.getByText('889 km/h')).not.toBeNull();
        expect(screen.getByText('Local times · checked 13:00 · landing estimated')).not.toBeNull();
    });

    it('says when a plane out of the receivers\' range was last seen, and fades it on the map', () => {
        const {container} = render(<FlightCard data={{...FLYING, live: {...LIVE, seenAt: at(12, 40)}}} />);

        expect(screen.getByText('In the air')).not.toBeNull();
        expect(screen.getByText('Last seen at 12:40, London time: it\'s out of the receivers\' range now.')).not.toBeNull();
        expect(container.querySelector('.flight-map-plane.stale')).not.toBeNull();
    });

    it('says a plane last seen long ago has probably landed', () => {
        render(<FlightCard data={{...FLYING, live: {...LIVE, seenAt: at(8)}}} />);

        expect(screen.getByText('Probably landed')).not.toBeNull();
        expect(screen.getByText(/^Last seen at 08:00, London time: at its speed then, it would have landed at about/)).not.toBeNull();
    });

    it('says its times are the viewer\'s own when the airports\' time zones are unknown', () => {
        render(<FlightCard data={{...FLYING, from: {...LHR, utcOffsetMinutes: undefined}, to: {...JFK, utcOffsetMinutes: undefined}}} />);

        expect(screen.getByText(/^Times in your time zone · checked \d\d:\d\d/)).not.toBeNull();
    });

    it('credits adsb.fi with a link, as its terms ask', () => {
        render(<FlightCard data={FLYING} />);

        expect(screen.getByRole('link', {name: 'Live data: adsb.fi'}).getAttribute('href')).toBe('https://adsb.fi');
    });

    it('marks a route in doubt when it took off elsewhere: no times, no distance left, and where it did take off on the map', () => {
        const track: FlightData['track'] = {takeoffAt: at(11, 30), path: [[53.35, -2.27], [53.3, -2.4], [53.2, -2.7]], altitudesM: [0, 914, 1828]};
        const {container} = render(<FlightCard data={{...FLYING, track, usual: {departs: '11:20', arrives: '14:10'}}} />);
        const route = container.querySelector('.flight-card-route')?.textContent;

        expect(route).toBe('LHR?JFK?');
        expect(screen.getByText('Route not confirmed.').parentElement?.textContent).toContain('about 240 km from LHR');
        expect(screen.getByText('Took off')).not.toBeNull();
        expect(screen.getByRole('img', {name: 'Map of BA117, listed as London to New York'})).not.toBeNull();
        expect(container.querySelectorAll('.flight-map-airport.doubted')).toHaveLength(2);
        expect(container.querySelector('.flight-card-progress.unknown')).not.toBeNull();
        expect(screen.getByText('Flown')).not.toBeNull();
        expect(screen.queryByText('Left')).toBeNull();
        expect(screen.getByText(/^Times in your time zone · checked \d\d:\d\d$/)).not.toBeNull();
    });

    it('keeps the label of the takeoff clear of an airport\'s code beside it', () => {
        // A takeoff 26 km from Heathrow.
        const track: FlightData['track'] = {takeoffAt: at(11, 30), path: [[51.3, -0.2], [51.3, -0.5], [51.35, -0.9]], altitudesM: [0, 914, 1828]};
        const {container} = render(<FlightCard data={{...FLYING, track}} />);
        const labelY = (mark: string) => Number(container.querySelector(`${mark} text`)?.getAttribute('y'));

        expect(container.querySelector('.flight-map-airport text')?.textContent).toBe('LHR?');
        expect(Math.abs(labelY('.flight-map-start') - labelY('.flight-map-airport'))).toBeGreaterThanOrEqual(12);
    });

    it('gives the usual takeoff in place of one no receiver heard, on the route as listed', () => {
        const track: FlightData['track'] = {takeoffAt: at(12), path: [[51.9, -8], [52.0123, -20.5034]], altitudesM: [10668, 10668]};

        render(<FlightCard data={{...FLYING, track, usual: {departs: '11:20'}}} />);

        expect(screen.getByText('usually 11:20')).not.toBeNull();
        expect(screen.queryByText('12:00')).toBeNull();
        expect(screen.queryByText('Route not confirmed.')).toBeNull();
        expect(screen.getByText('Left')).not.toBeNull();
    });

    it('keeps the departure and its time for a diverted flight: only the destination is in doubt', () => {
        const track = {...FLYING.track!, altitudesM: [0, 10668, 10668]};
        const {container} = render(<FlightCard data={{...FLYING, track, live: {...LIVE, lat: 53.35, lng: -2.27, onGround: true}}} />);

        expect(container.querySelector('.flight-card-route')?.textContent).toBe('LHR 11:30JFK?');
        expect(container.querySelectorAll('.flight-map-airport.doubted')).toHaveLength(1);
        expect(screen.getByText(/^Local times · checked 13:00$/)).not.toBeNull();
    });

    it('says where a plane on the ground at neither airport is', () => {
        const {container} = render(<FlightCard data={{...FLYING, track: undefined, live: {...LIVE, lat: 53.35, lng: -2.27, onGround: true}}} />);

        expect(screen.getByText('On the ground')).not.toBeNull();
        expect(screen.getByText('It\'s on the ground near 53.35° N, 2.27° W.')).not.toBeNull();
        expect(container.querySelector('.flight-map-start')).toBeNull();
    });

    it('says what it knows of a flight no receiver sees, with no figures and no plane', () => {
        const {container} = render(<FlightCard data={{...FLYING, live: undefined, track: undefined, checkedAt: at(6)}} />);

        expect(screen.getByText('Not in the air')).not.toBeNull();
        expect(screen.getByText(/^No live position: it may not have taken off yet/)).not.toBeNull();
        expect(container.querySelector('.flight-map-plane')).toBeNull();
        expect(container.querySelector('.flight-map-flown')).toBeNull();
        expect(container.querySelector('.flight-card-progress.unknown')).not.toBeNull();
        expect(screen.queryByText('Altitude')).toBeNull();
    });

    it('gives the usual times on the route when no receiver sees it', () => {
        render(<FlightCard data={{...FLYING, live: undefined, track: undefined, checkedAt: at(6), usual: {departs: '08:20', arrives: '11:05'}}} />);

        expect(screen.getByText('Not taken off yet')).not.toBeNull();
        expect(screen.getByText('usually 08:20')).not.toBeNull();
        expect(screen.getByText('usually 11:05')).not.toBeNull();
    });
});
