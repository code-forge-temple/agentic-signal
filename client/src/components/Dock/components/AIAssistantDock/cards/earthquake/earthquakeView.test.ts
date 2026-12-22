/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {project} from '../../../../../WorldMap';
import {ageBand, AGE_BANDS, bandsShown, drawOrder, latest, markScale, nearest, quakeFrame, quakeRadius, strongest} from './earthquakeView';
import {DAY, HOUR, NEAR_TOKYO, NOW, quake, TOKYO, WORLDWIDE} from './earthquake.test-utils';


const names = (quakes: {id: string}[]) => quakes.map(found => found.id);

describe('a quake\'s age', () => {
    it('is the past hour, day or week before the card was checked, or older', () => {
        const bandOf = (ageMs: number) => ageBand(quake('q', 3, ageMs), NOW).name;

        expect([bandOf(59 * 60_000), bandOf(HOUR), bandOf(23 * HOUR), bandOf(DAY), bandOf(7 * DAY - 1), bandOf(7 * DAY)])
            .toEqual(['Past hour', 'Past day', 'Past day', 'Past week', 'Past week', 'Older']);
    });

    it('shows in the legend only for the bands the quakes fall in, newest first', () => {
        expect(bandsShown(NEAR_TOKYO).map(band => band.name)).toEqual(['Past day', 'Past week']);
        expect(bandsShown({...NEAR_TOKYO, quakes: []})).toEqual([]);
        expect(AGE_BANDS.map(band => band.name)).toEqual(['Past hour', 'Past day', 'Past week', 'Older']);
    });
});

describe('a quake\'s circle', () => {
    it('grows with its magnitude, a small quake still a few pixels wide, within what a reply\'s map can show', () => {
        expect(quakeRadius(2.5)).toBeCloseTo(4.03, 2);
        expect(quakeRadius(4)).toBeLessThan(quakeRadius(5));
        expect(quakeRadius(5)).toBeCloseTo(2.5 + 1.25 * 1.5 ** 3, 6);
        expect(quakeRadius(9.5)).toBe(24);
    });

    it('is drawn larger on a larger map, but less than the map grows', () => {
        expect(markScale(quakeFrame(NEAR_TOKYO))).toBe(1);
        expect(markScale(quakeFrame(NEAR_TOKYO, {width: 1760, height: 700}))).toBe(2);
        expect(markScale(quakeFrame(NEAR_TOKYO, {width: 990, height: 700}))).toBeCloseTo(1.5, 6);
        expect(quakeRadius(5, 2)).toBe(2 * quakeRadius(5));
    });

    it('is drawn under the smaller and newer ones where they overlap', () => {
        const older = quake('older', 3, 2 * DAY);
        const newer = quake('newer', 3, DAY);

        expect(names(drawOrder([older, quake('small', 2.5, DAY), quake('big', 6, DAY), newer]))).toEqual(['big', 'older', 'newer', 'small']);
    });
});

describe('the quakes picked out', () => {
    it('are the strongest, the newest first among equals, as many as asked', () => {
        const tie = quake('tie', 4.8, DAY);

        expect(names(strongest([...NEAR_TOKYO.quakes, tie]))).toEqual(['tie', 'strong', 'near', 'latest']);
        expect(names(strongest(NEAR_TOKYO.quakes, 1))).toEqual(['strong']);
    });

    it('are the latest and the nearest to the place', () => {
        expect(latest(NEAR_TOKYO.quakes)?.id).toBe('latest');
        expect(nearest(NEAR_TOKYO.quakes, TOKYO)?.id).toBe('near');
        expect(latest([])).toBeUndefined();
    });
});

describe('the map', () => {
    it('frames the circle searched around the place', () => {
        const frame = quakeFrame(NEAR_TOKYO);
        const [x, y] = project(frame, TOKYO);

        expect(x / frame.width).toBeCloseTo(0.5, 1);
        expect(y / frame.height).toBeCloseTo(0.5, 1);
        expect(frame.north - frame.south).toBeGreaterThan(2 * 2.698);
    });

    it('shows the whole world about the Pacific when no place was asked', () => {
        expect(quakeFrame(WORLDWIDE)).toMatchObject({west: -30, east: 330, centerLng: 150, width: 440});
    });

    it('fills a dialog\'s box, a unit to a pixel', () => {
        const frame = quakeFrame(NEAR_TOKYO, {width: 1600, height: 600});

        expect([frame.width, frame.height]).toEqual([1600, 600]);
        expect(frame.east - frame.west).toBeGreaterThan(quakeFrame(NEAR_TOKYO).east - quakeFrame(NEAR_TOKYO).west);
        expect(quakeFrame(WORLDWIDE, {width: 1000, height: 400})).toMatchObject({west: -30, east: 330, width: 980, height: 400});
    });
});
