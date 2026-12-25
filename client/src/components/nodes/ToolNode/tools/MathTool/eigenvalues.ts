/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {isFunction, type ComputeEngine, type Expression} from "@cortex-js/compute-engine";
import {partsOf, withFractions, type Tree} from "./mathFunctions";
import {isDecimal, isFiniteNumber, NotSolved, sampleValues, sizeOf, treeOf, withoutWrongDigits} from "./numbers";

// Working out the polynomial of a larger matrix takes too long.
const MOST_ROWS = 10;
const UNCHECKED_NOTE = `The eigenvalues of a matrix with over ${MOST_ROWS} rows are not checked: any that are nearly equal may be less exact than shown.`;
const REFINEMENTS = 8;

// What rounding leaves of a 0, with the 40 digits the engine computes with.
const NOTHING = 1e-25;
const SAME = 1e-20;

/** The eigenvalues, each as often as it counts. The engine finds decimal ones with 16 digits, of which 4 are right for one that counts four times. */
export function checkedEigenvalues (engine: ComputeEngine, tree: Tree, notes: Set<string>): Tree {
    const value = engine.box(tree).evaluate();

    if (value.errors.length) return tree;

    // With cos(1) in the matrix it has them only as decimals.
    const found = [value, value.N()].map(listed).find(roots => roots !== undefined);

    if (!found) throw new NotSolved();

    const isExact = !found.some(isDecimal);

    if (found.length > MOST_ROWS) {
        if (!isExact) notes.add(UNCHECKED_NOTE);

        return listOf(found.map(root => withoutWrongDigits(engine, root)));
    }

    const matrix = engine.box(partsOf(tree)[0]).evaluate();
    // As fractions: an ordinary 1.37 is right to 16 digits only.
    const values = Object.fromEntries(Object.entries(sampleValues(matrix.unknowns)).map(([name, value]) => [name, engine.box(withFractions({num: String(value)}))]));
    const coefficients = characteristicPolynomial(engine, matrix.subs(values), found.length);
    const roots = isExact ? found : refinedRoots(engine, coefficients, found);

    if (!areAllRoots(coefficients, roots.map(root => root.subs(values).N()))) throw new NotSolved();

    return listOf(roots);
}

const listed = (value: Expression) => (isFunction(value) && value.operator === "List" ? [...value.ops] : undefined);

const listOf = (values: Expression[]) => ["List", ...values.map(treeOf)] as Tree;

/** Its coefficients, the highest power first (Faddeev-LeVerrier). The engine's own function takes 43 seconds for a matrix of 8 rows. */
function characteristicPolynomial (engine: ComputeEngine, matrix: Expression, size: number): Expression[] {
    const isRational = isFunction(matrix) && matrix.ops.every(row => isFunction(row) && row.ops.every(entry => entry.isRational));
    // Exact ones other than fractions, as sqrt(2), would grow into ever longer formulas.
    const rows = isRational ? matrix : matrix.N();
    const coefficients: Expression[] = [engine.One];
    let product = rows;

    for (let k = 1; k <= size; k++) {
        if (k > 1) product = engine.box(["MatrixMultiply", rows, ["Add", product, ["Multiply", coefficients[k - 1], ["IdentityMatrix", size]]]]).evaluate();

        coefficients.push(engine.box(["Divide", ["Negate", ["Trace", product]], k]).evaluate());
    }

    return coefficients;
}

function refinedRoots (engine: ComputeEngine, coefficients: Expression[], found: Expression[]): Expression[] {
    const simple = withoutRepeatedRoots(engine, coefficients).map(coefficient => coefficient.N());
    const distinct: Expression[] = [];

    for (const start of found) {
        const root = refinedRoot(simple, start.N());

        if (!distinct.some(other => isSame(root, other))) distinct.push(root);
    }

    return distinct.flatMap(root => Array<Expression>(timesRoot(coefficients, root)).fill(root));
}

/** The polynomial with the same roots, but each only once: Newton's method can't find a repeated one exactly. */
function withoutRepeatedRoots (engine: ComputeEngine, coefficients: Expression[]): Expression[] {
    // Only of fractions can the engine tell which factors they have in common.
    if (coefficients.some(isDecimal)) return coefficients;

    const x = {sym: "x"};
    const powers = coefficients.map((coefficient, index) => engine.box(["Multiply", coefficient, ["Power", x, coefficients.length - 1 - index]]));
    const polynomial = engine.box(["Add", ...powers]).evaluate();
    const repeated = engine.box(["PolynomialGCD", polynomial, engine.box(["D", polynomial, x]).evaluate(), x]).evaluate();
    const simple = engine.box(["PolynomialQuotient", polynomial, repeated, x]).evaluate();
    const list = engine.box(["CoefficientList", simple, x]).evaluate();

    return isFunction(list) ? [...list.ops] : coefficients;
}

/** Newton's method. */
function refinedRoot (coefficients: Expression[], start: Expression): Expression {
    let root = start;

    for (let step = 0; step < REFINEMENTS; step++) {
        const {quotient, remainder} = dividedBy(coefficients, root);
        const slope = dividedBy(quotient, root).remainder;
        const next = root.sub(remainder.div(slope)).N();

        if (!isFiniteNumber(next)) break;

        root = next;
    }

    return root;
}

const areAllRoots = (coefficients: Expression[], roots: Expression[]) => (
    roots.length === coefficients.length - 1 && roots.every(root => timesRoot(coefficients, root) === roots.filter(other => isSame(root, other)).length)
);

const isSame = (one: Expression, other: Expression) => sizeOf(one.sub(other).N()) <= SAME * Math.max(1, sizeOf(one));

function timesRoot (coefficients: Expression[], root: Expression): number {
    if (coefficients.length < 2) return 0;

    const {quotient, remainder} = dividedBy(coefficients, root);
    const size = coefficients.reduce((sum, coefficient) => sum * sizeOf(root) + sizeOf(coefficient.N()), 0);

    return sizeOf(remainder) <= NOTHING * size ? 1 + timesRoot(quotient, root) : 0;
}

/** The polynomial divided by (x - at). The remainder is its value there. */
function dividedBy (coefficients: Expression[], at: Expression): {quotient: Expression[]; remainder: Expression} {
    const [first, ...others] = coefficients.map(coefficient => coefficient.N());
    const row = [first];

    for (const coefficient of others) row.push(row[row.length - 1].mul(at).add(coefficient).N());

    return {quotient: row.slice(0, -1), remainder: row[row.length - 1]};
}
