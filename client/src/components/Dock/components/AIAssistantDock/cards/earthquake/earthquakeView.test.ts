/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {project} from '../../../../../WorldMap';
import {
    ageBand, AGE_BANDS, bandsShown, drawOrder, latest, markScale, nearest, PLAY_MS, POP_MS, quakeDelays, quakeFrame, quakeRadius, strongest,
    waveQuakes, waveRadius,
} from './earthquakeView';
import {EarthquakeData, Quake} from './earthquakeData';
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

describe('when each circle pops in', () => {
    /** `count` quakes, the newest first, `gapMs` apart. */
    const apart = (count: number, gapMs: number) => Array.from({length: count}, (_, index) => quake(`q${index}`, 3, HOUR + index * gapMs));
    const delaysOf = (quakes: Quake[], data: EarthquakeData = NEAR_TOKYO) => {
        const delays = quakeDelays({...data, quakes});

        return quakes.map(found => delays.get(found) ?? NaN);
    };

    it('is in date order, whatever order the source gives them in', () => {
        const [strong, last, near] = delaysOf(NEAR_TOKYO.quakes);

        expect([strong, near, last]).toEqual([0, 110, 220]);
    });

    it('is evenly spaced for up to 25 quakes, however their dates fall', () => {
        const burst = [quake('old', 3, 6 * DAY), ...apart(24, 60_000)];
        const delays = delaysOf(burst).sort((a, b) => a - b);

        expect(delays).toEqual(Array.from({length: 25}, (_, index) => index * 110));
    });

    it('follows their dates for more, so a busy day shows as a burst', () => {
        const busyDay = Array.from({length: 20}, (_, index) => quake(`busy${index}`, 3, 3 * DAY + index * 60_000));
        const delays = delaysOf([...apart(7, DAY), ...busyDay]);

        expect(delays[0]).toBe(2640);
        expect(delays[6]).toBe(0);
        expect(delays[3]).toBeCloseTo(1320, 6);
        expect(Math.max(...delays.slice(7)) - Math.min(...delays.slice(7))).toBeLessThan(10);
    });

    it.each([1, 2, 25, 26, 500])('ends within three seconds with %i quakes, the first at once', (count) => {
        const delays = delaysOf(apart(count, 10 * 60_000));

        expect(Math.min(...delays)).toBe(0);
        expect(Math.max(...delays) + POP_MS).toBeLessThanOrEqual(3000);
        expect(Math.max(...delays)).toBeLessThan(PLAY_MS);
    });

    it('is still one by one when many share one time', () => {
        const delays = delaysOf(apart(500, 0)).sort((a, b) => a - b);

        expect(new Set(delays).size).toBe(500);
        expect(delays[499]).toBeCloseTo(2640, 6);
    });

    it('starts from the period asked for: an older quake comes first without holding up the rest', () => {
        const [ancient, oldest, newest] = delaysOf([quake('ancient', 3, 400 * DAY), quake('oldest', 3, 7 * DAY), quake('newest', 3, 0), ...apart(30, HOUR)]);

        expect([ancient, oldest, newest]).toEqual([0, 0, 2640]);
    });

    it('has nothing to say about no quakes', () => {
        expect(quakeDelays({...NEAR_TOKYO, quakes: []}).size).toBe(0);
    });
});

describe('the waves', () => {
    const ofMagnitudes = (magnitudes: number[]) => magnitudes.map((mag, index) => quake(`q${index}`, mag, DAY + index * HOUR));

    it('go out worldwide from M6 up, the strongest 20 at most', () => {
        expect(names(waveQuakes({...WORLDWIDE, quakes: ofMagnitudes([5.9, 6, 7.1])}))).toEqual(['q2', 'q1']);
        expect(waveQuakes({...WORLDWIDE, quakes: ofMagnitudes(Array.from({length: 140}, (_, index) => 6 + index / 100))})[19].mag).toBeCloseTo(7.2, 6);
        expect(waveQuakes({...WORLDWIDE, quakes: ofMagnitudes(Array.from({length: 140}, () => 6))})).toHaveLength(20);
    });

    it('go out near a place from each of 12 quakes, and of more from the five the card lists', () => {
        const twelve = ofMagnitudes(Array.from({length: 12}, () => 2.5));
        const thirteen = ofMagnitudes(Array.from({length: 13}, (_, index) => 2 + index / 10));

        expect(waveQuakes({...NEAR_TOKYO, quakes: twelve})).toHaveLength(12);
        expect(names(waveQuakes({...NEAR_TOKYO, quakes: thirteen}))).toEqual(names(strongest(thirteen)));
    });

    it('grow with the magnitude, further near a place, and always show past the circle', () => {
        expect(waveRadius(5, true)).toBe(50);
        expect(waveRadius(5, true, 2)).toBe(100);
        expect(waveRadius(8, false)).toBeGreaterThan(waveRadius(6, false));

        for (const mag of [-1, 1, 2.5, 6, 9]) {
            for (const nearPlace of [true, false]) expect(waveRadius(mag, nearPlace)).toBeGreaterThanOrEqual(2.5 * quakeRadius(mag));
        }
    });
});
