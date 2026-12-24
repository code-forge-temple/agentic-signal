/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

const FIRST_LEVEL = 3;
const LAST_LEVEL = 10;
const FARTHEST = 6;
const SETTLED = 1e-9;

// How much of the whole the function may still come to at a bound, where it can't be followed any closer.
const MOST_AT_BOUNDS = 1e-6;

type ValueAt = (at: number) => number;

/** The function by how far along the way from one bound to the other, from 0 to 1. `right` is 1 - `left`, without its rounding. */
type Along = (left: number, right: number) => number;

export type Added = {
    value: number;
    /** What it comes to without regard to signs: 4 for sin(x) from 0 to 2 * pi, whose value is 0. */
    size: number;
    /** How far off it may be: what the finest steps still changed, and what is left at the bounds. */
    change: number;
};

/**
 * The integral of the function between two bounds, either of which may be endless, by adding up ever finer steps (the
 * tanh-sinh rule, which also takes a function that is endless at a bound, as 1/sqrt(x) at 0). Undefined where the function
 * has no value, or is still too large at a bound: the integral of 1/x from 0 is endless.
 */
export function integralBetween (valueAt: ValueAt, from: number, to: number): Added | undefined {
    if (from > to) {
        const added = integralBetween(valueAt, to, from);

        return added && {...added, value: -added.value};
    }

    if (from === -Infinity) {
        return to === Infinity ? joined(integralBetween(valueAt, from, 0), integralBetween(valueAt, 0, to)) : integralBetween(at => valueAt(-at), -to, Infinity);
    }

    return finerAndFiner(to === Infinity ? alongEndless(valueAt, from) : alongBounded(valueAt, from, to));
}

const alongEndless = (valueAt: ValueAt, from: number): Along => (left, right) => valueAt(from + left / right) / right ** 2;

const alongBounded = (valueAt: ValueAt, from: number, to: number): Along => (left, right) => {
    const at = left < right ? from + left * (to - from) : to - right * (to - from);

    return valueAt(at) * (to - from);
};

function finerAndFiner (along: Along): Added | undefined {
    let added = stepsAdded(along, 2 ** -FIRST_LEVEL);

    for (let level = FIRST_LEVEL + 1; added && level <= LAST_LEVEL; level++) {
        const finer = stepsAdded(along, 2 ** -level);

        added = finer && {...finer, change: Math.abs(finer.value - added.value) + finer.change};

        if (added && isSettled(added)) break;
    }

    return added;
}

export const isSettled = ({size, change}: Added) => change <= SETTLED * size;

function stepsAdded (along: Along, step: number): Added | undefined {
    const last = FARTHEST / step;
    const terms = Array.from({length: 2 * last + 1}, (_, index) => {
        const at = (index - last) * step;
        const power = Math.PI * Math.sinh(at);
        const [left, right] = [1 / (1 + Math.exp(-power)), 1 / (1 + Math.exp(power))];
        const weight = Math.PI * Math.cosh(at) * left * right * step;

        // Only at the very ends, where a step weighs next to nothing, may the function have no value.
        return {value: along(left, right) * weight, weight};
    });
    const counted = terms.filter(({value}) => Number.isFinite(value)).map(({value}) => value);
    const size = counted.reduce((sum, value) => sum + Math.abs(value), 0);

    if (terms.some(({value, weight}) => !Number.isFinite(value) && weight > 1e-12)) return undefined;

    const atBounds = Math.abs(counted[0]) + Math.abs(counted[counted.length - 1]);

    return atBounds > MOST_AT_BOUNDS * size ? undefined : {value: counted.reduce((sum, value) => sum + value, 0), size, change: atBounds};
}

const joined = (one: Added | undefined, other: Added | undefined) => (
    one && other && {value: one.value + other.value, size: one.size + other.size, change: one.change + other.change}
);
