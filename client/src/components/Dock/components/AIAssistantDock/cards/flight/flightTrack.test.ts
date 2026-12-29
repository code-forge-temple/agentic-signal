/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {FlightData} from './flightData';
import {takeoffOf} from './flightTrack';


const TAKEOFF = Date.UTC(2026, 11, 17, 11);
const KM_PER_DEGREE = 111.2;

/** A flight listed from 0° to 10° along the equator, its track given as points of [km from the departure airport, height in metres]. */
const tracked = (points: [number, number | null][], elevationM?: number): FlightData => ({
    flight: 'XX1',
    callsign: 'XXX1',
    from: {icao: 'AAAA', name: 'West', lat: 0, lng: 0, elevationM},
    to: {icao: 'BBBB', name: 'East', lat: 0, lng: 10},
    checkedAt: TAKEOFF,
    track: {takeoffAt: TAKEOFF, path: points.map(([km]) => [0, km / KM_PER_DEGREE]), altitudesM: points.map(([, height]) => height)},
});

const takeoff = (points: [number, number | null][], elevationM?: number) => takeoffOf(tracked(points, elevationM));

const CLIMB: [number, number][] = [[0, 0], [5, 609], [10, 1219], [25, 2438], [90, 6096], [200, 10668]];
const climbFrom = (km: number) => CLIMB.map(([along, height]): [number, number] => [km + along, height]);

describe('a track that starts at the listed airport', () => {
    it('shows the takeoff there: on the runway, or a little into the climb', () => {
        for (const points of [CLIMB, climbFrom(5), CLIMB.slice(1), CLIMB.slice(2), CLIMB.slice(3), [[0, 0], [4, 914], [8, 1828], [20, 3657]] as [number, number][]]) {
            expect(takeoff(points)).toMatchObject({takeoffAt: TAKEOFF, leftFrom: {icao: 'AAAA'}});
        }
    });

    it('counts heights from the airport\'s own: a runway at 4,061 m is a takeoff, not mid-flight', () => {
        const high = CLIMB.map(([km, height]): [number, number] => [km, height + 3962]);

        expect(takeoff(high, 4061)).toMatchObject({takeoffAt: TAKEOFF, leftFrom: {icao: 'AAAA'}});
        expect(takeoff(high)).toEqual({});
    });

    it('isn\'t a takeoff while the plane is on the ground and has only taxied', () => {
        const live = {lat: 0, lng: 0.01, onGround: true, seenAt: TAKEOFF};

        expect(takeoffOf({...tracked([[0, 0], [1, 0], [2, 0]]), live})).toEqual({});
        expect(takeoffOf({...tracked([[240, 0], [241, 0]]), live})).toEqual({});
        expect(takeoffOf({...tracked(CLIMB), live}).takeoffAt).toBe(TAKEOFF);
    });

    it('shows it without any heights too, but only at the airport itself', () => {
        expect(takeoff([[2, null], [40, null]]).leftFrom).toBeDefined();
        expect(takeoff([[0, null], [5, null], [60, 2438], [75, 3352], [90, 4500]]).leftFrom).toBeDefined();
        expect(takeoff([[40, null], [80, null]])).toEqual({});
        expect(takeoffOf({...tracked(CLIMB), track: undefined})).toEqual({});
    });
});

describe('a track that starts with a climb elsewhere', () => {
    it('puts the route in doubt, and tells how far away the takeoff was', () => {
        const {takeoffAt, leftFrom, routeDoubt} = takeoff(climbFrom(300));

        expect(takeoffAt).toBe(TAKEOFF);
        expect(leftFrom).toBeUndefined();
        expect(routeDoubt?.tookOffKmAway).toBeCloseTo(300, 0);
    });

    it('tells airports of one city apart: LaGuardia is 17 km from JFK', () => {
        expect(takeoff(climbFrom(17)).routeDoubt).toBeDefined();
        expect(takeoff([[20, 304], ...climbFrom(20).slice(1)]).routeDoubt).toBeDefined();
        // At 609 m it can have come from either.
        expect(takeoff([[20, 609], ...climbFrom(20).slice(2)])).toEqual({});
    });

    it('keeps the runway point of a steep climb, 230 m for each km', () => {
        expect(takeoff([[20, 0], [24, 914], [28, 1828], [40, 3657]]).routeDoubt).toBeDefined();
    });

    it('tells a high city\'s airports apart: 50 km from an airport at 2,230 m', () => {
        expect(takeoff(climbFrom(50).map(([km, height]) => [km, height + 2580]), 2230).routeDoubt).toBeDefined();
    });

    it('shows as soon as it starts on the ground, before there\'s a climb to see', () => {
        expect(takeoff([[300, 0], [302, 304], [306, 609]]).routeDoubt).toBeDefined();
        expect(takeoff([[300, 0], [300, 0]]).routeDoubt).toBeDefined();
    });

    it('shows at its listed destination once it climbs higher than a plane going round: it\'s flying the route backwards', () => {
        const backwards = climbFrom(1112).map(([km, height]): [number, number] => [2224 - km, height]);

        expect(takeoff(backwards).routeDoubt).toBeDefined();
        expect(takeoff(backwards.slice(1)).routeDoubt).toBeDefined();
        expect(takeoff(backwards.slice(0, 4))).toEqual({});
    });

    it('shows with few points, or a first height that can\'t be right', () => {
        expect(takeoff([[300, 0], [420, 9144], [540, 9144]]).routeDoubt).toBeDefined();
        expect(takeoff([[300, 21640], ...climbFrom(300)]).routeDoubt).toBeDefined();
        expect(takeoff([[300, 3352], ...climbFrom(300)]).routeDoubt).toBeDefined();
    });
});

describe('a track that starts in mid-flight', () => {
    it('tells nothing of the takeoff or the route', () => {
        const starts: Record<string, [number, number][]> = {
            cruise: [[400, 10668], [500, 10668], [600, 10972]],
            'a turboprop\'s cruise': [[320, 5181], [360, 5181], [400, 5181]],
            'a low cruise, one step up': [[320, 2743], [340, 3048], [360, 3048]],
            'the climb, once high': [[70, 5181], [80, 5486], [120, 7620]],
            'just before the descent': [[900, 10668], [960, 10668], [1060, 2743]],
            'the descent': [[1050, 2438], [1060, 1828], [1080, 914], [1105, 0]],
            'one wrong height': [[900, 2438], [910, 9144], [920, 2133], [930, 1828]],
            'cruise, the second height wrong': [[400, 10668], [405, 0], [410, 10668], [420, 10668]],
            'cruise, the first height wrong': [[400, 0], [410, 10668], [420, 10668], [430, 10668]],
            'a last few hundred metres': [[1105, 304], [1108, 0], [1112, 0]],
            'a missed landing, then round again': [[1080, 914], [1100, 304], [1105, 609], [1110, 1219], [1115, 1524], [1120, 1524]],
            'a missed landing, first heard just above the runway': [[1105, 304], [1108, 914], [1112, 1219], [1118, 1219], [1125, 1219]],
            'a climb held low on the way out': [[50, 1524], [60, 1524], [70, 2133], [80, 3048], [90, 3657]],
            'a landing at the listed departure airport': [[45, 2438], [30, 1828], [15, 914], [8, 609], [2, 0]],
        };

        for (const [start, points] of Object.entries(starts)) expect(takeoff(points), start).toEqual({});
    });
});
