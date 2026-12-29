/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {clockAt, flightView, isDoubted, minutesOf, pathKm} from './flightMath';
import {FlightData} from './flightData';


const LHR = {icao: 'EGLL', iata: 'LHR', city: 'London', name: 'London Heathrow Airport', lat: 51.4706, lng: -0.46194, utcOffsetMinutes: 0};
const JFK = {icao: 'KJFK', iata: 'JFK', city: 'New York', name: 'John F Kennedy International Airport', lat: 40.6398, lng: -73.7789, utcOffsetMinutes: -300};
const at = (hours: number, minutes = 0) => Date.UTC(2026, 11, 17, hours, minutes);

// A flight along the equator, 10° (about 1,112 km) long, to keep the sums easy to follow.
const equator = (extra: Partial<FlightData> = {}): FlightData => ({
    flight: 'XX1',
    callsign: 'XXX1',
    from: {icao: 'AAAA', name: 'West', lat: 0, lng: 0},
    to: {icao: 'BBBB', name: 'East', lat: 0, lng: 10},
    checkedAt: at(12),
    ...extra,
});

const live = (lng: number, extra = {}) => ({lat: 0, lng, groundSpeedKt: 400, onGround: false, seenAt: at(12), ...extra});

const ba117 = (usual: {departs?: string; arrives?: string}, checkedAt: number): FlightData =>
    ({flight: 'BA117', callsign: 'BAW117', from: LHR, to: JFK, checkedAt, usual});

describe('distances', () => {
    it('add up a path, leg by leg', () => {
        expect(pathKm([{lat: 0, lng: 0}, {lat: 0, lng: 1}, {lat: 0, lng: 3}])).toBeCloseTo(3 * 111.2, 0);
        expect(pathKm([{lat: 0, lng: 0}])).toBe(0);
    });
});

describe('a flight in the air', () => {
    it('is as far along as it has flown, and lands when its speed gets it there', () => {
        const view = flightView(equator({live: live(4)}));

        expect(view.state).toBe('in-air');
        expect(view.flownKm).toBeCloseTo(444.8, 0);
        expect(view.leftKm).toBeCloseTo(667.2, 0);
        expect(view.progress).toBeCloseTo(0.4, 3);
        // 667.2 km at 400 kt (740.8 km/h) is 54 minutes.
        expect(((view.landingAt ?? 0) - at(12)) / 60_000).toBeCloseTo(54.04, 1);
    });

    it('has flown along its track, when there is one', () => {
        const view = flightView(equator({live: live(4), track: {takeoffAt: at(11), path: [[0, 0], [1, 1], [0, 2]]}}));

        expect(view.flownKm).toBeCloseTo(2 * 157.25 + 2 * 111.2, 0);
    });

    it('was last seen a while ago when its position is old: out of the receivers\' range, and lands counting from then', () => {
        const view = flightView(equator({live: live(4, {seenAt: at(11, 50)})}));

        expect(view.lastSeenAt).toBe(at(11, 50));
        expect(((view.landingAt ?? 0) - at(11, 50)) / 60_000).toBeCloseTo(54.04, 1);
        expect(flightView(equator({live: live(4, {seenAt: at(11, 59)})})).lastSeenAt).toBeUndefined();
    });

    it('has probably landed when it was last seen so long ago that it would have landed since', () => {
        // Seen at 10:00, it would have landed at 10:54, before the 12:00 check.
        const view = flightView(equator({live: live(4, {seenAt: at(10)})}));

        expect(view).toMatchObject({state: 'landed', lastSeenAt: at(10)});
        expect(((view.landingAt ?? 0) - at(10)) / 60_000).toBeCloseTo(54.04, 1);
    });

    it('gets no landing time while it flies slowly: climbing, landing or taxiing', () => {
        expect(flightView(equator({live: live(4, {groundSpeedKt: 90})})).landingAt).toBeUndefined();
        expect(flightView(equator({live: live(4, {groundSpeedKt: undefined})})).landingAt).toBeUndefined();
    });
});

describe('a flight in the air on its listed route, or not', () => {
    it('counts from where its track starts when it took off elsewhere: no distance left, progress or landing time', () => {
        const view = flightView(equator({live: live(4), track: {takeoffAt: at(11), path: [[0, 2], [0, 2.1], [0, 2.2], [0, 3]], altitudesM: [0, 609, 1219, 9144]}}));

        expect(view).toMatchObject({state: 'in-air', takeoffAt: at(11)});
        expect(view.routeDoubt?.tookOffKmAway).toBeCloseTo(222.4, 0);
        expect(view.flownKm).toBeCloseTo(2 * 111.2, 0);
        expect(view.leftKm).toBeUndefined();
        expect(view.progress).toBeUndefined();
        expect(view.landingAt).toBeUndefined();
    });

    it('counts the way to its first point as flown when its track starts in mid-flight', () => {
        const view = flightView(equator({live: live(4), track: {takeoffAt: at(11), path: [[0, 2], [0, 3]], altitudesM: [10668, 10668]}}));

        expect(view.takeoffAt).toBeUndefined();
        expect(view.flownKm).toBeCloseTo(4 * 111.2, 0);
        expect(view.progress).toBeCloseTo(0.4, 3);
        expect(view.landingAt).toBeDefined();
    });

    it('has never "probably landed" while its route is in doubt: when it lands isn\'t known', () => {
        const track = {takeoffAt: at(9), path: [[0, 2], [0, 2.1], [0, 2.2]] as [number, number][], altitudesM: [0, 609, 1219]};

        expect(flightView(equator({track, live: live(4, {seenAt: at(10)})}))).toMatchObject({state: 'in-air', lastSeenAt: at(10)});
    });
});

describe('a flight on the ground', () => {
    it('is at the airport it stands at', () => {
        const atFrom = flightView(equator({live: live(0.01, {onGround: true})}));
        const atTo = flightView(equator({live: live(9.99, {onGround: true})}));

        expect(atFrom).toMatchObject({state: 'on-ground', groundAt: {icao: 'AAAA'}, progress: 0});
        expect(atTo).toMatchObject({state: 'on-ground', groundAt: {icao: 'BBBB'}, progress: 1});
    });

    it('is at neither airport when it stands away from both, even in the same city, which puts the route in doubt', () => {
        for (const lng of [4, 0.13]) {
            const view = flightView(equator({live: live(lng, {onGround: true})}));

            expect(view).toEqual({state: 'on-ground', routeDoubt: {}});
        }
    });

    it('is surely at the airport it stands at, even when it took off elsewhere', () => {
        const track = {takeoffAt: at(9), path: [[0, 2], [0, 2.1], [0, 2.2]] as [number, number][], altitudesM: [0, 609, 1219]};
        const data = equator({track, live: live(9.99, {onGround: true})});
        const view = flightView(data);

        expect(view).toMatchObject({groundAt: {icao: 'BBBB'}, routeDoubt: {tookOffKmAway: expect.any(Number) as number}});
        expect(view.progress).toBeUndefined();
        expect(isDoubted(view, data.from)).toBe(true);
        expect(isDoubted(view, data.to)).toBe(false);
    });

    it('surely took off from the listed airport when its track starts there, though it stands elsewhere now', () => {
        const track = {takeoffAt: at(9), path: [[0, 0], [0, 0.1], [0, 0.2]] as [number, number][], altitudesM: [0, 609, 1219]};
        const data = equator({track, live: live(4, {onGround: true})});
        const view = flightView(data);

        expect(view).toMatchObject({takeoffAt: at(9), routeDoubt: {}});
        expect(isDoubted(view, data.from)).toBe(false);
        expect(isDoubted(view, data.to)).toBe(true);
    });

    it('is somewhere unknown when its last position is old, and it can have landed at a listed airport since', () => {
        const view = flightView(equator({live: live(9.4, {onGround: true, seenAt: at(11, 45)})}));

        expect(view).toEqual({state: 'on-ground', lastSeenAt: at(11, 45)});
    });

    it('is still at neither airport when it can\'t have reached one since its last position', () => {
        const view = flightView(equator({live: live(4, {onGround: true, seenAt: at(11, 57)})}));

        expect(view).toEqual({state: 'on-ground', routeDoubt: {}, lastSeenAt: at(11, 57)});
    });

    it('is at the nearer one of two airports a few km apart', () => {
        const near = equator({to: {icao: 'BBBB', name: 'East', lat: 0, lng: 0.025}, live: live(0.024, {onGround: true})});

        expect(flightView(near)).toMatchObject({groundAt: {icao: 'BBBB'}, progress: 1});
    });
});

describe('a flight no receiver sees', () => {
    // BA117 usually leaves London at 08:20 (UTC+0) and lands in New York at 11:05 (UTC-5): 08:20 to 16:05 UTC.
    const usual = {departs: '08:20', arrives: '11:05'};

    it('has not taken off yet before its usual takeoff, has probably landed after its usual landing', () => {
        expect(flightView(ba117(usual, at(6))).state).toBe('not-departed');
        expect(flightView(ba117(usual, at(18))).state).toBe('landed');
    });

    it('is not seen in the air while it usually flies', () => {
        expect(flightView(ba117(usual, at(12))).state).toBe('not-seen');
    });

    it('judges a flight over midnight, between time zones, by UTC', () => {
        // Leaves at 23:30 UTC+0, lands at 05:00 UTC+3: 23:30 to 02:00 UTC.
        const overnight = (checkedAt: number): FlightData => ({
            ...ba117({departs: '23:30', arrives: '05:00'}, checkedAt),
            to: {...JFK, utcOffsetMinutes: 180},
        });

        expect(flightView(overnight(at(1))).state).toBe('not-seen');
        expect(flightView(overnight(at(3))).state).toBe('landed');
        expect(flightView(overnight(at(20))).state).toBe('not-departed');
    });

    it('is just not in the air without both usual times or both airports\' time zones', () => {
        expect(flightView(ba117({}, at(12))).state).toBe('not-in-air');
        expect(flightView(ba117({departs: '08:20'}, at(12))).state).toBe('not-in-air');
        expect(flightView({...ba117(usual, at(12)), to: {...JFK, utcOffsetMinutes: undefined}}).state).toBe('not-in-air');
        expect(flightView(ba117({departs: '8:20 AM', arrives: '11:05'}, at(12))).state).toBe('not-in-air');
    });
});

describe('times', () => {
    it('read "20:45" and nothing else', () => {
        expect(minutesOf('20:45')).toBe(1245);
        expect(minutesOf(' 8:05 ')).toBe(485);
        expect(minutesOf('24:00')).toBeUndefined();
        expect(minutesOf('8:45 PM')).toBeUndefined();
        expect(minutesOf(undefined)).toBeUndefined();
    });

    it('are shown at the airport\'s own offset from UTC', () => {
        expect(clockAt(at(20, 5), 0)).toBe('20:05');
        expect(clockAt(at(20, 5), -300)).toBe('15:05');
        expect(clockAt(at(23, 30), 120)).toBe('01:30');
    });
});
