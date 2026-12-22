/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {z} from "zod";


export const PAGER_ALERTS = ["green", "yellow", "orange", "red"] as const;

// The card links to it, so nothing but a web page: a result can come from any workflow.
const WebPageSchema = z.string().url().refine(url => url.startsWith("https://"));

// JavaScript's dates end 8.64e15 ms either side of 1970, and formatting one past them throws.
const TimeSchema = z.number().refine(at => Math.abs(at) <= 8.64e15);

const QuakeSchema = z.object({
    id: z.string(),
    mag: z.number(),
    /** "mww", "mb", "ml"… */
    magType: z.string().optional(),
    /** Where it was, as its source names it: "104 km E of Tomioka, Japan" (USGS), "NEAR EAST COAST OF HONSHU, JAPAN" (EMSC). */
    region: z.string(),
    time: TimeSchema,
    lat: z.number(),
    lng: z.number(),
    depthKm: z.number().optional(),
    url: WebPageSchema.optional(),
    /** USGS's PAGER alert: its estimate of the deaths and losses, green the least. */
    alert: z.enum(PAGER_ALERTS).optional(),
    /** USGS marks a large quake at sea for tsunami information. It isn't a warning, nor a sign there was a tsunami. */
    tsunami: z.boolean().optional(),
});

/**
 * An earthquake card's data, as the /earthquake workflow builds it: times in ms since 1970, coordinates in degrees.
 * Worldwide from USGS, or near a place from EMSC.
 */
export const EarthquakeDataSchema = z.object({
    source: z.enum(["usgs", "emsc"]),
    /** The place asked about, as the place search found it, and how far around it; none for the whole world. */
    place: z.object({
        name: z.string(),
        /** Its state or province. */
        area: z.string().optional(),
        country: z.string().optional(),
        lat: z.number(),
        lng: z.number(),
        radiusKm: z.number().positive(),
        /** The larger area asked about, "California", when the place is only a city in it or one point of it. */
        partOf: z.string().optional(),
    }).optional(),
    minMagnitude: z.number(),
    days: z.number().positive(),
    checkedAt: TimeSchema,
    quakes: z.array(QuakeSchema),
    /** The source had more quakes than the workflow asks for: these are the strongest. */
    capped: z.boolean().optional(),
});

export type EarthquakeData = z.infer<typeof EarthquakeDataSchema>;

export type Quake = EarthquakeData["quakes"][number];

export type QuakePlace = NonNullable<EarthquakeData["place"]>;

export function readEarthquakes (data: unknown): EarthquakeData | undefined {
    const parsed = EarthquakeDataSchema.safeParse(data);

    return parsed.success ? parsed.data : undefined;
}
