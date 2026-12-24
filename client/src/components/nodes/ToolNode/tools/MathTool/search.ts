/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// Even steps where most answers are, and ever wider ones from there: 0.0097 is an interest rate, 40000 an amount.
const EVEN_STEP = 0.01;
const EVEN_UNTIL = 100;
const SMALLEST_POWER = -6;
const LARGEST_POWER = 12;
const POINTS_PER_POWER = 100;
const HALVINGS = 80;

// Two sides that differ by less are too close to say which one is larger, with the 16 digits of an ordinary number.
const NOISE = 1e-14;

/** What the two sides of an equation come to, for a value of its unknown. */
export type SidesAt = (at: number) => [left: number, right: number];

/**
 * Where the sides are likely to be equal, by trying some 24000 numbers and narrowing down between two where the larger side
 * changes. Those nearest to 0 come first. It misses solutions that lie closer together than the numbers tried, and where
 * the sides only touch, except at 0.
 */
export function searchedRoots (sidesAt: SidesAt): number[] {
    const [left, right] = sidesAt(0);
    const clear = searchPoints().filter(at => isClear(sidesAt(at)));
    const roots = clear.flatMap((at, index) => {
        const before = clear[index - 1];

        if (index === 0 || differenceAt(sidesAt, before) * differenceAt(sidesAt, at) > 0) return [];

        // Around an exact 0 the sides may be too close to tell apart for a while, as in tan(x) = x.
        return before < 0 && at > 0 && left === right ? [] : [narrowed(sidesAt, before, at)];
    });

    return [...(left === right ? [0] : []), ...roots].sort((one, other) => Math.abs(one) - Math.abs(other));
}

const isClear = ([left, right]: [number, number]) => Math.abs(left - right) > NOISE * (Math.abs(left) + Math.abs(right));

function differenceAt (sidesAt: SidesAt, at: number): number {
    const [left, right] = sidesAt(at);

    return left - right;
}

function searchPoints (): number[] {
    const even = Array.from({length: EVEN_UNTIL / EVEN_STEP}, (_, index) => (index + 1) * EVEN_STEP);
    const wide = Array.from({length: (LARGEST_POWER - SMALLEST_POWER) * POINTS_PER_POWER + 1}, (_, index) => 10 ** (SMALLEST_POWER + index / POINTS_PER_POWER));
    const positive = [...even, ...wide];

    return [...positive.map(at => -at), 0, ...positive].sort((a, b) => a - b);
}

function narrowed (sidesAt: SidesAt, from: number, to: number): number {
    const sign = Math.sign(differenceAt(sidesAt, from));
    let [low, high] = [from, to];

    for (let step = 0; step < HALVINGS; step++) {
        const middle = (low + high) / 2;

        if (Math.sign(differenceAt(sidesAt, middle)) === sign) low = middle;
        else high = middle;
    }

    return high;
}
