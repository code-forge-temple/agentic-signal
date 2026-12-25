/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {ComputeEngine, Expression} from "@cortex-js/compute-engine";
import {nameOf, partsOf, type Tree} from "./mathFunctions";
import {ESTIMATE_NOTE, estimated, isFiniteNumber, NotSolved, sampleValues, sizeOf, treeOf} from "./numbers";

const NEARER = Array.from({length: 13}, (_, index) => 10 ** -(index + 2));

// Up to some 10^12, as x/(x + 100000) only then gets close to 1. None is whole: the engine would multiply a factorial out.
const FARTHER = [16 / 3, 32 / 3, ...Array.from({length: 12}, (_, index) => 64 / 3 * 10 ** index)];

// At one place alone sin(x)/x could happen to be 0.
const SPREAD = [1.03, 1.17, 1.37];
const FEWEST = 3;

// Next to the limit. Some functions the engine only knows to 16 digits, and its own estimates are rougher still.
const TOLERANCE = 1e-13;
const ESTIMATE_TOLERANCE = 1e-6;

// The 100th root of x gets to 0 this slowly.
const MOST_KEPT = 0.99;

/** The engine's limit, compared with the values close by: of max(x, 0)/x at 0 it looks at one side only. */
export function checkedLimit (engine: ComputeEngine, tree: Tree, notes: Set<string>): Tree {
    const value = engine.box(tree).evaluate();

    if (value.errors.length) return tree;

    const isExact = !value.has("Limit");
    const limit = isExact ? value : estimatedLimit(value);

    if (!isApproached(engine, tree, {value: limit, tolerance: isExact ? TOLERANCE : ESTIMATE_TOLERANCE})) throw new NotSolved();

    if (isExact) return treeOf(limit);

    notes.add(ESTIMATE_NOTE);

    return estimated(limit.re);
}

/** Of a limit without a formula. The engine's estimate is too rough to tell a small one from 0. */
function estimatedLimit (value: Expression): Expression {
    const estimate = value.N();

    if (!isFiniteNumber(estimate) || sizeOf(estimate) < 1e-6) throw new NotSolved();

    return estimate;
}

type Goal = {value: Expression; tolerance: number};

/** Whether the function gets ever closer to the limit, from both sides where it has real values on both: sqrt(x) at 0 has them on one. */
function isApproached (engine: ComputeEngine, tree: Tree, limit: Goal): boolean {
    const [f, place] = [partsOf(tree)[0], partsOf(tree)[2]].map(part => engine.box(part));
    const name = nameOf(partsOf(tree)[1])!;
    const values = sampleValues([...new Set([f, place, limit.value].flatMap(part => part.unknowns))].filter(other => other !== name));
    const at = place.subs(values).N();
    const goal = {...limit, value: limit.value.subs(values).N()};
    const valueAt = (x: Expression) => f.subs({...values, [name]: x}).N();
    const sides = Number.isFinite(at.re)
        ? [1, -1].map(sign => valuesAlong(NEARER, goal, distance => valueAt(engine.box(["Add", at, sign * distance]))))
        : [valuesAlong(FARTHER, goal, distance => valueAt(engine.number(Math.sign(at.re) * distance)))];
    const told = sides.filter(side => side.length > 0);
    const real = told.filter(side => side.flat().every(({im}) => im === 0));

    return told.length > 0 && (real.length > 0 ? real : told).every(side => comesTo(side, goal));
}

/** Too large or too small for an ordinary number. */
const isBeyondNumbers = (value: Expression) => !Number.isFinite(value.re) || (value.re === 0 && value.im === 0 && !value.is(0));

/** Some values at each distance, for as long as the engine has any: e^(e^x) soon has too many digits. */
function valuesAlong (distances: number[], goal: Goal, valueAt: (distance: number) => Expression): Expression[][] {
    const along: Expression[][] = [];

    try {
        for (const distance of distances) {
            const values = SPREAD.map(factor => valueAt(distance * factor));

            if (values.some(({re}) => Number.isNaN(re))) break;

            along.push(values);

            // There already, and farther on the engine would write out all the digits of 2^(2^x), for minutes.
            if (along.length >= FEWEST && along.slice(-2).flat().every(value => isBeyondNumbers(value) && gapBetween(value, goal.value) === 0)) break;
        }
    } catch {
        return along;
    }

    return along;
}

/**
 * Whether the values get ever closer to the limit: all the way, or until rounding takes over and they are suddenly far off
 * again, as those of (cos(x) - 1 + x^2/2)/x^4. Where they stop getting closer there's a jump.
 */
function comesTo (side: Expression[][], goal: Goal): boolean {
    const gaps = side.map(values => Math.max(...values.map(value => gapBetween(value, goal.value))));
    const closest = isFiniteNumber(goal.value) ? goal.tolerance * sizeOf(goal.value) : 0;
    const isCloser = (index: number) => gaps[index] <= Math.max(closest, MOST_KEPT * gaps[index - 1]) && Number.isFinite(gaps[index]);
    const end = gaps.reduce((last, _, index) => (index >= FEWEST - 1 && isCloser(index) && isCloser(index - 1) ? index : last), -1);

    return end !== -1 && (end === gaps.length - 1 || gaps[end + 1] > 2 * gaps[end]);
}

/** To an endless limit it's the smaller, the larger the value. */
function gapBetween (value: Expression, goal: Expression): number {
    if (isFiniteNumber(goal)) return sizeOf(value.sub(goal).N());

    return Math.sign(value.re) === Math.sign(goal.re) ? 1 / Math.abs(value.re) : Infinity;
}
