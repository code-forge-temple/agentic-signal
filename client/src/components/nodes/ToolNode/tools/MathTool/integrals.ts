/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {ComputeEngine, Expression} from "@cortex-js/compute-engine";
import {headOf, nameOf, partsOf, type Tree} from "./mathFunctions";
import {agree, compiled, ESTIMATE_NOTE, estimated, inTime, isFiniteNumber, NotSolved, sampleValues, treeOf} from "./numbers";
import {integralBetween, isSettled, type Added} from "./quadrature";

const TOLERANCE = 1e-6;

// A corner in the function, as in abs(x - 1), keeps the steps from settling, but not from coming close.
const ROUGH = 1e-3;
const UNCHECKED_NOTE = "The value of this integral could not be checked.";
const ENDLESS_NOTE = "This integral has an endless bound, and its value could not be checked.";

/** An integral worked out and checked, as the engine gets some wrong: by its derivative, or by adding up between its bounds. */
export function checkedIntegral (engine: ComputeEngine, tree: Tree, notes: Set<string>): Tree {
    const [written, variable] = partsOf(tree);
    // Worked out first: of (x * x)^-2 as it's written the engine gives a wrong integral.
    const integrand = engine.box(written).evaluate();
    const value = inTime(engine, () => engine.box(["Integrate", treeOf(integrand), variable] as Tree).evaluate());
    const exact = value?.has("Integrate") ? undefined : value;

    if (exact?.errors.length) return tree;

    if (headOf(variable) === "Limits") {
        const tried = triedBetween(engine, integrand, partsOf(variable));

        if (!exact) return estimateOf(tried, notes);

        confirm(exact, tried, notes);

        return treeOf(exact);
    }

    if (!exact || !derivesTo(engine, exact, nameOf(variable)!, integrand)) throw new NotSolved();

    return treeOf(exact);
}

function derivesTo (engine: ComputeEngine, integral: Expression, name: string, integrand: Expression): boolean {
    const derivative = engine.box(["D", integral, {sym: name}]).evaluate();
    const names = [...new Set([name, ...integral.unknowns, ...integrand.unknowns])];
    const same = [0, 1, 2, 3, 4].map((shift) => {
        const values = sampleValues(names, shift);

        return agree(derivative.subs(values).N(), integrand.subs(values).N(), TOLERANCE);
    });

    return same.includes(true) && !same.includes(false);
}

type Tried = {
    added?: Added;
    /** The numbers that the other names in the integral got. */
    values: Record<string, number>;
    isEndless: boolean;
};

function triedBetween (engine: ComputeEngine, integrand: Expression, [variable, from, to]: Tree[]): Tried {
    const name = nameOf(variable)!;
    const bounds = [from, to].map(bound => engine.box(bound));
    const values = sampleValues([...new Set([integrand, ...bounds].flatMap(part => part.unknowns))].filter(other => other !== name));
    const [start, end] = bounds.map(bound => bound.subs(values).N().re);
    const valueAt = compiled(engine, treeOf(integrand.subs(values)), name);

    return {added: valueAt && integralBetween(valueAt, start, end), values, isEndless: !Number.isFinite(end - start)};
}

/** For an integral without a formula. */
function estimateOf ({added, values}: Tried, notes: Set<string>): Tree {
    if (!added || !isSettled(added) || Object.keys(values).length > 0) throw new NotSolved();

    notes.add(ESTIMATE_NOTE);

    return estimated(Math.abs(added.value) < TOLERANCE * added.size ? 0 : added.value);
}

function confirm (exact: Expression, {added, values, isEndless}: Tried, notes: Set<string>): void {
    const value = exact.subs(values).N();

    if (added && added.change <= ROUGH * added.size) {
        if (!comesTo(added, value)) throw new NotSolved();
    } else if (isFiniteNumber(value)) {
        if (!isEndless && Object.keys(values).length === 0) throw new NotSolved();

        notes.add(isEndless ? ENDLESS_NOTE : UNCHECKED_NOTE);
    }
}

const comesTo = ({value, size, change}: Added, exact: Expression) => Math.hypot(exact.re - value, exact.im) <= Math.max(TOLERANCE * size, 10 * change);
