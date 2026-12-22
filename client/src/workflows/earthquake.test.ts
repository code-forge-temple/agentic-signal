/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import jsonata from 'jsonata';
import earthquake from './builtin/earthquake.json';
import {readEarthquakes} from '../components/Dock/components/AIAssistantDock/cards/earthquake/earthquakeData';


type Settings = {url: string; source: string; minMagnitude: number; days: number; checkedAt: number; place?: Record<string, unknown>};

const expression = (id: string) => earthquake.nodes.find(node => node.id === id)?.data.jsonataExpression ?? '';
const evaluate = <T = Record<string, unknown>>(id: string, input: unknown) => jsonata(expression(id)).evaluate(input) as Promise<T>;

const NOW = Date.UTC(2026, 11, 19, 20, 0);
const DAY = 86_400_000;

// Real-shaped replies, cut down: Open-Meteo finding Tokyo, EMSC's quakes near it, USGS's worldwide.
const TOKYO = {results: [{id: 1850147, name: 'Tokyo', latitude: 35.6895, longitude: 139.69171, country_code: 'JP', country: 'Japan', admin1: 'Tokyo', timezone: 'Asia/Tokyo'}]};
const NOTHING_FOUND = {generationtime_ms: 0.1};
const emscQuake = (unid: string, mag: number, extra = {}) => ({
    type: 'Feature',
    id: unid,
    geometry: {type: 'Point', coordinates: [140.8616, 33.242, -49]},
    properties: {
        source_id: '2104128', source_catalog: 'EMSC-RTS', lastupdate: '2026-12-14T09:30:00Z', time: '2026-12-14T08:56:34.72Z',
        flynn_region: 'IZU ISLANDS, JAPAN REGION', lat: 33.242, lon: 140.8616, depth: 49, evtype: 'ke', auth: 'EMSC', mag, magtype: 'mb', unid, ...extra,
    },
});
const EMSC = {type: 'FeatureCollection', metadata: {count: 2}, features: [emscQuake('20261214_0000096', 4.8), emscQuake('20261219_0000024', 4, {magtype: 'm'})]};
const USGS_QUAKE = {
    type: 'Feature',
    id: 'us7000u727',
    geometry: {type: 'Point', coordinates: [147.6085, 44.0264, 79.744]},
    properties: {
        mag: 7.1, place: 'East of Hokkaido, Japan', time: NOW - 1.3 * DAY, updated: NOW - DAY, tz: null,
        url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us7000u727', felt: 120, cdi: 5.4, mmi: 6.1, alert: 'yellow', status: 'reviewed',
        tsunami: 1, sig: 900, net: 'us', code: '7000u727', magType: 'mww', type: 'earthquake', title: 'M 7.1 - East of Hokkaido, Japan',
    },
};
const USGS = {type: 'FeatureCollection', metadata: {generated: NOW, status: 200}, features: [USGS_QUAKE]};

const askedOf = async (place: string, extra = {}) => evaluate('place-url', {place, area: '', countryCode: '', minMagnitude: 0, days: 0, ...extra});
const settingsOf = async (asked: unknown, geocoded: unknown) => evaluate<Settings>('quakes-url', [asked, geocoded]);
const cardOf = async (...inputs: unknown[]) => {
    const card = await evaluate('quake-card', inputs);

    return {card, data: readEarthquakes(card.data)};
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
});

afterEach(() => {
    vi.useRealTimers();
});

describe('/earthquake request', () => {
    it('has the AI node read the place, magnitude and period, its prompt one rule a line, with something to read when nothing was asked', () => {
        const request = earthquake.nodes.find(node => node.id === 'request')?.data as {prompt: string; message: {prefix: string}; format: {onSuccess: string}};

        expect(JSON.parse(request.format.onSuccess)).toMatchObject({required: ['place', 'area', 'countryCode', 'minMagnitude', 'days'], additionalProperties: false});
        expect(request.prompt.split('\n').length).toBeGreaterThan(5);
        expect(request.message.prefix).toBe('Asked: ');
    });

    it('asks Open-Meteo where the place is, in its country when the AI node named one', async () => {
        const url = new URL((await askedOf('Wellington', {countryCode: 'nz'})).url as string);

        expect(url.origin + url.pathname).toBe('https://geocoding-api.open-meteo.com/v1/search');
        expect(url.searchParams.get('name')).toBe('Wellington');
        expect(url.searchParams.get('countryCode')).toBe('NZ');
        expect(new URL((await askedOf('Tokyo', {countryCode: 'Japan'})).url as string).searchParams.has('countryCode')).toBe(false);
    });

    it('takes the whole world named as a place for no place, which the search would find as a town (Worlds, Virginia)', async () => {
        for (const place of ['World', 'the whole world', 'The Earth', ' planet ', 'Worldwide', 'globe', 'everywhere']) {
            expect((await askedOf(place)).asked).toMatchObject({place: ''});
        }

        expect((await askedOf('Earthquake Valley')).asked).toMatchObject({place: 'Earthquake Valley'});
    });

    it('passes on what was asked, for the next node', async () => {
        expect((await askedOf('  Los Angeles ', {minMagnitude: 3, days: 2})).asked).toEqual({place: 'Los Angeles', area: '', minMagnitude: 3, days: 2});
    });
});

describe('/earthquake query', () => {
    it('asks EMSC for M2.5+ within 300 km of the place found, over the past 7 days, strongest first', async () => {
        const settings = await settingsOf(await askedOf('Tokyo'), TOKYO);
        const url = new URL(settings.url);

        expect(url.origin + url.pathname).toBe('https://www.seismicportal.eu/fdsnws/event/1/query');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            format: 'json', orderby: 'magnitude', limit: '500', lat: '35.6895', lon: '139.69171', maxradius: '2.698', minmag: '2.5',
            starttime: new Date(NOW - 7 * DAY).toISOString(),
        });
        expect(settings).toMatchObject({
            source: 'emsc', minMagnitude: 2.5, days: 7, checkedAt: NOW,
            place: {name: 'Tokyo', area: 'Tokyo', country: 'Japan', lat: 35.6895, lng: 139.69171, radiusKm: 300},
        });
    });

    it('keeps the larger area asked about, which the AI node names a city in', async () => {
        const losAngeles = {results: [{name: 'Los Angeles', latitude: 34.05223, longitude: -118.24368, feature_code: 'PPLA2', country: 'United States', admin1: 'California'}]};

        expect((await settingsOf(await askedOf('Los Angeles', {area: 'California'}), losAngeles)).place).toMatchObject({name: 'Los Angeles', partOf: 'California'});
        expect((await settingsOf(await askedOf('Tokyo'), TOKYO)).place).not.toHaveProperty('partOf');
    });

    it('takes an area the search gives as one point for a part of itself, when the AI node named no city in it', async () => {
        const found = (feature_code: string) => ({results: [{name: 'Somewhere', latitude: 48.69, longitude: 9.14, feature_code}]});

        for (const code of ['PCLI', 'CONT', 'ISL', 'ISLS', 'ADM1', 'RGN']) {
            expect((await settingsOf(await askedOf('Somewhere'), found(code))).place).toMatchObject({partOf: 'Somewhere'});
        }

        for (const code of ['PPLC', 'PPLA2', 'ISLET', 'MT']) {
            expect((await settingsOf(await askedOf('Somewhere'), found(code))).place).not.toHaveProperty('partOf');
        }
    });

    it('searches for the area itself when the AI node named only that, and never for the whole world', async () => {
        expect((await askedOf('', {area: 'Iceland'})).asked).toMatchObject({place: 'Iceland', area: ''});
        expect((await askedOf('', {area: 'the whole world'})).asked).toMatchObject({place: '', area: ''});
    });

    it('reads a coordinate of 0, which Open-Meteo leaves out, as 0', async () => {
        // As Open-Meteo answers for Sumatra, which lies on the equator.
        const sumatra = {results: [{name: 'Sumatra', longitude: 102, feature_code: 'ISL', country: 'Indonesia'}]};
        const settings = await settingsOf(await askedOf('Sumatra'), sumatra);

        expect(new URL(settings.url).searchParams.get('lat')).toBe('0');
        expect(settings.place).toMatchObject({lat: 0, lng: 102});
    });

    it('asks USGS for M4.5+ earthquakes worldwide over the past 7 days when no place was asked', async () => {
        const settings = await settingsOf(await askedOf(''), NOTHING_FOUND);
        const url = new URL(settings.url);

        expect(url.origin + url.pathname).toBe('https://earthquake.usgs.gov/fdsnws/event/1/query');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            format: 'geojson', eventtype: 'earthquake', orderby: 'magnitude', limit: '500', minmagnitude: '4.5', starttime: new Date(NOW - 7 * DAY).toISOString(),
        });
        expect(settings).toMatchObject({source: 'usgs', minMagnitude: 4.5, days: 7, checkedAt: NOW});
        expect(settings.place).toBeUndefined();
    });

    it('takes the magnitude and period asked for, whole days up to a year', async () => {
        expect(await settingsOf(await askedOf('', {minMagnitude: 6, days: 30}), NOTHING_FOUND)).toMatchObject({minMagnitude: 6, days: 30});
        expect(await settingsOf(await askedOf('', {days: 0.5}), NOTHING_FOUND)).toMatchObject({days: 1});
        expect(await settingsOf(await askedOf('', {days: 5000}), NOTHING_FOUND)).toMatchObject({days: 365});
        expect(await settingsOf(await askedOf('', {minMagnitude: -1, days: -3}), NOTHING_FOUND)).toMatchObject({minMagnitude: 4.5, days: 7});
    });

    it('reads its inputs whichever order they arrive in', async () => {
        const asked = await askedOf('Tokyo');

        expect(await settingsOf(TOKYO, asked)).toEqual(await settingsOf(asked, TOKYO));
    });

    it('stops, naming the place, when Open-Meteo doesn\'t know it', async () => {
        await expect(settingsOf(await askedOf('Nowhereville'), NOTHING_FOUND)).rejects.toThrow('Open-Meteo knows no place called Nowhereville.');
    });
});

describe('/earthquake card', () => {
    const emscSettings = async () => settingsOf(await askedOf('Tokyo'), TOKYO);
    const usgsSettings = async () => settingsOf(await askedOf(''), NOTHING_FOUND);

    it('is an earthquake card the chat can read, from EMSC\'s quakes near the place', async () => {
        const {card, data} = await cardOf(await emscSettings(), EMSC);

        expect(card.card).toBe('earthquake');
        expect(data).toMatchObject({source: 'emsc', place: {name: 'Tokyo', country: 'Japan', radiusKm: 300}, minMagnitude: 2.5, days: 7, checkedAt: NOW});
        expect(data?.quakes[0]).toEqual({
            id: '20261214_0000096', mag: 4.8, magType: 'mb', region: 'IZU ISLANDS, JAPAN REGION', time: Date.parse('2026-12-14T08:56:34.72Z'),
            lat: 33.242, lng: 140.8616, depthKm: 49, url: 'https://www.emsc-csem.org/Earthquake_information/earthquake.php?id=2104128',
        });
        expect(data?.quakes).toHaveLength(2);
        expect(data?.capped).toBeUndefined();
    });

    it('is one from USGS\'s quakes worldwide, with the PAGER alert and the tsunami mark', async () => {
        const {data} = await cardOf(await usgsSettings(), USGS);

        expect(data?.place).toBeUndefined();
        expect(data?.quakes).toEqual([{
            id: 'us7000u727', mag: 7.1, magType: 'mww', region: 'East of Hokkaido, Japan', time: NOW - 1.3 * DAY, lat: 44.0264, lng: 147.6085,
            depthKm: 79.744, url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us7000u727', alert: 'yellow', tsunami: true,
        }]);
    });

    it('reads its inputs whichever order they arrive in', async () => {
        const settings = await emscSettings();

        expect((await cardOf(EMSC, settings)).data).toEqual((await cardOf(settings, EMSC)).data);
    });

    it('has no quakes when EMSC found none (204, an empty reply) or USGS sent an empty list', async () => {
        expect((await cardOf(await emscSettings(), null)).data?.quakes).toEqual([]);
        expect((await cardOf(await usgsSettings(), {...USGS, features: []})).data?.quakes).toEqual([]);
    });

    it('leaves out EMSC\'s blasts and unknown events, and quakes missing what the card needs', async () => {
        const features = [
            emscQuake('a', 3), emscQuake('b', 3, {evtype: 'se'}), emscQuake('c', 3, {evtype: 'ue'}), emscQuake('d', 3, {evtype: 'kh'}),
            emscQuake('e', 3, {mag: null}), emscQuake('f', 3, {lat: null}),
        ];
        const {data} = await cardOf(await emscSettings(), {...EMSC, features});

        expect(data?.quakes.map(quake => quake.id)).toEqual(['a', 'b']);
    });

    it('leaves out what a USGS quake lacks: no alert, no tsunami mark, a page that isn\'t https', async () => {
        const quiet = {...USGS_QUAKE, properties: {...USGS_QUAKE.properties, alert: null, tsunami: 0, url: 'http://example.com/'}};
        const {data} = await cardOf(await usgsSettings(), {...USGS, features: [quiet]});

        expect(data?.quakes[0]).not.toHaveProperty('alert');
        expect(data?.quakes[0]).not.toHaveProperty('tsunami');
        expect(data?.quakes[0]).not.toHaveProperty('url');
    });

    it('says when the source had more quakes than it asks for', async () => {
        const features = Array.from({length: 500}, (_, index) => emscQuake(`q${index}`, 3));

        expect((await cardOf(await emscSettings(), {...EMSC, features})).data?.capped).toBe(true);
    });
});
