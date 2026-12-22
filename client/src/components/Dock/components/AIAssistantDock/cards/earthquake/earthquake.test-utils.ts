/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {EarthquakeData, Quake} from './earthquakeData';


export const NOW = Date.UTC(2026, 11, 19, 20, 0);

export const HOUR = 3_600_000;

export const DAY = 24 * HOUR;

export const TOKYO = {name: 'Tokyo', area: 'Tokyo', country: 'Japan', lat: 35.6895, lng: 139.69171, radiusKm: 300};

export const quake = (id: string, mag: number, ageMs: number, extra: Partial<Quake> = {}): Quake => ({
    id, mag, magType: 'mb', region: 'IZU ISLANDS, JAPAN REGION', time: NOW - ageMs, lat: 33.242, lng: 140.8616, depthKm: 49,
    url: `https://www.emsc-csem.org/Earthquake_information/earthquake.php?id=${id}`, ...extra,
});

/** EMSC's quakes within 300 km of Tokyo over the past 7 days: the strongest five days ago, the latest an hour ago, the nearest under the city. */
export const NEAR_TOKYO: EarthquakeData = {
    source: 'emsc',
    place: TOKYO,
    minMagnitude: 2.5,
    days: 7,
    checkedAt: NOW,
    quakes: [
        quake('strong', 4.8, 5 * DAY),
        quake('latest', 2.6, HOUR + 5 * 60_000, {region: 'WESTERN HONSHU, JAPAN', lat: 35.9, lng: 136.6, depthKm: 10, magType: 'ml'}),
        quake('near', 3.1, 2 * DAY, {region: 'NEAR S. COAST OF HONSHU, JAPAN', lat: 35.7, lng: 139.7, depthKm: 70}),
    ],
};

/** USGS's M4.5+ quakes worldwide: one with a yellow PAGER alert and the tsunami mark. */
export const WORLDWIDE: EarthquakeData = {
    source: 'usgs',
    minMagnitude: 4.5,
    days: 7,
    checkedAt: NOW,
    quakes: [
        quake('us7000u727', 7.1, 1.3 * DAY, {
            region: 'East of Hokkaido, Japan', magType: 'mww', lat: 44.0264, lng: 147.6085, depthKm: 79.744,
            url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us7000u727', alert: 'yellow', tsunami: true,
        }),
        quake('us7000u7b4', 4.5, 20 * 60_000, {region: 'Kermadec Islands, New Zealand', lat: -29.0162, lng: -178.6966, depthKm: 213.8, alert: 'green'}),
    ],
};
