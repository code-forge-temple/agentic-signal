/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {isFunction, type ComputeEngine, type Expression} from "@cortex-js/compute-engine";

/**
 * A solution that `solve` found, for a reader. Of the solutions 3 + 2πi/ln(2)·n that the engine gives for 2^x = 8, one for
 * every whole number n, only the real one is wanted: 3. Those of sin(x) = 0 are all real: they stay, as pi * n_1.
 */
export function readableSolutions (engine: ComputeEngine, solution: Expression): Expression[] {
    if (!solution.has(["ArbitraryInteger", "ArbitraryConstant"])) return [solution];

    // x * e^-x = 0.2 has two real ones, for 0 and -1.
    const tried = [0, -1, 1].map(integer => withIntegers(engine, solution, () => integer));
    const real = tried.filter(isReal);

    return real.length > 0 && real.length < tried.length ? real : [withIntegers(engine, solution, index => `n_${index}`)];
}

/** The solutions with their "any whole number" replaced; an "any value at all" (x = x) becomes c_1. */
function withIntegers (engine: ComputeEngine, value: Expression, integer: (index: string) => number | string): Expression {
    return value.map((part) => {
        if (!isFunction(part)) return part;

        if (part.operator === "ArbitraryInteger") return engine.box(integer(String(part.ops[0])));

        return part.operator === "ArbitraryConstant" ? engine.box(`c_${String(part.ops[0])}`) : part;
    }).evaluate();
}

/** By its value where it has one: LambertW(1, 1) doesn't look complex, but is. */
function isReal (value: Expression): boolean {
    const {im} = value.N();

    return Number.isNaN(im) ? !/"Complex"|"ImaginaryUnit"/.test(JSON.stringify(value.json)) : im === 0;
}
