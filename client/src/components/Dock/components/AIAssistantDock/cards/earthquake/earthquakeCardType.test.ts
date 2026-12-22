/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {WorkflowOutputNodeDescriptor} from '../../../../../nodes/WorkflowOutputNode/descriptor';
import {FLIGHT_CARD} from '../flight/flightCardType';
import {EARTHQUAKE_CARD} from './earthquakeCardType';


const {description} = WorkflowOutputNodeDescriptor.metadata;

describe('the map cards in the Workflow Output\'s description, which the model reads where it builds workflows', () => {
    it('have a flight\'s fields spelled out, and those are enough to draw it', () => {
        const airport = {icao: 'EGLL', name: 'London Heathrow Airport', lat: 51.47, lng: -0.46};

        expect(description).toContain('"data": {"flight": "BA117", "callsign": "BAW117", "from": <airport>, "to": <airport>, "checkedAt": <time>}');
        expect(description).toContain('an airport is {"icao", "name", "lat", "lng"}');
        expect(FLIGHT_CARD.read({flight: 'BA117', callsign: 'BAW117', from: airport, to: airport, checkedAt: 0})).toBeDefined();
    });

    it('have the earthquakes\' fields spelled out, and those are enough to draw them, worldwide or near a place', () => {
        const quakes = [{id: 'a', mag: 5, region: 'Fiji region', time: 0, lat: -17, lng: 178}];
        const data = {source: 'usgs', minMagnitude: 4.5, days: 7, checkedAt: 0, quakes};

        // eslint-disable-next-line max-len
        expect(description).toContain('"data": {"source": "usgs" or "emsc", "minMagnitude": 4.5, "days": 7, "checkedAt": <time>, "quakes": [{"id", "mag", "region", "time", "lat", "lng"}]}');
        expect(description).toContain('"place": {"name", "lat", "lng", "radiusKm"}');
        expect(EARTHQUAKE_CARD.read(data)).toBeDefined();
        expect(EARTHQUAKE_CARD.read({...data, place: {name: 'Tokyo', lat: 35.69, lng: 139.69, radiusKm: 300}})).toBeDefined();
    });
});

describe('an earthquake card\'s times', () => {
    it('are refused past JavaScript\'s dates (nanoseconds, say), which can\'t be formatted', () => {
        const nanoseconds = 1.79e18;
        const quake = {id: 'a', mag: 5, region: 'Fiji region', time: 0, lat: -17, lng: 178};
        const data = {source: 'usgs', minMagnitude: 4.5, days: 7, checkedAt: 0, quakes: [quake]};

        expect(EARTHQUAKE_CARD.read({...data, checkedAt: nanoseconds})).toBeUndefined();
        expect(EARTHQUAKE_CARD.read({...data, quakes: [{...quake, time: nanoseconds}]})).toBeUndefined();
        expect(EARTHQUAKE_CARD.read({...data, checkedAt: 8.64e15})).toBeDefined();
    });
});
