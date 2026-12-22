/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {aboutText, agoText, countText, earthquakeSummary, noneText, placeLabel, quakeDetails, regionName, timeText, titleText} from './earthquakeText';
import {DAY, HOUR, NEAR_TOKYO, NOW, quake, TOKYO, WORLDWIDE} from './earthquake.test-utils';


describe('names', () => {
    it('write EMSC\'s regions, in capitals, in title case, and leave USGS\'s as they are', () => {
        expect(regionName('NEAR EAST COAST OF HONSHU, JAPAN')).toBe('Near East Coast of Honshu, Japan');
        expect(regionName('CENTRAL MID-ATLANTIC RIDGE')).toBe('Central Mid-Atlantic Ridge');
        expect(regionName('NEAR S. COAST OF HONSHU, JAPAN')).toBe('Near S. Coast of Honshu, Japan');
        expect(regionName('OFF THE COAST OF JALISCO, MEXICO')).toBe('Off the Coast of Jalisco, Mexico');
        expect(regionName('104 km E of Tomioka, Japan')).toBe('104 km E of Tomioka, Japan');
    });

    it('give the place its state and country, but not its name twice', () => {
        expect(placeLabel(TOKYO)).toBe('Tokyo, Japan');
        expect(placeLabel({...TOKYO, name: 'Anchorage', area: 'Alaska', country: 'United States'})).toBe('Anchorage, Alaska, United States');
        expect(placeLabel({...TOKYO, area: undefined, country: undefined})).toBe('Tokyo');
        expect(placeLabel({...TOKYO, name: 'Chile', area: undefined, country: 'Chile'})).toBe('Chile');
    });
});

describe('times', () => {
    it('say how long before the card was checked a quake was', () => {
        const ago = (ms: number) => agoText(NOW - ms, NOW);

        expect([ago(30_000), ago(12 * 60_000), ago(3 * HOUR + 59 * 60_000), ago(DAY), ago(6 * DAY + HOUR)])
            .toEqual(['just now', '12 min ago', '3 h ago', '1 day ago', '6 days ago']);
        expect(agoText(NOW + 60_000, NOW)).toBe('just now');
    });

    it('are in the viewer\'s own time, with the day', () => {
        expect(timeText(NOW)).toMatch(/^[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}, \d{2}:\d{2}$/);
    });
});

describe('the card\'s lines', () => {
    it('name where and what was asked for', () => {
        expect(titleText(NEAR_TOKYO)).toBe('Earthquakes near Tokyo');
        expect(aboutText(NEAR_TOKYO)).toBe('Japan · M2.5+ · past 7 days · within 300 km');
        expect(titleText(WORLDWIDE)).toBe('Earthquakes worldwide');
        expect(aboutText({...WORLDWIDE, days: 1})).toBe('M4.5+ · past day');
    });

    it('count the quakes, or say only the strongest came', () => {
        expect(countText(NEAR_TOKYO)).toBe('3 quakes');
        expect(countText({...NEAR_TOKYO, quakes: [NEAR_TOKYO.quakes[0]]})).toBe('1 quake');
        expect(countText({...NEAR_TOKYO, capped: true})).toBe('The 3 strongest');
        expect(noneText({...NEAR_TOKYO, quakes: []})).toBe('No quakes of M2.5+ within 300 km in the past 7 days.');
    });

    it('tell when, how deep and how far from the place each quake was', () => {
        const [strong] = NEAR_TOKYO.quakes;

        expect(quakeDetails(NEAR_TOKYO, strong)).toEqual([timeText(strong.time), '5 days ago', '49 km deep', '293 km away']);
        expect(quakeDetails(WORLDWIDE, quake('q', 1, HOUR, {depthKm: -0.3}))).toContain('0 km deep');
        expect(quakeDetails(WORLDWIDE, quake('q', 1, HOUR, {depthKm: -1.7}))).toContain('0 km deep');
        expect(quakeDetails(WORLDWIDE, quake('q', 5, HOUR, {depthKm: undefined}))).toEqual([timeText(NOW - HOUR), '1 h ago']);
    });
});

describe('an area larger than a city', () => {
    const CALIFORNIA = {
        ...NEAR_TOKYO,
        place: {name: 'Los Angeles', area: 'California', country: 'United States', lat: 34.05, lng: -118.24, radiusKm: 300, partOf: 'California'},
    };

    it('is said to be searched only around the city in it', () => {
        expect(titleText(CALIFORNIA)).toBe('Earthquakes near Los Angeles');
        expect(aboutText(CALIFORNIA)).toBe('California, United States · M2.5+ · past 7 days · within 300 km, which may not cover all of California');
        expect(noneText({...CALIFORNIA, quakes: []})).toBe('No quakes of M2.5+ within 300 km in the past 7 days.');
    });

    it('is told to the model as one point of it, with what the user can do', () => {
        const summary = earthquakeSummary(CALIFORNIA);

        expect(summary).toMatch(/^3 earthquakes of M2\.5\+ within 300 km of Los Angeles, California, United States in the past 7 days/);
        expect(summary).toContain('that one point was searched, which may not cover all of California: to see another part of it, the user can name a city there.');
        expect(earthquakeSummary(NEAR_TOKYO)).not.toContain('Only the circle');
    });
});

describe('what the model reads', () => {
    it('counts the quakes, then names the strongest, the latest and the nearest', () => {
        const [strong, latest, near] = NEAR_TOKYO.quakes;

        expect(earthquakeSummary(NEAR_TOKYO)).toBe([
            `3 earthquakes of M2.5+ within 300 km of Tokyo, Japan in the past 7 days, from EMSC, checked ${timeText(NOW)}. Times are the user's local time.`,
            `Strongest: M4.8 mb, Izu Islands, Japan Region, 293 km from Tokyo, ${timeText(strong.time)} (5 days ago), 49 km deep.`,
            `Latest: M2.6 ml, Western Honshu, Japan, 280 km from Tokyo, ${timeText(latest.time)} (1 h ago), 10 km deep.`,
            `Nearest: M3.1 mb, Near S. Coast of Honshu, Japan, 1 km from Tokyo, ${timeText(near.time)} (2 days ago), 70 km deep.`,
        ].join(' '));
    });

    it('says the latest and the nearest are only of those the source sent, when it had more', () => {
        const summary = earthquakeSummary({...NEAR_TOKYO, capped: true});

        expect(summary).toContain('Strongest: M4.8');
        expect(summary).toContain('Latest of these 3: M2.6');
        expect(summary).toContain('Nearest of these 3: M3.1');
        expect(earthquakeSummary(NEAR_TOKYO)).not.toContain('of these');
    });

    it('names a quake once when it is two of them, and no nearest without a place', () => {
        const summary = earthquakeSummary(WORLDWIDE);

        expect(summary).toContain('Strongest: M7.1 mww, East of Hokkaido, Japan,');
        expect(summary).toContain('Latest: M4.5 mb, Kermadec Islands, New Zealand,');
        expect(summary).not.toContain('Nearest');
        expect(earthquakeSummary({...NEAR_TOKYO, quakes: [NEAR_TOKYO.quakes[0]]})).toContain('Strongest and latest and nearest: M4.8 mb');
    });

    it('passes on USGS\'s tsunami mark and its PAGER alerts above green, saying what they are', () => {
        const summary = earthquakeSummary(WORLDWIDE);

        expect(summary).toContain('USGS marks M7.1 East of Hokkaido, Japan for tsunami information. The mark isn\'t a warning');
        expect(summary).toContain('tsunami.gov');
        expect(summary).toContain('PAGER alerts, its estimate of deaths and losses (green, the least, then yellow, orange, red): yellow for M7.1 East of Hokkaido, Japan.');
        expect(summary).not.toContain('green for');
    });

    it('says when there were none, or only the strongest came', () => {
        const none = `No earthquakes of M4.5+ worldwide in the past 7 days, from USGS, checked ${timeText(NOW)}. Times are the user's local time.`;

        expect(earthquakeSummary({...WORLDWIDE, quakes: []})).toBe(none);
        expect(earthquakeSummary({...WORLDWIDE, capped: true})).toMatch(/^The 2 strongest earthquakes of M4\.5\+ worldwide .* \(USGS has more\)\./);
    });
});
