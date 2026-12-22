/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {bordersPath, fitFrame, landPath, linePath, mapFrame, MAP_WIDTH, project, projectOnMap, screenAngle, unwrapLng, worldFrame} from './mapProjection';


const LHR = {lat: 51.4706, lng: -0.46194};
const JFK = {lat: 40.6398, lng: -73.7789};
const NRT = {lat: 35.7647, lng: 140.3864};
const LAX = {lat: 33.9425, lng: -118.4081};

const inside = (frame: ReturnType<typeof mapFrame>, point: {lat: number; lng: number}) => {
    const [px, py] = project(frame, point);

    return px > 0 && px < frame.width && py > 0 && py < frame.height;
};

describe('the map', () => {
    it('shows both airports with room around them, in a reply\'s shape', () => {
        const frame = mapFrame([LHR, JFK]);
        const aspect = frame.width / frame.height;

        expect(frame.width).toBe(MAP_WIDTH);
        expect(inside(frame, LHR) && inside(frame, JFK)).toBe(true);
        expect(aspect).toBeGreaterThanOrEqual(1.19);
        expect(aspect).toBeLessThanOrEqual(1.81);
    });

    it('keeps a route across the 180° line in one piece', () => {
        const frame = mapFrame([NRT, LAX]);
        const [nrtX] = project(frame, NRT);
        const [laxX] = project(frame, LAX);

        expect(inside(frame, NRT) && inside(frame, LAX)).toBe(true);
        expect(laxX).toBeGreaterThan(nrtX);
        expect(unwrapLng(-118.4081, 140.3864)).toBeCloseTo(241.5919, 4);
    });

    it('shows a few degrees around two airports close together', () => {
        const frame = mapFrame([{lat: 51.47, lng: -0.45}, {lat: 51.15, lng: -0.19}]);

        expect(frame.east - frame.west).toBeGreaterThanOrEqual(6);
    });
});

describe('a path that goes the long way round', () => {
    const SIN = {lat: 1.3644, lng: 103.9915};
    // Singapore to New York as it's flown, east over the Pacific: 182° of longitude, just past half a turn.
    const flown = [SIN, {lat: 25, lng: 130}, {lat: 45, lng: 170}, {lat: 50, lng: -150}, {lat: 44.4, lng: -94.7}, {lat: 41, lng: -75}, JFK];
    const frame = mapFrame(flown);
    const xs = flown.map(point => project(frame, point)[0]);

    it('runs one way to its end, inside a map of a turn at most', () => {
        expect(xs).toEqual([...xs].sort((a, b) => a - b));
        expect(flown.every(point => inside(frame, point))).toBe(true);
        expect(frame.east - frame.west).toBeLessThanOrEqual(360);
        expect(linePath(frame, flown).match(/M/g)).toHaveLength(1);
    });

    it('takes the short way when no track says otherwise', () => {
        const short = mapFrame([SIN, JFK]);

        expect(project(short, JFK)[0]).toBeLessThan(project(short, SIN)[0]);
    });

    it('never makes a map wider than a turn', () => {
        const nearlyRound = mapFrame([{lat: 0, lng: 0}, {lat: 0, lng: 100}, {lat: 0, lng: -160}, {lat: 0, lng: -60}]);

        expect(nearlyRound.east - nearlyRound.west).toBe(360);
    });
});

describe('a line across the map\'s sides', () => {
    it('is broken there rather than drawn back over the map', () => {
        expect(linePath(worldFrame(150), [{lat: 40, lng: -20}, {lat: 40, lng: -40}]).match(/M/g)).toHaveLength(2);
        expect(linePath(worldFrame(150), [{lat: 40, lng: 170}, {lat: 40, lng: -170}]).match(/M/g)).toHaveLength(1);
    });
});

describe('the world map', () => {
    const world = worldFrame(150);

    it('shows a whole turn about its centre, the Pacific in the middle and the Atlantic at the edges', () => {
        const [tokyoX] = project(world, {lat: 35.69, lng: 139.69});
        const [tongaX] = project(world, {lat: -21.18, lng: -175.2});
        const [londonX] = project(world, {lat: 51.51, lng: -0.13});
        const [losAngelesX] = project(world, {lat: 34.05, lng: -118.24});

        expect(world.east - world.west).toBe(360);
        expect(tokyoX).toBeLessThan(tongaX);
        expect(tongaX).toBeLessThan(losAngelesX);
        expect(londonX).toBeLessThan(tokyoX);
        expect(londonX / world.width).toBeCloseTo(29.87 / 360, 4);
    });

    it('is as tall as the latitudes it shows, unstretched', () => {
        expect(world.height).toBe(Math.round((440 * (82 + 65)) / 360));
        expect(project(world, {lat: 82, lng: 150})).toEqual([220, 0]);
    });

    it('marks a point nearer the poles than it reaches at its edge, and any other where it is', () => {
        const x = project(world, {lat: 0, lng: 20})[0];

        expect(projectOnMap(world, {lat: 86.6, lng: 20})).toEqual([x, 8]);
        expect(projectOnMap(world, {lat: -72, lng: 20})).toEqual([x, world.height - 8]);
        expect(projectOnMap(world, {lat: 81, lng: 20})).toEqual(project(world, {lat: 81, lng: 20}));
    });

    it('draws land across its edge on both sides', () => {
        const greenland = [-73, 60, -12, 60, -12, 83, -73, 83, -73, 60];

        expect(landPath(world, [greenland]).match(/M/g)).toHaveLength(2);
    });
});

describe('a map fitted to a box', () => {
    const frame = mapFrame([LHR, JFK]);
    const shapeOf = (fitted: ReturnType<typeof mapFrame>) => ((fitted.east - fitted.west) * fitted.k) / (fitted.north - fitted.south);

    it('widens west and east about its middle for a wider box, a unit to a pixel', () => {
        const fitted = fitFrame(frame, 1500, 500);

        expect([fitted.width, fitted.height]).toEqual([1500, 500]);
        expect(shapeOf(fitted)).toBeCloseTo(3, 6);
        expect(fitted.south).toBeCloseTo(frame.south, 9);
        expect(fitted.north).toBeCloseTo(frame.north, 9);
        expect((fitted.west + fitted.east) / 2).toBeCloseTo((frame.west + frame.east) / 2, 9);
    });

    it('widens south and north for a taller box', () => {
        const equator = mapFrame([{lat: -3, lng: 0}, {lat: 3, lng: 6}]);
        const fitted = fitFrame(equator, 600, 900);

        expect([fitted.width, fitted.height]).toEqual([600, 900]);
        expect([fitted.west, fitted.east]).toEqual([equator.west, equator.east]);
        expect(fitted.north - fitted.south).toBeGreaterThan(equator.north - equator.south);
    });

    it('stops at the poles\' limit, leaving the box room above and below', () => {
        const fitted = fitFrame(frame, 600, 600);

        expect(fitted.north).toBe(82);
        expect(fitted.width).toBe(600);
        expect(fitted.height).toBeLessThan(600);
    });

    it('stops at a turn of longitude, leaving the box room on the sides', () => {
        const fitted = fitFrame(worldFrame(150), 2000, 400);

        expect(fitted.east - fitted.west).toBe(360);
        expect(fitted.height).toBe(400);
        expect(fitted.width).toBeLessThan(2000);
    });
});

describe('the borders', () => {
    it('are open lines, drawn when they reach the map', () => {
        const frame = mapFrame([LHR, JFK]);
        const path = bordersPath(frame, [[-1, 50, -1, 54], [-160, 20, -155, 20]]);

        expect(path.match(/M/g)).toHaveLength(1);
        expect(path).not.toContain('Z');
    });
});

describe('the land', () => {
    // A square of land around London, and one far away in the Pacific.
    const near = [-3, 50, 2, 50, 2, 54, -3, 54, -3, 50];
    const far = [-160, 20, -155, 20, -155, 22, -160, 22, -160, 20];

    it('draws only the rings on the map', () => {
        const frame = mapFrame([LHR, JFK]);
        const path = landPath(frame, [near, far]);

        expect(path.match(/M/g)).toHaveLength(1);
        expect(path.endsWith('Z')).toBe(true);
    });

    it('draws a ring as wide as a continent on a long-haul map, from whichever side reaches it', () => {
        // As wide as Natural Earth's Afro-Eurasia (-17.54° to 180°) and the Americas (-168° to -35°).
        const afroEurasia = [-17.5, 5, 180, 5, 180, 70, -17.5, 70, -17.5, 5];
        const americas = [-168, 10, -35, 10, -35, 70, -168, 70, -168, 10];
        const london = mapFrame([LAX, {lat: 51.47, lng: -0.4543}]);
        const newark = mapFrame([{lat: 1.3644, lng: 103.9915}, {lat: 40.6895, lng: -74.1745}]);

        expect(landPath(london, [afroEurasia])).toMatch(/^M/);
        expect(landPath(newark, [americas])).toMatch(/^M/);
    });

    it('moves a ring whole to the map\'s side of the 180° line', () => {
        const frame = mapFrame([NRT, LAX]);
        const hawaii = [-160, 19, -155, 19, -155, 22, -160, 22, -160, 19];

        expect(landPath(frame, [hawaii])).toMatch(/^M[\d.]+ [\d.]+/);
    });
});

describe('the plane\'s heading on the map', () => {
    it('points as it flies where the map isn\'t stretched', () => {
        const frame = {...mapFrame([{lat: -3, lng: 0}, {lat: 3, lng: 6}]), k: 1};

        expect(screenAngle(90, 0, frame)).toBeCloseTo(90, 6);
        expect(screenAngle(0, 0, frame)).toBeCloseTo(0, 6);
        expect(screenAngle(180, 0, frame)).toBeCloseTo(180, 6);
    });
});
