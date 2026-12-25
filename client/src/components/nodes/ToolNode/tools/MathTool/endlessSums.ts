/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// The sum after 512 terms, after 1024 and so on.
const FIRST_POWER = 9;
const LAST_POWER = 17;
const SETTLED = 1e-9;

// Each doubling of the terms has to add less than the one before. 1/k adds as much each time, without end.
const MOST_KEPT = 0.9;

const TERMS_IN_A_ROW = 10;
const TOO_SMALL = 1e-12;

/** The terms of an endless sum or product. */
export type Series = {
    termAt: (at: number) => number;
    /**
     * Asked only about a term that ordinary numbers can't hold on the way, as 1024^2/2^1024 or 200!/200^200. NaN when it
     * has no value, Infinity when it's too large itself or can't be told.
     */
    exactTermAt: (at: number) => number;
    from: number;
    isSum: boolean;
};

/**
 * What the terms come to, judged by what more and more of them come to. Undefined when that can't be told to some 9
 * digits: it's endless, never settles, or gets there too slowly. NaN when one of the terms has no value.
 */
export function endlessTotal (series: Series): number | undefined {
    const {termAt, from, isSum} = series;
    const reached: number[] = [];
    const effects: number[] = [];
    let total = isSum ? 0 : 1;
    let largest = 0;

    for (let count = 1; count <= 2 ** LAST_POWER; count++) {
        const at = from + count - 1;
        const value = termAt(at);

        if (!Number.isFinite(value)) return totalBefore(series, at, total);

        total = isSum ? total + value : total * value;

        if (!Number.isFinite(total)) return undefined;

        largest = Math.max(largest, effectOf(value, isSum));

        if (count >= 2 ** FIRST_POWER && Number.isInteger(Math.log2(count))) {
            reached.push(total);
            effects.push(largest);
            largest = 0;
        }
    }

    if (!isSettling(reached, effects)) return undefined;

    const estimates = extrapolated(reached);
    const changes = estimates.slice(1).map((value, index) => Math.abs(value - estimates[index]));
    const best = changes.indexOf(Math.min(...changes));

    return changes[best] <= SETTLED * Math.abs(estimates[best + 1]) ? estimates[best + 1] : undefined;
}

/** How far a term moves the total: 0 doesn't move a sum, nor 1 a product. */
const effectOf = (value: number, isSum: boolean) => Math.abs(isSum ? value : value - 1);

/** By the totals after each doubling of the terms, and the largest effect of a term in each. */
function isSettling (reached: number[], effects: number[]): boolean {
    const steps = reached.slice(1).map((value, index) => Math.abs(value - reached[index]));

    // Terms that are all 0 so far may not stay so, as those of e^(-(k - 200000)^2).
    if (effects.every(effect => effect === 0)) return false;

    // The totals of (-1)^k are the same after every even number of terms, but its terms don't get smaller. Those of
    // tan(k)/k^4 do so by leaps, but are long too small to count.
    return isShrinking(steps) && (isShrinking(effects) || effects[effects.length - 1] <= TOO_SMALL * Math.abs(reached[reached.length - 1]));
}

const isShrinking = (values: number[]) => values.slice(-3).every((value, index, last) => index === 0 || value <= MOST_KEPT * last[index - 1]);

/** The total before a term that ordinary numbers can't hold, when neither that term nor any after it counts. */
function totalBefore ({exactTermAt, isSum}: Series, at: number, total: number): number | undefined {
    // One term alone can be 0 by chance: every other one of mod(k, 2)/k^2 is.
    const largestFrom = (first: number) => Math.max(...Array.from({length: TERMS_IN_A_ROW}, (_, index) => effectOf(exactTermAt(first + index), isSum)));
    const here = largestFrom(at);

    // NaN, for a term without a value, stays NaN in all of the above.
    if (Number.isNaN(here)) return NaN;

    // What the terms from here on add up to, at most, if they get smaller at least as fast as 1/k^2.
    const isNothing = at > 0 && here * at <= SETTLED * Math.abs(total);

    return isNothing && largestFrom(Math.ceil(1.25 * at)) <= here / 1.25 ** 2 ? total : undefined;
}

/** Ever better guesses at where the values are heading (Wynn's epsilon algorithm), after the last two of them. */
function extrapolated (values: number[]): number[] {
    const estimates = values.slice(-2);
    let [before, current] = [values.map(() => 0).concat(0), values];

    for (let column = 1; current.length > 1; column++) {
        const next = current.slice(1).map((value, index) => before[index + 1] + 1 / (value - current[index]));

        if (!next.every(Number.isFinite)) break;

        if (column % 2 === 0) estimates.push(next[next.length - 1]);

        [before, current] = [current, next];
    }

    return estimates;
}
