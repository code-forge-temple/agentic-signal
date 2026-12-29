/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {z} from "zod";


const AirportSchema = z.object({
    iata: z.string().optional(),
    icao: z.string(),
    city: z.string().optional(),
    name: z.string(),
    lat: z.number(),
    lng: z.number(),
    /** Minutes east of UTC at the airport when the flight was checked; unknown when the time-zone lookup gave none. */
    utcOffsetMinutes: z.number().optional(),
    elevationM: z.number().optional(),
});

const LiveSchema = z.object({
    lat: z.number(),
    lng: z.number(),
    altitudeFt: z.number().optional(),
    groundSpeedKt: z.number().optional(),
    headingDeg: z.number().optional(),
    onGround: z.boolean(),
    /** When a receiver last heard it, in ms. */
    seenAt: z.number(),
});

/** A flight card's data, as the /flight workflow builds it: times in ms since 1970, coordinates in degrees. */
export const FlightDataSchema = z.object({
    /** "BA117", or the callsign when the route has no flight number. */
    flight: z.string(),
    callsign: z.string(),
    airline: z.string().optional(),
    from: AirportSchema,
    to: AirportSchema,
    checkedAt: z.number(),
    aircraft: z.object({type: z.string().optional(), registration: z.string().optional()}).optional(),
    /** Its position, when a receiver sees it. */
    live: LiveSchema.optional(),
    /** The path it has flown, as [lat, lng] points. */
    track: z.object({
        /** When the track starts: the takeoff only when it starts near the ground, later when no receiver heard the plane until then. */
        takeoffAt: z.number(),
        path: z.array(z.tuple([z.number(), z.number()])).min(2),
        /** The height at each point of the path, above sea level; null where it isn't known. */
        altitudesM: z.array(z.number().nullable()).optional(),
    }).optional(),
    /** Its usual times, "20:45", local at each airport, as a web search found them. */
    usual: z.object({departs: z.string().optional(), arrives: z.string().optional()}).optional(),
});

export type FlightData = z.infer<typeof FlightDataSchema>;

export type Airport = FlightData["from"];

export type Live = NonNullable<FlightData["live"]>;

export function readFlight (data: unknown): FlightData | undefined {
    const parsed = FlightDataSchema.safeParse(data);

    return parsed.success ? parsed.data : undefined;
}
