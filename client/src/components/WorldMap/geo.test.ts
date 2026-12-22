/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {circleAround, distanceKm, greatCircle} from './geo';


const LHR = {lat: 51.4706, lng: -0.46194};
const JFK = {lat: 40.6398, lng: -73.7789};
const TOKYO = {lat: 35.6895, lng: 139.69171};

describe('distances', () => {
    it('measure the shortest route on the Earth', () => {
        expect(Math.round(distanceKm(LHR, JFK))).toBe(5540);
        expect(distanceKm({lat: 0, lng: 0}, {lat: 0, lng: 1})).toBeCloseTo(111.2, 1);
    });
});

describe('the shortest route', () => {
    it('runs from one airport to the other through the points between', () => {
        const route = greatCircle(LHR, JFK, 10);

        expect(route).toHaveLength(11);
        expect(route[0].lat).toBeCloseTo(LHR.lat, 6);
        expect(route[10].lng).toBeCloseTo(JFK.lng, 6);
    });

    it('is the two points themselves when they are the same', () => {
        expect(greatCircle(LHR, LHR)).toEqual([LHR, LHR]);
    });
});

describe('a circle around a place', () => {
    it('keeps every point at its distance, and ends where it starts', () => {
        const circle = circleAround(TOKYO, 300, 16);

        expect(circle).toHaveLength(17);
        circle.forEach(point => expect(distanceKm(TOKYO, point)).toBeCloseTo(300, 6));
        expect(circle[16].lat).toBeCloseTo(circle[0].lat, 9);
        expect(circle[16].lng).toBeCloseTo(circle[0].lng, 9);
    });

    it('runs on past the 180° line rather than wrapping round', () => {
        const fiji = {lat: -17.7, lng: 178.9};
        const lngs = circleAround(fiji, 300).map(point => point.lng);

        expect(Math.max(...lngs)).toBeGreaterThan(180);
        expect(Math.max(...lngs) - Math.min(...lngs)).toBeLessThan(10);
    });
});
