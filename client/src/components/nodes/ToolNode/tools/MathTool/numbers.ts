/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {CancellationError, compile, isNumber, type ComputeEngine, type Expression} from "@cortex-js/compute-engine";
import type {Tree} from "./mathFunctions";

/** The digits the engine computes with. More than are shown, so a decimal with fewer is known to be complete. */
export const PRECISION = 40;

// Of the some 16 digits of a root or an eigenvalue these are right.
const ROOT_DIGITS = 12;
const ESTIMATED_DIGITS = 8;
const ENGINE_TIME_MS = 2000;

export const ESTIMATE_NOTE = `This is a numerical estimate, right to about ${ESTIMATED_DIGITS} digits.`;
const SAMPLES = [1.37, 0.73, 2.19, 0.41, 1.83, 3.07, 0.59, 2.63];

/** No answer, or none the tool can find or be sure of. */
export class NotSolved extends Error {}

export const treeOf = (value: Expression): Tree => value.toMathJson({shorthands: []});

export function isDecimal (value: Expression): boolean {
    if (!isNumber(value)) return false;

    return typeof value.numericValue === "object" ? !value.numericValue.isExact : !Number.isInteger(value.numericValue);
}

export const sizeOf = (value: Expression) => Math.hypot(value.re, value.im || 0);

export const isFiniteNumber = (value: Expression) => Number.isFinite(value.re) && Number.isFinite(value.im);

/** A value the engine finds with 16 digits, without the last ones, which are wrong. */
export function withoutWrongDigits (engine: ComputeEngine, value: Expression): Expression {
    const short = (part: number) => Number(part.toPrecision(ROOT_DIGITS));

    return isDecimal(value) ? engine.box(["Complex", short(value.re), short(value.im || 0)]) : value;
}

/** 6 for 5.999999999. */
export const estimated = (value: number): Tree => ({num: String(Number(value.toPrecision(ESTIMATED_DIGITS)))});

/** Undefined when it takes the engine too long, as with the rate of a 30-year loan or some endless sums. */
export function inTime (engine: ComputeEngine, work: () => Expression): Expression | undefined {
    try {
        return engine.withTimeLimit(ENGINE_TIME_MS, work);
    } catch (error) {
        if (error instanceof CancellationError) return undefined;

        throw error;
    }
}

/**
 * The calculation as a function of one of its names, with ordinary numbers: some 700 times as fast as with the engine's
 * own, of which it takes seconds to try 2000. Undefined for what can't be compiled.
 */
export function compiled (engine: ComputeEngine, tree: Tree, name: string): ((at: number) => number) | undefined {
    try {
        const {run} = compile(engine.box(tree), {fallback: false, inputs: {[name]: "real"}});

        return at => Number(run!({[name]: at}));
    } catch {
        return undefined;
    }
}

/** Whether two values are the same. Undefined when that can't be said, as where one of them has no value. */
export function agree (one: Expression, other: Expression, tolerance: number): boolean | undefined {
    if (!isFiniteNumber(one) || !isFiniteNumber(other)) return undefined;

    return Math.hypot(one.re - other.re, one.im - other.im) <= tolerance * Math.max(1e-300, sizeOf(one), sizeOf(other));
}

/** A number for each name, to try a formula with. */
export const sampleValues = (names: readonly string[], shift = 0) => Object.fromEntries(names.map((name, index) => [name, SAMPLES[(index + shift) % SAMPLES.length]]));
