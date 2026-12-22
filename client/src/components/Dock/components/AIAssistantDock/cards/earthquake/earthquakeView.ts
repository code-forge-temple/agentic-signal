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
