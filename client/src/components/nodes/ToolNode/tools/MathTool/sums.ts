/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {ComputeEngine} from "@cortex-js/compute-engine";
import {endlessTotal} from "./endlessSums";
import {headOf, nameOf, partsOf, type Tree} from "./mathFunctions";
import {compiled, ESTIMATE_NOTE, estimated, inTime, NotSolved, treeOf} from "./numbers";
import {refuse} from "./tokens";

const MOST_EXACT_TERMS = 1000;

/**
 * A sum or product worked out, when the engine shouldn't do it by itself. It adds up exactly, term by term: 5000 fractions
 * take it 35 seconds. Where it knows a formula, n * (n + 1)/2, that is used, also for a sum up to `n`; otherwise a long sum
 * of fractions is added up in decimals. An endless one without a formula is estimated.
 */
export function workedSum (engine: ComputeEngine, tree: Tree, notes: Set<string>): Tree {
    const [term, limits] = partsOf(tree);

    if (headOf(limits) !== "Limits") return tree;

    const [counter, from, to] = partsOf(limits);
    const [first, last] = [from, to].map(bound => engine.box(bound).N().re);

    // The engine would move a bound of 0.5 to a whole number.
    if ([first, last].some(bound => Number.isFinite(bound) && !Number.isInteger(bound))) refuse("A sum or product runs between whole numbers: sum(k, k, 1, 10).");

    if (last - first <= MOST_EXACT_TERMS) return tree;

    const formula = engine.box(tree).simplify();

    if (!formula.has(["Sum", "Product"])) return treeOf(formula);

    if (Number.isFinite(last - first)) return hasWholeTerms(engine, term, nameOf(counter)!, [first, first + 1, last]) ? tree : treeOf(engine.box(tree).N());

    // Up to `n` it isn't endless, only without a formula.
    if (last !== Infinity) throw new NotSolved();

    return endlessSum(engine, tree, first, notes);
}

function endlessSum (engine: ComputeEngine, tree: Tree, first: number, notes: Set<string>): Tree {
    const value = inTime(engine, () => engine.box(tree).evaluate());

    if (value && !value.has(["Sum", "Product"])) return treeOf(value);

    const [term, limits] = partsOf(tree);
    const termAt = compiled(engine, term, nameOf(partsOf(limits)[0])!);
    const total = termAt && endlessTotal(termAt, first, headOf(tree) === "Sum");

    if (total === undefined) throw new NotSolved();

    notes.add(ESTIMATE_NOTE);

    return estimated(total);
}

/** Whole numbers are added up exactly also when they are many: a remainder or a difference needs every digit. */
const hasWholeTerms = (engine: ComputeEngine, term: Tree, counter: string, tried: number[]) => tried.every(at => engine.box(term).subs({[counter]: at}).evaluate().isInteger);
