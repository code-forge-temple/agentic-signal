/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

const PLACES = 2000;
const HALVINGS = 100;

// With more, as of sin(500x) from 0 to 10, they are too close together to tell them all apart.
const MOST_OF_ONE = 800;

type ValueAt = (at: number) => number;

/**
 * Where any of the functions is 0 or turns back, the smallest first. Given the parts of e^(-1000 * (x - 37)^2), that's
 * where it has its peak: x - 37 is 0 there, and its square turns back. Corners and poles are at such places too.
 */
export function turningPoints (parts: ValueAt[], from: number, to: number): number[] {
    const places = placesBetween(Math.min(from, to), Math.max(from, to));
    const points = parts
        .map(valueAt => [...signChanges(valueAt, places), ...turns(valueAt, places)])
        .filter(found => found.length <= MOST_OF_ONE)
        .flat()
        .sort((one, other) => one - other);

    return points.filter((at, index) => index === 0 || at - points[index - 1] > 1e-9 * Math.max(1, Math.abs(at)));
}

/** Evenly from bound to bound. Towards an endless one ever farther apart, from 10^-6 to 10^12 away. */
function placesBetween (from: number, to: number): number[] {
    // Not in the middle of each part: x^2 from -1 to 1 would be the same at the two places around its turn.
    const ways = Array.from({length: PLACES}, (_, index) => (index + 0.382) / PLACES);
    const farther = ways.map(way => 10 ** (18 * way - 6));

    if (Number.isFinite(to - from)) return ways.map(way => from + way * (to - from));

    if (Number.isFinite(from)) return farther.map(distance => from + distance);

    if (Number.isFinite(to)) return farther.map(distance => to - distance).reverse();

    return [...farther.map(distance => -distance).reverse(), ...farther];
}

const signChanges = (valueAt: ValueAt, places: number[]) => places.slice(1).flatMap((to, index) => {
    const from = places[index];
    const sign = Math.sign(valueAt(from));

    return sign * valueAt(to) < 0 ? [signChangeBetween(at => sign * valueAt(at), from, to)] : [];
});

function signChangeBetween (valueAt: ValueAt, from: number, to: number): number {
    let [low, high] = [from, to];

    for (let step = 0; step < HALVINGS; step++) {
        const middle = (low + high) / 2;

        if (valueAt(middle) > 0) low = middle;
        else high = middle;
    }

    return high;
}

const turns = (valueAt: ValueAt, places: number[]) => places.slice(2).flatMap((to, index) => {
    const [before, between, after] = places.slice(index, index + 3).map(valueAt);
    const direction = Math.sign(between - before);

    return direction * (between - after) > 0 ? [highestBetween(at => direction * valueAt(at), places[index], to)] : [];
});

function highestBetween (valueAt: ValueAt, from: number, to: number): number {
    let [low, high] = [from, to];

    for (let step = 0; step < HALVINGS; step++) {
        const third = (high - low) / 3;

        if (valueAt(low + third) > valueAt(high - third)) high -= third;
        else low += third;
    }

    return (low + high) / 2;
}
