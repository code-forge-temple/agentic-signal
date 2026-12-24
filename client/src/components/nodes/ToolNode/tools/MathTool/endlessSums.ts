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

/**
 * What an endless sum or product of the terms comes to, judged by what more and more of them come to. Undefined when that
 * can't be told to some 9 digits: it's endless, or gets there too slowly.
 */
export function endlessTotal (termAt: (at: number) => number, from: number, isSum: boolean): number | undefined {
    const reached: number[] = [];
    let total = isSum ? 0 : 1;

    for (let count = 1; count <= 2 ** LAST_POWER; count++) {
        const value = termAt(from + count - 1);

        // 2^k is endless long before the last term, and k^2/2^k is then no number.
        if (Number.isFinite(value)) total = isSum ? total + value : total * value;

        if (count >= 2 ** FIRST_POWER && Number.isInteger(Math.log2(count))) reached.push(total);
    }

    const steps = reached.slice(1).map((value, index) => Math.abs(value - reached[index]));

    if (steps.slice(-3).some((step, index, last) => index > 0 && step > MOST_KEPT * last[index - 1])) return undefined;

    const estimates = extrapolated(reached);
    const changes = estimates.slice(1).map((value, index) => Math.abs(value - estimates[index]));
    const best = changes.indexOf(Math.min(...changes));

    return changes[best] <= SETTLED * Math.abs(estimates[best + 1]) ? estimates[best + 1] : undefined;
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
