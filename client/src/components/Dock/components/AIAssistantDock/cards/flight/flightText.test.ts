/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {FlightData} from './flightData';
import {flightView} from './flightMath';
import {flightSummary, routeDoubtText, statusDetail, statusLabel, timeAt, usualTimesText} from './flightText';


const LHR = {icao: 'EGLL', iata: 'LHR', city: 'London', name: 'London Heathrow Airport', lat: 51.4706, lng: -0.46194, utcOffsetMinutes: 0};
const JFK = {icao: 'KJFK', iata: 'JFK', city: 'New York', name: 'John F Kennedy International Airport', lat: 40.6398, lng: -73.7789, utcOffsetMinutes: -300};
const at = (hours: number, minutes = 0) => Date.UTC(2026, 11, 17, hours, minutes);

const LIVE = {lat: 52.0123, lng: -20.5034, altitudeFt: 37000, groundSpeedKt: 480, headingDeg: 271.5, onGround: false, seenAt: at(13)};

// BA117 over the Atlantic, an hour and a half after leaving London: its track cut to three points.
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

// Listed from London, but its track starts on the ground in Manchester.
const ELSEWHERE: FlightData = {...FLYING, track: {takeoffAt: at(11, 30), path: [[53.35, -2.27], [53.3, -2.4], [53.2, -2.7]], altitudesM: [0, 914, 1828]}};

const GROUNDED: FlightData = {flight: 'BA117', callsign: 'BAW117', airline: 'British Airways', from: LHR, to: JFK, checkedAt: at(6)};

describe('the status line', () => {
    it('names the state, and the airport a plane on the ground is at', () => {
        expect(statusLabel(flightView(FLYING))).toBe('In the air');
        expect(statusLabel(flightView({...FLYING, live: {...LIVE, lat: 51.47, lng: -0.45, onGround: true}}))).toBe('On the ground at LHR');
        expect(statusLabel(flightView(GROUNDED))).toBe('Not in the air');
    });
});

describe('what the card says of a flight not in the air', () => {
    // 08:20 in London is 08:20 UTC; 11:05 in New York is 16:05 UTC.
    const usual = {departs: '08:20', arrives: '11:05'};

    it('gives its usual takeoff before it, and its usual landing after it, as a web search found them', () => {
        const early = {...GROUNDED, usual};
        const late = {...GROUNDED, usual, checkedAt: at(18)};

        expect(statusDetail(early, flightView(early))).toBe('It usually takes off at 08:20, London time (from a web search).');
        expect(statusDetail(late, flightView(late))).toBe('It usually lands at 11:05, New York time (from a web search), so it has probably landed.');
    });

    it('says so when no receiver sees it while it usually flies', () => {
        const due = {...GROUNDED, usual, checkedAt: at(12)};

        expect(statusDetail(due, flightView(due))).toMatch(/^It's usually in the air by now \(08:20 to 11:05, local times, from a web search\), but no receiver sees it/);
    });

    it('says free data has no timetable when there are no usual times, and gives them when there\'s no time zone to judge by', () => {
        const zoneless = {...GROUNDED, usual, to: {...JFK, utcOffsetMinutes: undefined}};

        expect(statusDetail(GROUNDED, flightView(GROUNDED))).toBe('No live position: it may not have taken off yet, or it has already landed. Free flight data has no timetable.');
        expect(statusDetail(zoneless, flightView(zoneless))).toBe('Usually departs 08:20, arrives 11:05 (local times, from a web search).');
    });

    it('has nothing to add for a flight in the air', () => {
        expect(statusDetail(FLYING, flightView(FLYING))).toBeUndefined();
    });

    it('gives either usual time alone', () => {
        expect(usualTimesText({...GROUNDED, usual: {arrives: '11:05'}})).toBe('Usually arrives 11:05 (local times, from a web search).');
        expect(usualTimesText(GROUNDED)).toBeUndefined();
    });
});

describe('why a route is in doubt', () => {
    it('is that it took off elsewhere, told in the viewer\'s own time: the airport it left has none known', () => {
        expect(routeDoubtText(ELSEWHERE, flightView(ELSEWHERE))).toMatch(
            /^It took off at \d\d:\d\d, your time, about 240 km from LHR, so the listed route, LHR to JFK, may be wrong\.$/);
    });

    it('is that it stands at neither airport, and where it does is told by its position', () => {
        const away = {...FLYING, track: undefined, live: {...LIVE, lat: 53.35, lng: -2.27, onGround: true}};
        const view = flightView(away);

        expect(statusLabel(view)).toBe('On the ground');
        expect(statusDetail(away, view)).toBe('It\'s on the ground near 53.35° N, 2.27° W.');
        expect(routeDoubtText(away, view)).toBe('It\'s at neither LHR nor JFK, so the listed route, LHR to JFK, may be wrong, or it was diverted.');
    });

    it('is that it isn\'t at its destination, for one that did take off from the listed airport', () => {
        const track = {...FLYING.track!, altitudesM: [0, 10668, 10668]};
        const diverted = {...FLYING, track, live: {...LIVE, lat: 53.35, lng: -2.27, onGround: true}};

        expect(routeDoubtText(diverted, flightView(diverted))).toBe(
            'It took off at 11:30, London time, from LHR, but it\'s not at JFK now: it was diverted, or JFK isn\'t where it was going.');
    });

    it('is nothing for a plane on the ground whose last position is old: that says where it was before landing', () => {
        const landed = {...FLYING, track: undefined, live: {...LIVE, lat: 40.9, lng: -73.1, onGround: true, seenAt: at(12, 45)}};
        const view = flightView(landed);

        expect(routeDoubtText(landed, view)).toBeUndefined();
        expect(statusLabel(view)).toBe('On the ground');
        expect(statusDetail(landed, view)).toBe('Its last known position, at 12:45, London time, was near 40.90° N, 73.10° W.');
    });

    it('is nothing for a flight on its listed route', () => {
        expect(routeDoubtText(FLYING, flightView(FLYING))).toBeUndefined();
    });
});

describe('what the model reads', () => {
    it('sums up a flight in the air in a few lines, with no track points', () => {
        const summary = flightSummary(FLYING);

        expect(summary).toMatch(/^BA117 \(British Airways, callsign BAW117\), London LHR to New York JFK, checked at 13:00, London time\. /);
        expect(summary).toContain('In the air near 52.01° N, 20.50° W, 37,000 ft, 889 km/h, heading 272°.');
        expect(summary).toContain('Took off at 11:30, London time.');
        expect(summary).toMatch(/ [\d,]+ km flown, 4,178 km left\. Estimated landing \d\d:\d\d, New York time, from the distance left and the ground speed\./);
        expect(summary).toContain('Aircraft: BOEING 777-300ER, G-STBA.');
        expect(summary).toMatch(/Live data: adsb\.fi\.$/);
        expect(summary).not.toContain('51.9');
    });

    it('never states the route, a landing or the usual times of a flight that took off elsewhere', () => {
        const summary = flightSummary({...ELSEWHERE, usual: {departs: '08:20', arrives: '11:05'}});

        expect(summary).toMatch(/^BA117 \(British Airways, callsign BAW117\), checked at \d\d:\d\d, your time\. Route not confirmed\. It took off at/);
        expect(summary).toMatch(/ [\d,]+ km flown\. Where it will land, and when, isn't known\./);
        expect(summary).not.toMatch(/London|New York|km left|Estimated landing|Usually/);
    });

    it('says the takeoff time of a flight first heard on its way isn\'t known', () => {
        const summary = flightSummary({...FLYING, track: {takeoffAt: at(12), path: [[51.9, -8], [52.0123, -20.5034]], altitudesM: [10668, 10668]}});

        expect(summary).toContain('London LHR to New York JFK');
        expect(summary).toContain('Its takeoff time isn\'t known: its track starts in mid-flight.');
        expect(summary).not.toContain('Took off');
        expect(summary).toContain('Estimated landing');
    });

    it('says when a flight out of the receivers\' range was last seen', () => {
        const gone = {...FLYING, live: {...LIVE, seenAt: at(12, 30)}};

        expect(flightSummary(gone)).toContain('Last seen at 12:30, London time: it\'s out of the receivers\' range now.');
        expect(flightSummary(FLYING)).not.toContain('Last seen');
    });

    it('says a flight last seen long ago has probably landed, and when it would have', () => {
        const long = {...FLYING, live: {...LIVE, seenAt: at(8)}};

        expect(flightSummary(long)).toMatch(/Probably landed\. Last seen at 08:00, London time: at its speed then, it would have landed at about \d\d:\d\d, New York time\./);
    });

    it('says a time is the viewer\'s own when an airport\'s time zone is unknown', () => {
        const zoneless = {...FLYING, from: {...LHR, utcOffsetMinutes: undefined}};

        expect(timeAt(at(13), LHR)).toBe('13:00, London time');
        expect(timeAt(at(13), {...LHR, utcOffsetMinutes: undefined})).toMatch(/^\d\d:\d\d, your time$/);
        expect(flightSummary(zoneless)).toMatch(/checked at \d\d:\d\d, your time\. /);
        expect(flightSummary(zoneless)).toMatch(/Took off at \d\d:\d\d, your time\./);
    });

    it('says where a flight not in the air stands, and its usual times', () => {
        const summary = flightSummary({...GROUNDED, usual: {departs: '08:20', arrives: '11:05'}});

        expect(summary).toContain('Not taken off yet. It usually takes off at 08:20, London time (from a web search).');
        expect(summary).toContain('Usually departs 08:20, arrives 11:05 (local times, from a web search).');
    });

    it('leaves out a callsign that is the flight number, and an airline it doesn\'t know', () => {
        expect(flightSummary({...GROUNDED, flight: 'BAW117', airline: undefined})).toMatch(/^BAW117, London LHR to New York JFK/);
    });
});
