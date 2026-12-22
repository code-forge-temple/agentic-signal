/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// Builds the land outline and the countries' borders the AI Buddy's maps (the flight and earthquake cards) are drawn
// on, out of Natural Earth's 1:50m land and land borders (public domain, naturalearthdata.com: 50m-physical-vectors/
// 50m-land and 50m-cultural-vectors/50m-admin-0-boundary-lines), saved as GeoJSON:
//     bun run scripts/build-land-outline.ts <path to ne_50m_land.geojson> <path to ne_50m_admin_0_boundary_lines_land.geojson>

import fs from "fs";
import path from "path";

const SCRIPT_DIR = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, "$1");
const ROOT_DIR = path.resolve(SCRIPT_DIR, "..");
const OUT_FILE = path.join(ROOT_DIR, "client/src/components/WorldMap/land.json");

// In degrees, about 5 km: finer than a reply's map can show.
const TOLERANCE = 0.05;

type Point = [number, number];

type Geometry = {type: "Polygon"; coordinates: Point[][]} | {type: "MultiPolygon"; coordinates: Point[][][]};

type LineGeometry = {type: "LineString"; coordinates: Point[]} | {type: "MultiLineString"; coordinates: Point[][]};

function distanceToSegment ([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length));

    return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

function farthestPoint (ring: Point[], first: number, last: number): {index: number; distance: number} {
    let index = first;
    let distance = 0;

    for (let i = first + 1; i < last; i++) {
        const away = distanceToSegment(ring[i], ring[first], ring[last]);

        if (away > distance) {
            index = i;
            distance = away;
        }
    }

    return {index, distance};
}

/** The ring or line with only the points that stray more than `TOLERANCE` from a straight line (Ramer–Douglas–Peucker). */
function simplify (ring: Point[]): Point[] {
    const keep = new Uint8Array(ring.length);
    const spans: [number, number][] = [[0, ring.length - 1]];

    keep[0] = 1;
    keep[ring.length - 1] = 1;

    for (let span = spans.pop(); span; span = spans.pop()) {
        const [first, last] = span;
        const {index, distance} = farthestPoint(ring, first, last);

        if (distance > TOLERANCE) {
            keep[index] = 1;
            spans.push([first, index], [index, last]);
        }
    }

    return ring.filter((_, i) => keep[i] === 1);
}

const ringsOf = (geometry: Geometry): Point[][] => (geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat());

const linesOf = (geometry: LineGeometry): Point[][] => (geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates);

const rounded = (value: number) => Math.round(value * 100) / 100;

const flatPoints = (points: Point[]) => points.flatMap(([lon, lat]) => [rounded(lon), rounded(lat)]);

const featuresIn = <T>(file: string) => (JSON.parse(fs.readFileSync(file, "utf8")) as {features: {geometry: T}[]}).features;

function main (): void {
    const [land, borders] = process.argv.slice(2);

    if (!land || !borders) throw new Error("Give the paths to Natural Earth's ne_50m_land.geojson and ne_50m_admin_0_boundary_lines_land.geojson.");

    // Each ring and line as [lon, lat, lon, lat, …], to two decimals: rings that shrink to a few points are dropped.
    const rings = featuresIn<Geometry>(land).flatMap(feature => ringsOf(feature.geometry))
        .map(simplify)
        .filter(ring => ring.length >= 4)
        .map(flatPoints);
    const lines = featuresIn<LineGeometry>(borders).flatMap(feature => linesOf(feature.geometry))
        .map(simplify)
        .filter(line => line.length >= 2)
        .map(flatPoints);

    fs.writeFileSync(OUT_FILE, JSON.stringify({rings, borders: lines}));
    console.log(`${rings.length} rings, ${lines.length} borders, ${fs.statSync(OUT_FILE).size} bytes: ${path.relative(ROOT_DIR, OUT_FILE)}`);
}

main();
