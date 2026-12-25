/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

const FARTHEST = 6;
const FINE_STEP = 2 ** -12;

// Many short pieces need fewer steps each, and with fine ones take seconds.
const COARSE_STEP = 2 ** -8;
const MANY_PIECES = 10;
const SETTLED = 1e-9;

// How much of the whole may be left out at the bounds, where the function can't be followed any closer.
const MOST_LEFT_OUT = 1e-6;
const SETTLED_LEFT_OUT = 2e-8;

type ValueAt = (at: number) => number;

/** The function by how far along the way from one bound to the other, from 0 to 1. `right` is 1 - `left`, without its rounding. */
type Along = (left: number, right: number) => number;

export type Added = {
    value: number;
    /** What it comes to without regard to signs: 4 for sin(x) from 0 to 2 * pi, whose value is 0. */
    size: number;
    /** What it differs by from steps twice as wide. */
    change: number;
    /** About what the function comes to beyond the last steps, close to the bounds. */
    leftOut: number;
};

/**
 * The integral of the function between two bounds, either of which may be endless, by adding up small steps (the tanh-sinh
 * rule, which also takes a function that is endless at a bound, as 1/sqrt(x) at 0). Undefined where the function has no
 * value, or is still too large at a bound: the integral of 1/x from 0 is endless.
 *
 * `through`: places to stop at on the way, the smallest first. The steps get ever smaller towards them, so a peak there
 * isn't missed, however narrow.
 */
export function integralBetween (valueAt: ValueAt, from: number, to: number, through: number[] = []): Added | undefined {
    if (from > to) {
        const added = integralBetween(valueAt, to, from, through);

        return added && {...added, value: -added.value};
    }

    const stops = [from, ...through.filter(at => at > from && at < to), to];
    const steps = stops.length > MANY_PIECES ? COARSE_STEPS : FINE_STEPS;

    return stops.slice(1).map((stop, index) => pieceBetween(valueAt, stops[index], stop, steps)).reduce(joined);
}

function pieceBetween (valueAt: ValueAt, from: number, to: number, steps: Steps): Added | undefined {
    if (from === -Infinity) {
        return to === Infinity ? joined(pieceBetween(valueAt, from, 0, steps), pieceBetween(valueAt, 0, to, steps)) : pieceBetween(at => valueAt(-at), -to, Infinity, steps);
    }

    return stepsAdded(to === Infinity ? alongEndless(valueAt, from) : alongBounded(valueAt, from, to), steps);
}

const alongEndless = (valueAt: ValueAt, from: number): Along => (left, right) => (
    // Not by the square of it, which gets too small for a number first.
    valueAt(from + left / right) / right / right
);

const alongBounded = (valueAt: ValueAt, from: number, to: number): Along => (left, right) => {
    const at = left < right ? from + left * (to - from) : to - right * (to - from);

    return valueAt(at) * (to - from);
};

// 0 at every step isn't settled: the function may have a peak between them.
export const isSettled = ({size, change, leftOut}: Added) => size > 0 && change <= SETTLED * size && leftOut <= SETTLED_LEFT_OUT * size;

type Steps = {
    step: number;
    /** Where the steps are along the way, and how much each counts. */
    places: {left: number; right: number; weight: number}[];
};

function stepsOf (step: number): Steps {
    const places = Array.from({length: 2 * FARTHEST / step + 1}, (_, index) => {
        const at = index * step - FARTHEST;
        const power = Math.PI * Math.sinh(at);
        const [left, right] = [1 / (1 + Math.exp(-power)), 1 / (1 + Math.exp(power))];

        return {left, right, weight: Math.PI * Math.cosh(at) * left * right * step};
    });

    return {step, places};
}

const FINE_STEPS = stepsOf(FINE_STEP);
const COARSE_STEPS = stepsOf(COARSE_STEP);

function stepsAdded (along: Along, {step, places}: Steps): Added | undefined {
    const values = places.map(({left, right, weight}) => along(left, right) * weight);

    // Only at the very ends, where a step weighs next to nothing, may the function have no value.
    if (values.some((value, index) => !Number.isFinite(value) && places[index].weight > 1e-12)) return undefined;

    const isCounted = values.map(Number.isFinite);
    const [first, last] = [isCounted.indexOf(true), isCounted.lastIndexOf(true)];
    const counted = values.filter(Number.isFinite);
    const value = sumOf(counted);
    const size = sumOf(counted.map(Math.abs));
    const everySecond = 2 * sumOf(values.filter((_, index) => index % 2 === 0 && isCounted[index]));
    const leftOutBeyond = (index: number, farthest: number) => {
        const {left, right, weight} = places[index];

        // At the farthest step it's how fast it still adds up there: of 1/(x * ln(x)^2) up to infinity 0.1% is beyond. Short of
        // it x can't be told from the bound any more, as next to 1 in 1/sqrt(1 - x): it's the height there by the way left.
        return Math.abs(values[index]) * (index === farthest ? 1 / step : left * right / weight);
    };
    const leftOut = leftOutBeyond(first, 0) + leftOutBeyond(last, places.length - 1);

    return leftOut > MOST_LEFT_OUT * size ? undefined : {value, size, change: Math.abs(value - everySecond), leftOut};
}

const sumOf = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

const joined = (one: Added | undefined, other: Added | undefined) => (
    one && other && {
        value: one.value + other.value, size: one.size + other.size, change: one.change + other.change, leftOut: one.leftOut + other.leftOut,
    }
);
