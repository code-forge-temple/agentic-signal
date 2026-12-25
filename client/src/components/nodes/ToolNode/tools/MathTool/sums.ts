/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {ComputeEngine, Expression} from "@cortex-js/compute-engine";
import {endlessTotal} from "./endlessSums";
import {headOf, nameOf, partsOf, type Tree} from "./mathFunctions";
import {compiled, ESTIMATE_NOTE, estimated, inTime, NotSolved, sizeOf, treeOf} from "./numbers";
import {refuse} from "./tokens";

const MOST_EXACT_TERMS = 1000;

// A term that grows by more from a hair beside a whole number to a tenth of a hair has no value there. ln(k) at 0 grows the least, by 3%.
const MOST_GROWN = 1.001;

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

    if (first === -Infinity) return sumFromMinusInfinity(engine, tree, last, notes);

    if (Number.isFinite(last - first)) return hasWholeTerms(engine, term, nameOf(counter)!, [first, first + 1, last]) ? tree : treeOf(engine.box(tree).N());

    // Up to `n` it isn't endless, only without a formula.
    if (last !== Infinity) throw new NotSolved();

    return endlessSum(engine, tree, first, notes);
}

/** Counted the other way round, f(-k) from -last on. When it's endless both ways, that and the other half. */
function sumFromMinusInfinity (engine: ComputeEngine, tree: Tree, last: number, notes: Set<string>): Tree {
    if (Number.isNaN(last)) throw new NotSolved();

    const [term, limits] = partsOf(tree);
    const [counter] = partsOf(limits);
    const turned = treeOf(engine.box(term).subs({[nameOf(counter)!]: engine.box(["Negate", counter])}));
    const upFrom = (first: number, f: Tree) => workedSum(engine, [headOf(tree)!, f, ["Limits", counter, first, "PositiveInfinity"]] as Tree, notes);

    if (last !== Infinity) return upFrom(-last, turned);

    return [headOf(tree) === "Sum" ? "Add" : "Multiply", upFrom(0, term), upFrom(1, turned)];
}

function endlessSum (engine: ComputeEngine, tree: Tree, first: number, notes: Set<string>): Tree {
    const value = inTime(engine, () => engine.box(tree).evaluate());

    if (value && !value.has(["Sum", "Product"])) return treeOf(value);

    const [term, limits] = partsOf(tree);
    const counter = nameOf(partsOf(limits)[0])!;
    const hasNumbers = Number.isFinite(first) && engine.box(term).unknowns.every(name => name === counter);
    const termAt = hasNumbers ? compiled(engine, term, counter) : undefined;
    const total = termAt && endlessTotal({termAt, exactTermAt: at => exactTerm(engine, term, counter, at), from: first, isSum: headOf(tree) === "Sum"});

    if (total === undefined) throw new NotSolved();

    if (Number.isNaN(total)) return "NaN";

    notes.add(ESTIMATE_NOTE);

    return estimated(total);
}

/**
 * The term, looked at a hair beside its whole number: at the number itself the engine would write out (1 + 1/k)^(k^2) as a
 * fraction, with millions of digits. NaN when it has no value there, 1/0. Infinity for one that isn't an ordinary number:
 * 200!, a complex one, or one too large for the engine too.
 */
function exactTerm (engine: ComputeEngine, term: Tree, counter: string, at: number): number {
    const termAt = (place: Expression) => engine.box(term).subs({[counter]: place}).N();
    const beside = (hair: string) => termAt(engine.box(["Add", at, {num: hair}]).N());

    try {
        const [value, closer] = [beside("1e-30"), beside("1e-31")];

        if (sizeOf(closer.div(value).N()) > MOST_GROWN) return NaN;

        // (-2)^k is a real number only at a whole one.
        const told = value.isFinite && value.im === 0 ? value : termAt(engine.number(at));

        return told.isFinite && told.im === 0 ? told.re : Infinity;
    } catch {
        return Infinity;
    }
}

/** Whole numbers are added up exactly also when they are many: a remainder or a difference needs every digit. */
const hasWholeTerms = (engine: ComputeEngine, term: Tree, counter: string, tried: number[]) => tried.every(at => engine.box(term).subs({[counter]: at}).evaluate().isInteger);
