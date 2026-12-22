/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {EarthquakeData, Quake, QuakePlace} from "./earthquakeData";
import {distanceFrom, latest, nearest, strongest} from "./earthquakeView";


const MINUTE_MS = 60_000;
const SMALL_WORDS = new Set(["of", "the", "and"]);
const SOURCE_NAMES: Record<EarthquakeData["source"], string> = {usgs: "USGS", emsc: "EMSC"};
// The alerts worth the model's notice: green, the lowest, is most large quakes'.
const NOTABLE_ALERTS = new Set(["yellow", "orange", "red"]);

const CLOCK = new Intl.DateTimeFormat("en-GB", {weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23"});

export const sourceName = (source: EarthquakeData["source"]) => SOURCE_NAMES[source];

export const whole = (value: number) => Math.round(value).toLocaleString("en-US");

/** A region EMSC writes in capitals, "NEAR EAST COAST OF HONSHU, JAPAN", as "Near East Coast of Honshu, Japan"; others as they are. */
export function regionName (region: string): string {
    if (region !== region.toUpperCase()) return region;

    return region.toLowerCase().replace(/[a-z]+/g, (word, offset: number) => (offset > 0 && SMALL_WORDS.has(word) ? word : word[0].toUpperCase() + word.slice(1)));
}

/** When, in the viewer's own time zone: "Fri 11 Dec, 17:53". */
export const timeText = (at: number) => CLOCK.format(at);

/** How long before the card was checked: "just now", "12 min ago", "3 h ago", "6 days ago". */
export function agoText (at: number, checkedAt: number): string {
    const minutes = Math.max(0, Math.floor((checkedAt - at) / MINUTE_MS));
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return "just now";

    if (hours < 1) return `${minutes} min ago`;

    if (days < 1) return `${hours} h ago`;

    return days === 1 ? "1 day ago" : `${days} days ago`;
}

export const magnitudeText = (quake: Quake) => `M${quake.mag.toFixed(1)}`;

const isText = (value: string | undefined): value is string => value !== undefined && value !== "";

/** Its state and country, "Alaska, United States": the state too, so a place search that found another place of that name shows. */
const areaLabel = ({name, area, country}: QuakePlace) => [area, country].filter(part => isText(part) && part !== name).join(", ");

/** "Tokyo, Japan", "Anchorage, Alaska, United States". */
export const placeLabel = (place: QuakePlace) => [place.name, areaLabel(place)].filter(isText).join(", ");

export const periodText = (days: number) => (days === 1 ? "past day" : `past ${days} days`);

/** The card's title: "Earthquakes near Tokyo", or worldwide. */
export const titleText = ({place}: EarthquakeData) => (place ? `Earthquakes near ${place.name}` : "Earthquakes worldwide");

const radiusText = ({radiusKm}: QuakePlace) => `within ${whole(radiusKm)} km`;

const partOfText = ({partOf}: QuakePlace) => (partOf ? `, which may not cover all of ${partOf}` : "");

/** Under the title: where the place is, and what was asked for. */
export const aboutText = ({place, minMagnitude, days}: EarthquakeData): string =>
    [place && areaLabel(place), `M${minMagnitude}+`, periodText(days), place && radiusText(place) + partOfText(place)].filter(isText).join(" · ");

/** How many quakes the card shows: "7 quakes", or "The 500 strongest" when the source had more. */
export function countText ({quakes, capped}: EarthquakeData): string {
    if (capped) return `The ${quakes.length} strongest`;

    return quakes.length === 1 ? "1 quake" : `${quakes.length} quakes`;
}

export const noneText = ({place, minMagnitude, days}: EarthquakeData) =>
    `No quakes of M${minMagnitude}+ ${place ? radiusText(place) : "worldwide"} in the ${periodText(days)}.`;

// Both sources give a quake above sea level a small negative depth.
const depthText = ({depthKm}: Quake) => (depthKm === undefined ? undefined : `${whole(Math.max(0, depthKm))} km deep`);

const kmFrom = (place: QuakePlace, quake: Quake) => whole(distanceFrom(place, quake));

/** What a quake's row and circle say about it, after its magnitude and region: when, how long ago, how deep, how far. */
export const quakeDetails = (data: EarthquakeData, quake: Quake): string[] =>
    [timeText(quake.time), agoText(quake.time, data.checkedAt), depthText(quake), data.place && `${kmFrom(data.place, quake)} km away`].filter(isText);

const scopeText = ({place, minMagnitude, days}: EarthquakeData) =>
    `of M${minMagnitude}+ ${place ? `${radiusText(place)} of ${placeLabel(place)}` : "worldwide"} in the ${periodText(days)}`;

/** The user asked about a larger area, so the model mustn't answer for all of it. */
const areaNote = (place: QuakePlace | undefined) => (place?.partOf
    ? ` Only the circle around that one point was searched${partOfText(place)}: to see another part of it, the user can name a city there.`
    : "");

function countLine (data: EarthquakeData): string {
    const {quakes, capped, checkedAt, source} = data;
    const found = quakes.length === 0
        ? `No earthquakes ${scopeText(data)}`
        : `${capped ? `The ${quakes.length} strongest` : quakes.length} ${quakes.length === 1 ? "earthquake" : "earthquakes"} ${scopeText(data)}`;
    const more = capped ? ` (${sourceName(source)} has more)` : "";

    return `${found}, from ${sourceName(source)}, checked ${timeText(checkedAt)}${more}.${areaNote(data.place)} Times are the user's local time.`;
}

function quakeLine ({place, checkedAt}: EarthquakeData, quake: Quake): string {
    return [
        quake.magType ? `${magnitudeText(quake)} ${quake.magType}` : magnitudeText(quake),
        regionName(quake.region),
        place && `${kmFrom(place, quake)} km from ${place.name}`,
        `${timeText(quake.time)} (${agoText(quake.time, checkedAt)})`,
        depthText(quake),
    ].filter(isText).join(", ");
}

/**
 * The strongest, the latest and, near a place, the nearest quake, a line each, or one line for a quake that is two of
 * them. When the source had more quakes, a weaker one left out may be later or nearer, so the lines say "of these 500".
 */
function pickedLines (data: EarthquakeData): string[] {
    const among = data.capped ? ` of these ${data.quakes.length}` : "";
    const picks: [string, Quake | undefined][] = [
        ["strongest", strongest(data.quakes, 1)[0]],
        [`latest${among}`, latest(data.quakes)],
        [`nearest${among}`, data.place && nearest(data.quakes, data.place)],
    ];
    const labels = new Map<Quake, string[]>();

    picks.forEach(([label, quake]) => quake && labels.set(quake, [...(labels.get(quake) ?? []), label]));

    return [...labels].map(([quake, names]) => {
        const label = names.join(" and ");

        return `${label[0].toUpperCase()}${label.slice(1)}: ${quakeLine(data, quake)}.`;
    });
}

const named = (quake: Quake) => `${magnitudeText(quake)} ${regionName(quake.region)}`;

function warningLines ({quakes}: EarthquakeData): string[] {
    const marked = quakes.filter(quake => quake.tsunami).map(named);
    const alerted = quakes.filter(quake => quake.alert && NOTABLE_ALERTS.has(quake.alert)).map(quake => `${quake.alert} for ${named(quake)}`);

    return [
        // eslint-disable-next-line max-len
        marked.length > 0 ? `USGS marks ${marked.join("; ")} for tsunami information. The mark isn't a warning, nor a sign there was a tsunami: official warnings are at tsunami.gov.` : undefined,
        alerted.length > 0 ? `USGS PAGER alerts, its estimate of deaths and losses (green, the least, then yellow, orange, red): ${alerted.join("; ")}.` : undefined,
    ].filter(isText);
}

/** The quakes as the model reads them in place of the card's data: how many, then a few of them, never the whole list. */
export const earthquakeSummary = (data: EarthquakeData): string => [countLine(data), ...pickedLines(data), ...warningLines(data)].join(" ");
