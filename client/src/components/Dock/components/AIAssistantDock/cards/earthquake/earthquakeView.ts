/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {BoxSize, circleAround, distanceKm, fitFrame, MapFrame, mapFrame, MAP_WIDTH, worldFrame} from "../../../../../WorldMap";
import {EarthquakeData, Quake, QuakePlace} from "./earthquakeData";


const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
// The world map's middle: the Pacific, so the Ring of Fire stays whole and the map's edges fall in the Atlantic.
const WORLD_CENTER_LNG = 150;

export const LISTED = 5;

export type AgeBand = {name: string; color: string; withinMs: number};

/** How long before the card was checked a quake was, coloured as on USGS's own map: red the newest. */
export const AGE_BANDS: AgeBand[] = [
    {name: "Past hour", color: "#ef5350", withinMs: HOUR_MS},
    {name: "Past day", color: "#ffa726", withinMs: DAY_MS},
    {name: "Past week", color: "#ffee58", withinMs: 7 * DAY_MS},
    {name: "Older", color: "#b0bec5", withinMs: Infinity},
];

export const ageBand = (quake: Quake, checkedAt: number): AgeBand =>
    AGE_BANDS.find(band => checkedAt - quake.time < band.withinMs) ?? AGE_BANDS[AGE_BANDS.length - 1];

/** The bands the quakes fall in, newest first: the map's legend. */
export const bandsShown = ({quakes, checkedAt}: EarthquakeData): AgeBand[] =>
    AGE_BANDS.filter(band => quakes.some(quake => ageBand(quake, checkedAt) === band));

/**
 * A quake's circle radius, in the map's units (a reply's map is about a unit to a pixel): what it grows by is half as
 * much again for each step of magnitude. A step is about 32 times the energy, which drawn by area would hide a small
 * quake behind a dot or fill the map with a large one.
 */
export const quakeRadius = (mag: number, scale = 1) => scale * Math.min(24, 2.5 + 1.25 * 1.5 ** (mag - 2));

/** How much larger the circles are drawn on a larger map, such as a dialog's: less than the map grows, up to twice. */
export const markScale = (frame: MapFrame) => Math.min(2, Math.max(1, Math.sqrt(frame.width / MAP_WIDTH)));

const byStrength = (a: Quake, b: Quake) => b.mag - a.mag || b.time - a.time;

/** The strongest quakes, the newest first among equals: the card's list. */
export const strongest = (quakes: Quake[], count = LISTED): Quake[] => [...quakes].sort(byStrength).slice(0, count);

/** The order to draw the circles in: the strongest first, so smaller and newer ones stay on top where they overlap. */
export const drawOrder = (quakes: Quake[]): Quake[] => [...quakes].sort((a, b) => b.mag - a.mag || a.time - b.time);

export const latest = (quakes: Quake[]): Quake | undefined =>
    quakes.reduce<Quake | undefined>((found, quake) => (found === undefined || quake.time > found.time ? quake : found), undefined);

export const distanceFrom = (place: QuakePlace, quake: Quake) => distanceKm(place, quake);

export const nearest = (quakes: Quake[], place: QuakePlace): Quake | undefined =>
    quakes.reduce<Quake | undefined>((found, quake) => (found === undefined || distanceFrom(place, quake) < distanceFrom(place, found) ? quake : found), undefined);

const shownFrame = ({place}: EarthquakeData, width?: number): MapFrame =>
    (place ? mapFrame(circleAround(place, place.radiusKm), width) : worldFrame(WORLD_CENTER_LNG, width));

/** The map: the circle searched around the place, or the whole world; widened to fill `box` when it's given (a dialog). */
export const quakeFrame = (data: EarthquakeData, box?: BoxSize): MapFrame =>
    (box ? fitFrame(shownFrame(data, box.width), box.width, box.height) : shownFrame(data));

export const POP_MS = 300;

/** How long each of a wave's rings grows and fades. */
export const WAVE_MS = 1500;

export const WAVE_RINGS = 3;

export const RING_GAP_MS = 220;

const EVENLY_SPACED = 25;
const STEP_MS = 110;
// From the first circle to the last: 25 evenly spaced ones take as long as 500 by date, just under 3 s with the last one's pop.
const SWEEP_MS = (EVENLY_SPACED - 1) * STEP_MS;

/** How long the whole animation takes, to the end of a wave from the last circle. */
export const PLAY_MS = SWEEP_MS + (WAVE_RINGS - 1) * RING_GAP_MS + WAVE_MS;

/**
 * When each quake's circle pops in, in ms from the start, in date order: evenly spaced for a few quakes; for more, by
 * when each happened, so busy days show as bursts.
 */
export function quakeDelays ({quakes, checkedAt, days}: EarthquakeData): Map<Quake, number> {
    const byDate = [...quakes].sort((a, b) => a.time - b.time);

    if (byDate.length === 0) return new Map();

    // From the first quake, so nothing waits through quiet days; one older than the period asked for comes with it.
    const from = Math.max(byDate[0].time, checkedAt - days * DAY_MS);
    const span = byDate[byDate.length - 1].time - from;

    if (byDate.length > EVENLY_SPACED && span > 0) {
        return new Map(byDate.map(quake => [quake, (SWEEP_MS * Math.max(0, quake.time - from)) / span]));
    }

    const step = Math.min(STEP_MS, SWEEP_MS / Math.max(1, byDate.length - 1));

    return new Map(byDate.map((quake, index) => [quake, index * step]));
}

const WORLD_WAVES_FROM = 6;
// A year has about 140 quakes of M6 and up.
const MOST_WORLD_WAVES = 20;
const MOST_PLACE_WAVES = 12;

/**
 * The quakes that send out waves: worldwide the strongest of those from M6 up; near a place all of them, or when they're
 * many only the strongest few, which the card lists.
 */
export function waveQuakes ({quakes, place}: EarthquakeData): Quake[] {
    if (!place) return strongest(quakes.filter(quake => quake.mag >= WORLD_WAVES_FROM), MOST_WORLD_WAVES);

    return quakes.length <= MOST_PLACE_WAVES ? quakes : strongest(quakes);
}

/** How far a quake's waves reach, in the map's units: further on the map of a place, and always well past its circle. */
export function waveRadius (mag: number, nearPlace: boolean, scale = 1): number {
    const reach = nearPlace ? 15 + (mag - 3) * 17.5 : 8 + (mag - 6) * 14;

    return Math.max(scale * reach, 2.5 * quakeRadius(mag, scale));
}
