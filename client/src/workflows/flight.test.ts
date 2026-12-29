/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import jsonata from 'jsonata';
import flight from './builtin/flight.json';
import {readFlight} from '../components/Dock/components/AIAssistantDock/cards/flight/flightData';


const expression = (id: string) => flight.nodes.find(node => node.id === id)?.data.jsonataExpression ?? '';
const evaluate = (id: string, input: unknown) => jsonata(expression(id)).evaluate(input) as Promise<Record<string, unknown>>;
const urlOf = async (id: string, input: unknown) => (await evaluate(id, input)).url as string;

// Real-shaped replies, cut down: adsbdb's route for BA117, adsb.fi seeing it over the Atlantic, OpenSky's track and
// Open-Meteo's two time zones.
const ROUTE = {
    callsign: 'BA117',
    callsign_icao: 'BAW117',
    callsign_iata: 'BA117',
    airline: {name: 'British Airways', icao: 'BAW', iata: 'BA'},
    origin: {iata_code: 'LHR', icao_code: 'EGLL', municipality: 'London', name: 'London Heathrow Airport', latitude: 51.4706, longitude: -0.46194},
    destination: {iata_code: 'JFK', icao_code: 'KJFK', municipality: 'New York', name: 'John F Kennedy International Airport', latitude: 40.6398, longitude: -73.7789},
};
const NOW = Date.UTC(2026, 11, 17, 13, 0);
const TAKEOFF = NOW / 1000 - 5400;
const PLANE = {
    hex: '4007f3', flight: 'BAW117  ', r: 'G-STBA', t: 'B77W', desc: 'BOEING 777-300ER',
    alt_baro: 37000, gs: 480, track: 271.5, lat: 52.0123, lon: -20.5034, seen_pos: 0.2,
};
const LIVE = {ac: [PLANE], msg: 'No error', now: NOW, total: 1};
const NOT_SEEN = {ac: [], msg: 'No error', now: NOW, total: 0};
const TRACK = {icao24: '4007f3', callsign: 'BAW117  ', startTime: TAKEOFF, endTime: TAKEOFF + 5390, path: [
    [TAKEOFF, 51.4775, -0.4614, 0, 270, false],
    [TAKEOFF + 1800, 51.9, -8, 10668, 280, false],
    [TAKEOFF + 5390, 52.0123, -20.5034, 11278, 271, false],
]};
const USUAL = {departs: '08:20', arrives: '11:05'};
const ZONES = [{timezone: 'Europe/London', utc_offset_seconds: 0}, {timezone: 'America/New_York', utc_offset_seconds: -18000}];

const cardOf = async (...inputs: unknown[]) => {
    const card = await evaluate('flight-card', inputs);

    return {card, data: readFlight(card.data)};
};

// adsbdb's airlines, by two-letter code: some codes belong to several, in no useful order.
const AIRLINES: Record<string, {name: string; icao: string; country: string}[]> = {
    AA: [{name: 'American Airlines', icao: 'AAL', country: 'United States'}],
    QF: [{name: 'Eastern Australia Airlines', icao: 'EAQ', country: 'Australia'}, {name: 'Qantas', icao: 'QFA', country: 'Australia'}],
    CV: [{name: 'Air Chathams', icao: 'CVA', country: 'New Zealand'}, {name: 'Cargolux', icao: 'CLX', country: 'Luxembourg'}],
    '6E': [{name: 'IndiGo Airlines', icao: 'IGO', country: 'India'}],
};

/** The route request for a question: the flight found in it, joined with adsbdb's reply for its airline (null when it has none). */
const routeUrlFor = async (asked: string, known = AIRLINES) => {
    const found = await evaluate('airline-url', asked);
    const airlines = known[found.airline as string];

    return urlOf('route-url', [found, airlines ? {response: airlines} : null]);
};

describe('/flight lookups', () => {
    it('finds the flight number or callsign in what was asked, and asks adsbdb for its route', async () => {
        for (const [asked, code] of [['BA117', 'BA117'], ['where is ba 117 now?', 'BA117'], ['/flight BAW117', 'BAW117'], ['W6 1234 to Lisbon', 'W61234']]) {
            expect(await routeUrlFor(asked)).toBe(`https://api.adsbdb.com/v0/callsign/${code}`);
        }
    });

    it('asks adsbdb for the airline of the flight\'s code', async () => {
        expect(await urlOf('airline-url', 'where is AA 1?')).toBe('https://api.adsbdb.com/v0/airline/AA');
        expect(await urlOf('airline-url', 'BAW117')).toBe('https://api.adsbdb.com/v0/airline/BAW');
    });

    it('asks for a flight number of three characters, which adsbdb turns away, by its callsign', async () => {
        for (const [asked, callsign] of [['Where is AA1?', 'AAL1'], ['aa 3', 'AAL3'], ['6E1', 'IGO1'], ['AA33', 'AA33'], ['AAL1', 'AAL1'], ['CV 12', 'CV12']]) {
            expect(await routeUrlFor(asked)).toBe(`https://api.adsbdb.com/v0/callsign/${callsign}`);
        }
    });

    it('takes the main airline of a code that several share, as long as adsbdb lists it for that code', async () => {
        const withoutQantas = {QF: [AIRLINES.QF[0], {name: 'Sunstate Airlines', icao: 'SSQ', country: 'Australia'}]};

        expect(await routeUrlFor('QF1')).toBe('https://api.adsbdb.com/v0/callsign/QFA1');
        await expect(routeUrlFor('QF1', withoutQantas)).rejects.toThrow('Several airlines use the code QF.');
    });

    it('stops with the callsigns to pick from when none of the airlines sharing a code is the main one', async () => {
        await expect(routeUrlFor('CV1')).rejects.toThrow(
            'Several airlines use the code CV. Give the callsign of the one you mean: CVA1 (Air Chathams, New Zealand), CLX1 (Cargolux, Luxembourg).');
    });

    it('stops when adsbdb knows no airline with a short flight number\'s code', async () => {
        await expect(routeUrlFor('ZZ1')).rejects.toThrow('adsbdb knows no airline with the code ZZ. Try the flight\'s callsign, such as AAL1 for AA1.');
    });

    it('takes a code written next to its number, and made of letters, before other words with numbers', async () => {
        const asked = [
            ['is my flight at 10 BA117 late', 'BA', '117'], ['flight on 16 dec BA117', 'BA', '117'], ['where is the A380 flight EK1', 'EK', '1'],
            ['EK 1, the A380', 'EK', '1'], ['is BA 117 a 777?', 'BA', '117'], ['6E 123', '6E', '123'],
        ];

        for (const [question, airline, number] of asked) {
            expect(await evaluate('airline-url', question)).toMatchObject({airline, number});
        }
    });

    it('never takes a time or a date for a flight', async () => {
        const asked = [
            ['On 3 January I fly BA 117, where is it?', 'BA', '117'], ['Lands at 5, it\'s AA 1', 'AA', '1'], ['Jan 3, W6 1234', 'W6', '1234'],
            ['where is AT200?', 'AT', '200'], ['where is AT 200?', 'AT', '200'], ['BY 4512', 'BY', '4512'], ['at 5pm, the 747 of BA 117', 'BA', '117'],
        ];

        for (const [question, airline, number] of asked) {
            expect(await evaluate('airline-url', question)).toMatchObject({airline, number});
        }

        await expect(evaluate('airline-url', 'When does it land on 3 January?')).rejects.toThrow(/^Give a flight number/);
    });

    it('stops with what to give when there\'s no flight number in it', async () => {
        await expect(evaluate('airline-url', 'where is my plane?')).rejects.toThrow('Give a flight number or callsign, such as BA117 or BAW117.');
    });

    it('stops when adsbdb doesn\'t know the flight, which comes back empty', async () => {
        expect(await evaluate('route-found', {response: {flightroute: ROUTE}})).toEqual(ROUTE);
        await expect(evaluate('route-found', null)).rejects.toThrow(/^adsbdb has no route for that flight/);
    });

    it('asks adsb.fi where it is by callsign, and Open-Meteo for both airports\' time zones', async () => {
        const zones = new URL(await urlOf('zones-url', ROUTE));

        expect(await urlOf('live-url', ROUTE)).toBe('https://opendata.adsb.fi/api/v2/callsign/BAW117');
        expect(await urlOf('live-url', {...ROUTE, callsign_icao: null})).toBe('https://opendata.adsb.fi/api/v2/callsign/BA117');
        expect(zones.searchParams.get('latitude')).toBe('51.4706,40.6398');
        expect(zones.searchParams.get('longitude')).toBe('-0.46194,-73.7789');
        expect(zones.searchParams.get('timezone')).toBe('auto');
    });

    it('asks the AI node to search for the flight by its number, airline and airports', async () => {
        expect(await evaluate('search-question', ROUTE)).toBe('BA117 (British Airways), London (LHR) to New York (JFK)');
        expect(await evaluate('search-question', {...ROUTE, airline: null})).toBe('BA117, London (LHR) to New York (JFK)');
    });

    it('has the AI node search DuckDuckGo with its tool and reply with the two usual times, its prompt one rule a line', () => {
        const usual = flight.nodes.find(node => node.id === 'usual-times')?.data as {format: {onSuccess: string}; prompt: string};
        const tool = flight.edges.find(edge => edge.target === 'usual-times' && edge.targetHandle === 'tool');
        const search = flight.nodes.find(node => node.id === tool?.source)?.data as {toolSubtype: string; userConfig: {requireToolUse: boolean}};

        expect(JSON.parse(usual.format.onSuccess)).toMatchObject({required: ['departs', 'arrives'], additionalProperties: false});
        expect(usual.prompt).toContain('duckDuckGoSearch');
        expect(usual.prompt).toContain('search once more with other words');
        expect(usual.prompt.split('\n').length).toBeGreaterThan(4);
        expect(search).toMatchObject({toolSubtype: 'duckduckgo-search', userConfig: {requireToolUse: true}});
    });

    it('asks OpenSky for the track of the aircraft it is, and with no aircraft code when none is flying', async () => {
        expect(await urlOf('track-url', LIVE)).toBe('https://opensky-network.org/api/tracks/all?time=0&icao24=4007f3');
        expect(await urlOf('track-url', NOT_SEEN)).toBe('https://opensky-network.org/api/tracks/all?time=0&icao24=');
        expect(await urlOf('track-url', {...LIVE, ac: [{...PLANE, hex: '~1a2b3c'}]})).toBe('https://opensky-network.org/api/tracks/all?time=0&icao24=');
    });
});

describe('/flight card', () => {
    it('is a flight card the chat can read, from a flight in the air', async () => {
        const {card, data} = await cardOf(ROUTE, LIVE, TRACK, USUAL, ZONES);

        expect(card.card).toBe('flight');
        expect(data).toMatchObject({
            flight: 'BA117',
            callsign: 'BAW117',
            airline: 'British Airways',
            from: {iata: 'LHR', city: 'London', utcOffsetMinutes: 0},
            to: {iata: 'JFK', city: 'New York', utcOffsetMinutes: -300},
            checkedAt: NOW,
            aircraft: {type: 'BOEING 777-300ER', registration: 'G-STBA'},
            live: {lat: 52.0123, lng: -20.5034, altitudeFt: 37000, groundSpeedKt: 480, headingDeg: 271.5, onGround: false, seenAt: NOW - 200},
            track: {takeoffAt: TAKEOFF * 1000, path: [[51.4775, -0.4614], [51.9, -8], [52.0123, -20.5034]], altitudesM: [0, 10668, 11278]},
            usual: USUAL,
        });
    });

    it('reads its inputs whichever order they arrive in', async () => {
        expect((await cardOf(ZONES, USUAL, TRACK, LIVE, ROUTE)).data).toEqual((await cardOf(ROUTE, LIVE, TRACK, USUAL, ZONES)).data);
    });

    it('has the route alone for a flight no receiver sees, OpenSky having found no track', async () => {
        const {data} = await cardOf(ROUTE, NOT_SEEN, null, ZONES);

        expect(data).toBeDefined();
        expect(data?.live).toBeUndefined();
        expect(data?.track).toBeUndefined();
        expect(data?.aircraft).toBeUndefined();
        expect(data?.checkedAt).toBe(NOW);
    });

    it('leaves out a track of the aircraft\'s last flight, under another callsign, or one with no callsign', async () => {
        for (const callsign of ['BAW116  ', null]) {
            const {data} = await cardOf(ROUTE, LIVE, {...TRACK, callsign}, ZONES);

            expect(data?.track).toBeUndefined();
            expect(data?.live).toBeDefined();
        }
    });

    it('has a height for each point of the track, none where OpenSky has none, and the airports\' own, from feet', async () => {
        const path = TRACK.path.map(([time, lat, lng], index) => [time, lat, lng, index === 1 ? null : 304, 270, false]);
        const {data} = await cardOf({...ROUTE, origin: {...ROUTE.origin, elevation: 83}}, LIVE, {...TRACK, path}, ZONES);

        expect(data?.track?.altitudesM).toEqual([304, null, 304]);
        expect(data?.from.elevationM).toBeCloseTo(25.3, 1);
        expect(data?.to.elevationM).toBeUndefined();
    });

    it('has the usual times the search found, and none it didn\'t', async () => {
        expect((await cardOf(ROUTE, NOT_SEEN, null, {departs: '08:20', arrives: ''}, ZONES)).data?.usual).toEqual({departs: '08:20'});
        expect((await cardOf(ROUTE, NOT_SEEN, null, {departs: '', arrives: ''}, ZONES)).data?.usual).toBeUndefined();
    });

    it('reads a usual time the model wrote in 12-hour form, or with more around it, as a 24-hour time', async () => {
        const usualOf = async (departs: string, arrives: string) => (await cardOf(ROUTE, NOT_SEEN, null, {departs, arrives}, ZONES)).data?.usual;

        expect(await usualOf('8:45 PM', '11:20 pm')).toEqual({departs: '20:45', arrives: '23:20'});
        expect(await usualOf('12:10 AM', '12:30 PM')).toEqual({departs: '00:10', arrives: '12:30'});
        expect(await usualOf('08:20 GMT', 'about 11:05 EST')).toEqual({departs: '08:20', arrives: '11:05'});
        expect(await usualOf('8:45 p.m.', '')).toEqual({departs: '20:45'});
    });

    it('places a plane out of the receivers\' range where it was last heard, aircraft and all', async () => {
        const {lat, lon} = PLANE;
        const gone = {...PLANE, lat: undefined, lon: undefined, seen_pos: undefined, lastPosition: {lat, lon, seen_pos: 300}};
        const {data} = await cardOf(ROUTE, {...LIVE, ac: [gone]}, TRACK, ZONES);

        expect(data?.live).toMatchObject({lat, lng: lon, seenAt: NOW - 300_000, altitudeFt: 37000});
        expect(data?.aircraft).toEqual({type: 'BOEING 777-300ER', registration: 'G-STBA'});
    });

    it('places a plane with no position at all at the end of its track', async () => {
        const unplaced = {...PLANE, lat: undefined, lon: undefined};
        const {data} = await cardOf(ROUTE, {...LIVE, ac: [unplaced]}, TRACK, ZONES);

        expect(data?.live).toMatchObject({lat: 52.0123, lng: -20.5034, seenAt: (TAKEOFF + 5390) * 1000});
    });

    it('marks a plane on the ground, with no altitude', async () => {
        const {data} = await cardOf(ROUTE, {...LIVE, ac: [{...PLANE, alt_baro: 'ground', gs: 12}]}, null, ZONES);

        expect(data?.live).toMatchObject({onGround: true, groundSpeedKt: 12});
        expect(data?.live?.altitudeFt).toBeUndefined();
    });

    it('leaves out what the replies lack: a one-point track, an airline, an airport\'s code or time zone', async () => {
        const route = {...ROUTE, airline: null, origin: {...ROUTE.origin, iata_code: null, municipality: null}};
        const {data} = await cardOf(route, LIVE, {...TRACK, path: [TRACK.path[0]]}, []);

        expect(data?.track).toBeUndefined();
        expect(data?.airline).toBeUndefined();
        expect(data?.from).toEqual({icao: 'EGLL', name: 'London Heathrow Airport', lat: 51.4706, lng: -0.46194});
        expect(data?.to.utcOffsetMinutes).toBeUndefined();
    });
});
