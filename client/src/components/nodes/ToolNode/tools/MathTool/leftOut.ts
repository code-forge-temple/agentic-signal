/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {isFunction, type ComputeEngine, type Expression} from "@cortex-js/compute-engine";
import {namesIn, partsOf, withFractions, type Tree} from "./mathFunctions";
import {sizeOf} from "./numbers";

// Counting the solutions of a 30-year loan, of the 360th degree, takes 5 seconds.
const HIGHEST_COUNTED = 60;

// What rounding leaves of a 0, with the 40 digits the engine computes with.
const NOTHING = 1e-30;

const isReal = (solution: Expression) => solution.N().im === 0;

export const complexNote = (others: string) => `These are the real solutions. The ${others} are complex numbers.`;

/**
 * Of a polynomial equation with solutions that aren't listed, how many of them there are. The engine gives only 2 for x^5 = 32, and
 * so does undoing the power by hand. Undefined when all are listed, or it's another kind of equation.
 */
export function leftOutNote (engine: ComputeEngine, equation: Tree, name: string, solutions: Expression[]): string | undefined {
    const real = solutions.filter(isReal);

    // Either all the real ones are listed or, when there are none, some of the complex ones.
    if (namesIn(equation).some(written => written !== name) || (real.length > 0 && real.length < solutions.length)) return undefined;

    const others = leftOut(engine, equation, name, solutions);

    if (!others) return undefined;

    if (real.length > 0) return complexNote(others === "some" ? "others" : `other ${others}`);

    return `There are ${others === "some" ? "" : `${others} `}more solutions, complex numbers too.`;
}

/** How many different solutions aren't listed. Of an equation of a high degree only whether there are any. */
function leftOut (engine: ComputeEngine, equation: Tree, name: string, solutions: Expression[]): number | "some" {
    const x = {sym: name};
    const difference = engine.box(["Together", withFractions(["Subtract", ...partsOf(equation)] as Tree)] as Tree).evaluate();
    const above = isFunction(difference) && difference.operator === "Divide" ? difference.ops[0] : difference;
    const degreeOf = (value: Expression) => engine.box(["PolynomialDegree", value, x]).evaluate().re;
    const slopeOf = (value: Expression) => engine.box(["D", value, x]).evaluate();
    const degree = degreeOf(above);

    if (Number.isNaN(degree)) return 0;

    if (degree <= HIGHEST_COUNTED) {
        const polynomial = engine.box(["Expand", above]).evaluate();
        const repeated = engine.box(["PolynomialGCD", polynomial, slopeOf(polynomial), x]).evaluate();

        return Math.max(0, degree - degreeOf(repeated) - solutions.length);
    }

    // (x - 1)^100 = 0 has only 1, which counts 100 times: the slope is 0 there too.
    const slope = slopeOf(above);
    const countOnce = solutions.every(solution => sizeOf(slope.subs({[name]: solution}).N()) > NOTHING);

    return countOnce && degree > solutions.length ? "some" : 0;
}
