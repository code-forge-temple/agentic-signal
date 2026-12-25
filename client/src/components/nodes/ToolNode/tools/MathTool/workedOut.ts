/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {ComputeEngine} from "@cortex-js/compute-engine";
import {checkedEigenvalues} from "./eigenvalues";
import {solvedEquation} from "./equations";
import {checkedIntegral} from "./integrals";
import {checkedLimit} from "./limits";
import {headOf, partsOf, type Tree} from "./mathFunctions";
import {isDecimal, PRECISION, sizeOf} from "./numbers";
import {workedSum} from "./sums";
import {refuse} from "./tokens";

type Worker = (engine: ComputeEngine, tree: Tree, notes: Set<string>) => Tree;

/** What the engine gets wrong, slow or not at all when left to itself. */
const WORKERS: Record<string, Worker> = {
    Solve: solvedEquation,
    Integrate: checkedIntegral,
    Sum: workedSum,
    Product: workedSum,
    Limit: checkedLimit,
    Eigenvalues: checkedEigenvalues,
    Floor: withKnownDigits,
    Ceil: withKnownDigits,
    Mod: withKnownDigits,
    GCD: withKnownDigits,
    LCM: withKnownDigits,
};

/** The calculation with these parts worked out, the innermost first. `notes` gets what the reader has to know about them. */
export function workedOut (engine: ComputeEngine, tree: Tree, notes: Set<string>): Tree {
    if (!Array.isArray(tree)) return tree;

    const head = headOf(tree)!;
    const worked = [head, ...partsOf(tree).map(part => workedOut(engine, part, notes))] as Tree;

    return WORKERS[head]?.(engine, worked, notes) ?? worked;
}

/** The last digit of a decimal with more digits than the engine knows is made up, and so is its remainder. */
function withKnownDigits (engine: ComputeEngine, tree: Tree): Tree {
    for (const part of partsOf(tree)) {
        const value = engine.box(part).evaluate();

        if (isDecimal(value) && sizeOf(value) >= 10 ** (PRECISION - 1)) {
            refuse(`Of a decimal this large only ${PRECISION} digits are known. Use whole numbers and fractions: (21/20)^2000, not 1.05^2000.`);
        }
    }

    return tree;
}
