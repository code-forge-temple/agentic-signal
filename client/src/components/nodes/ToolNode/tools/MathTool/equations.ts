/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {isFunction, type ComputeEngine, type Expression} from "@cortex-js/compute-engine";
import {complexNote, leftOutNote} from "./leftOut";
import {headOf, isList, nameOf, namesIn, partsOf, ROUND_TO_DECIMALS, wholeNumber, withFractions, type Tree} from "./mathFunctions";
import {agree, compiled, inTime, isDecimal, isFiniteNumber, NotSolved, sampleValues, sizeOf, treeOf, withoutWrongDigits} from "./numbers";
import {readableSolutions} from "./readableSolutions";
import {searchedRoots} from "./search";

const REFINEMENTS = 3;
const TOLERANCE = 1e-8;
const MOST_WITH_COMPLEX = 4;
const HIGH_POWER = 12;
const MOST_CANDIDATES = 60;
const MOST_SEARCHED = 10;
const STEPPED = ["Mod", "Floor", "Ceil", "GCD", "LCM", ROUND_TO_DECIMALS];
const MAY_BE_MORE = "There may be other solutions.";
const SEARCHED = "There is no formula for this equation: these are the real solutions a search found, nearest to 0 first. There may be others.";

/** The solutions, each tried in the equation. Adds to `notes` when they may not be all. */
export function solvedEquation (engine: ComputeEngine, tree: Tree, notes: Set<string>): Tree {
    const [equation, unknown] = partsOf(tree);

    if (isList(equation)) return solvedSystem(engine, tree);

    let hasNone = false;

    for (const solve of waysToSolve(engine, tree, nameOf(unknown)!, notes)) {
        const solutions = solve();

        if (solutions?.length) return ["List", ...solutions.map(treeOf)] as Tree;

        // None is an answer too, unless another way finds one.
        hasNone ||= solutions !== undefined;
    }

    if (!hasNone) throw new NotSolved();

    return ["List"];
}

type Way = () => Expression[] | undefined;

/** The ways to solve the equation, the one that suits it best first. */
function waysToSolve (engine: ComputeEngine, tree: Tree, name: string, notes: Set<string>): Way[] {
    const [equation] = partsOf(tree);
    const isFormula = namesIn(equation).some(written => written !== name);
    const noted = (solutions: Expression[] | undefined, note: string | undefined) => {
        if (solutions?.length && note) notes.add(note);

        return solutions;
    };
    const complete = (way: Way) => () => {
        const solutions = way();

        return noted(solutions, solutions && leftOutNote(engine, equation, name, solutions));
    };
    const byHand = complete(() => rightByHand(engine, equation, name));
    const byEngine = complete(() => rightByEngine(engine, tree, name, notes));
    const bySearch = () => rightBySearch(engine, equation, name, notes);

    // Of mod(x, 7) + x = 3 the engine gives one of two solutions, and of floor(x) = x one of endless many.
    if (isStepped(equation, name)) return [byHand, ...(isFormula ? [] : [bySearch]), () => noted(byEngine(), MAY_BE_MORE)];

    // The engine gives up on many a formula, after seconds, but knows better what to do with numbers: 3 for 2^x = 8.
    if (isFormula) return [byHand, byEngine];

    // The rate of a 10-year loan is a root of the 120th degree: the engine takes seconds, and has nothing readable to say.
    return hasHighPower(equation, name) ? [byHand, bySearch, byEngine] : [byEngine, byHand, bySearch];
}

/** Whether the unknown is in a function that jumps, and has the same value for many numbers. */
const isStepped = (tree: Tree, name: string): boolean => (
    (STEPPED.includes(headOf(tree) ?? "") && namesIn(tree).includes(name)) || partsOf(tree).some(part => isStepped(part, name))
);

function hasHighPower (tree: Tree, name: string): boolean {
    const [base, exponent] = partsOf(tree);
    const power = headOf(tree) === "Power" ? wholeNumber(headOf(exponent) === "Negate" ? partsOf(exponent)[0] : exponent) : undefined;

    return (power !== undefined && power >= HIGH_POWER && namesIn(base).includes(name)) || partsOf(tree).some(part => hasHighPower(part, name));
}

/** Empty when the equation has no solution; undefined when none was found, or none that is right. */
function rightByEngine (engine: ComputeEngine, tree: Tree, name: string, notes: Set<string>): Expression[] | undefined {
    const [equation] = partsOf(tree);
    const all = engineSolutions(engine, tree, name);
    const found = all && withoutManyComplex(all, notes).map(solution => refined(engine, equation, name, solution));
    const right = found?.filter(solution => solves(engine, [equation], {[name]: solution}));

    return right?.length || found?.length === 0 ? right : undefined;
}

/** Of the 10 solutions of (1 + r)^10 = 2 there are 8 complex: too many to read, and seldom asked for. */
function withoutManyComplex (solutions: Expression[], notes: Set<string>): Expression[] {
    const real = solutions.filter(solution => solution.N().im === 0);

    if (solutions.length <= MOST_WITH_COMPLEX || real.length === 0 || real.length === solutions.length) return solutions;

    notes.add(complexNote(`other ${solutions.length - real.length}`));

    return real;
}

function rightByHand (engine: ComputeEngine, equation: Tree, name: string): Expression[] | undefined {
    return [isolated(equation, name), linearSolution(engine, equation, name)]
        .map(solutions => solutions?.map(solution => engine.box(solution).simplify()).filter(solution => solves(engine, [equation], {[name]: solution})))
        .map(solutions => solutions?.filter((solution, index) => solutions.findIndex(other => String(other) === String(solution)) === index))
        .find(solutions => solutions?.length);
}

function rightBySearch (engine: ComputeEngine, equation: Tree, name: string, notes: Set<string>): Expression[] | undefined {
    const [leftAt, rightAt] = partsOf(equation).map(side => compiled(engine, side, name));
    const right: Expression[] = [];

    for (const candidate of leftAt && rightAt ? searchedRoots(at => [leftAt(at), rightAt(at)]).slice(0, MOST_CANDIDATES) : []) {
        const root = refined(engine, equation, name, engine.number(candidate));

        if (isCrossing(engine, equation, name, root)) right.push(root);

        if (right.length === MOST_SEARCHED) break;
    }

    if (right.length === 0) return undefined;

    notes.add(SEARCHED);

    return right;
}

/**
 * Whether the sides are equal at the root, or change places right around it. With 16 digits tan(x) = x seems to hold for
 * any small x; with 40 it doesn't.
 */
function isCrossing (engine: ComputeEngine, equation: Tree, name: string, root: Expression): boolean {
    const difference = differenceOf(engine, equation);
    const valueAt = (factor: string) => difference.subs({[name]: engine.box(["Multiply", root, {num: factor}])}).N();
    const [before, at, after] = ["0.999999999", "1", "1.000000001"].map(valueAt);
    // Of (x^2 - 4)/(x - 2) = 4 the root comes out as 2.000…01, where the left side still has a value.
    const atRoundRoot = difference.subs({[name]: withoutWrongDigits(engine, root)}).N();

    if (!isFiniteNumber(at) || !isFiniteNumber(atRoundRoot)) return false;

    return sizeOf(at) === 0 || (before.re * after.re < 0 && sizeOf(at) < Math.min(sizeOf(before), sizeOf(after)));
}

function solvedSystem (engine: ComputeEngine, tree: Tree): Tree {
    const [equations, unknowns] = partsOf(tree);
    // With decimals the engine solves it with some 16 digits, with fractions exactly.
    const value = engine.box(withFractions(tree)).evaluate();

    if (value.has("Solve")) throw new NotSolved();

    const names = partsOf(unknowns).map(unknown => nameOf(unknown)!);
    const isRight = (solution: Expression) => (
        !isFunction(solution) || solves(engine, partsOf(equations), Object.fromEntries(names.map((name, index) => [name, solution.ops[index]])))
    );

    if (isFunction(value) && !value.ops.every(isRight)) throw new NotSolved();

    return treeOf(value);
}

/** What the engine finds; undefined when it can't solve the equation. In a formula it finds more for an unknown named `x`. */
function engineSolutions (engine: ComputeEngine, tree: Tree, name: string): Expression[] | undefined {
    const names = namesIn(tree);
    const isFormula = names.some(written => written !== name);
    const value = [tree, ...(isFormula && !names.includes("x") ? [renamed(tree, name, "x")] : [])]
        .map(asked => inTime(engine, () => engine.box(asked).evaluate()))
        .find(solved => solved && !solved.has("Solve") && solved.errors.length === 0);

    return value && isFunction(value) ? value.ops.flatMap(solution => readableSolutions(engine, solution)) : undefined;
}

function renamed (tree: Tree, from: string, to: string): Tree {
    if (nameOf(tree) === from) return {sym: to};

    return Array.isArray(tree) ? [headOf(tree), ...partsOf(tree).map(part => renamed(part, from, to))] as Tree : tree;
}

/** A root of a polynomial comes with some 16 digits, the last ones wrong: Newton's method gives the others. */
function refined (engine: ComputeEngine, equation: Tree, name: string, solution: Expression): Expression {
    if (!isDecimal(solution)) return solution;

    const difference = differenceOf(engine, equation);
    const slope = engine.box(["D", difference, {sym: name}]).evaluate();
    let root = solution;

    for (let step = 0; step < REFINEMENTS; step++) {
        root = engine.box(["Subtract", root, ["Divide", difference.subs({[name]: root}), slope.subs({[name]: root})]]).N();
    }

    return agree(root, solution, TOLERANCE) ? root : withoutWrongDigits(engine, solution);
}

const differenceOf = (engine: ComputeEngine, equation: Tree) => engine.box(["Subtract", ...partsOf(equation)] as Tree);

/** Whether both sides have a value with the solution, and the same. Other names in it get numbers: of either sign, as sqrt(x) = a needs a positive one. */
function solves (engine: ComputeEngine, equations: Tree[], solution: Record<string, Expression>): boolean {
    const sides = equations.map(equation => partsOf(equation).map(side => engine.box(side)));
    const names = [...new Set([...sides.flat(), ...Object.values(solution)].flatMap(side => side.unknowns))].filter(name => !(name in solution));
    // As decimals the 9 of mod(9, 3) can come out as 8.999…, which leaves almost 3.
    const hasSteps = equations.some(equation => Object.keys(solution).some(name => isStepped(equation, name)));
    const worked = (value: Expression) => (hasSteps ? value.evaluate() : value.N());

    const holdsFor = (sign: number, shift: number, whole: number) => {
        const values = Object.fromEntries(Object.entries(sampleValues(names, shift)).map(([name, value]) => [name, /^[nc]_\d+$/.test(name) ? whole : sign * value]));
        const tried = Object.fromEntries(Object.entries(solution).map(([name, value]) => [name, worked(value.subs(values))]));

        return Object.values(tried).every(value => isFiniteNumber(value.N())) && sides.every(([left, right]) => {
            const [one, other] = [left, right].map(side => worked(side.subs(values).subs(tried)).N());

            return agree(one, other, TOLERANCE) || sizeOf(engine.box(["Subtract", one, other]).N()) < TOLERANCE;
        });
    };

    // The n_1 of a solution stands for any whole number: (7 * n_1 + 3)^2 solves mod(sqrt(x), 7) = 3 only when it isn't negative.
    const wholes = names.some(name => name.startsWith("n_")) ? [2, -3] : [2];

    return [[1, 0], [-1, 0], [1, 3], [-1, 3]].some(([sign, shift]) => wholes.every(whole => holdsFor(sign, shift, whole)));
}

type Undone = (other: Tree, rest: Tree, at: number) => Tree[] | undefined;

const ANY_WHOLE_NUMBER = "n_1";

/** What each operation around the unknown leaves on the other side once undone. `at`: which of its two values holds the unknown. */
const UNDO: Record<string, Undone> = {
    Add: (other, rest) => [["Subtract", other, rest]],
    Subtract: (other, rest, at) => [at === 0 ? ["Add", other, rest] : ["Subtract", rest, other]],
    Multiply: (other, rest) => [["Divide", other, rest]],
    Divide: (other, rest, at) => [at === 0 ? ["Multiply", other, rest] : ["Divide", rest, other]],
    Negate: other => [["Negate", other]],
    Mod: (other, rest, at) => {
        // Of mod(mod(x, 10), 7) = 3 one whole number would depend on the other.
        if (at === 1 || namesIn(other).includes(ANY_WHOLE_NUMBER)) return undefined;

        return [["Add", other, ["Multiply", rest, {sym: ANY_WHOLE_NUMBER}]]];
    },
    Sqrt: other => [["Power", other, 2]],
    Exp: other => [["Ln", other]],
    Ln: other => [["Exp", other]],
    Power: (other, rest, at) => {
        if (at === 1) return [["Divide", ["Ln", other], ["Ln", rest]]];

        const root: Tree = ["Power", other, ["Divide", 1, rest]];

        return isEvenPower(rest) ? [root, ["Negate", root]] : [root];
    },
};

/** Whether x and -x have the same power: x^2, x^(2/3), x^0.4, but not x^(1/2). */
function isEvenPower (exponent: Tree): boolean {
    if (headOf(exponent) === "Negate") return isEvenPower(partsOf(exponent)[0]);

    const [above, below] = headOf(exponent) === "Divide" ? partsOf(exponent).map(wholeNumber) : fractionOf(exponent);

    if (!above || !below) return false;

    const twos = (value: number): number => (value % 2 === 0 ? 1 + twos(value / 2) : 0);

    return twos(above) > twos(below);
}

/** 0.4 as 4 and 10. */
function fractionOf (tree: Tree): (number | undefined)[] {
    const [, whole = "", decimals = ""] = /^(\d*)\.?(\d*)$/.exec(typeof tree === "object" && "num" in tree ? tree.num : "") ?? [];

    return [Number(whole + decimals), 10 ** decimals.length];
}

/** For an unknown that is written once: the operations around it undone one by one, as by hand. */
function isolated (equation: Tree, name: string): Tree[] | undefined {
    if (namesIn(equation).filter(written => written === name).length !== 1) return undefined;

    const sides = partsOf(equation);
    const at = sides.findIndex(side => namesIn(side).includes(name));

    return undone(sides[at], sides[1 - at], name);
}

function undone (side: Tree, other: Tree, name: string): Tree[] | undefined {
    if (nameOf(side) === name) return [other];

    const values = partsOf(side);
    const at = values.findIndex(value => namesIn(value).includes(name));
    const others = UNDO[headOf(side)!]?.(other, values[1 - at], at);

    return others?.flatMap(next => undone(values[at], next, name) ?? []);
}

/** For an equation such as A = P + P * r * t, with the unknown P written more than once, but only added and multiplied. */
function linearSolution (engine: ComputeEngine, equation: Tree, name: string): Tree[] | undefined {
    const difference = differenceOf(engine, equation);
    const slope = engine.box(["D", difference, {sym: name}]).evaluate().simplify();

    // The derivative of mod(x, 7) is 1, though it isn't x plus a number.
    if (isStepped(equation, name) || slope.has(name) || slope.is(0)) return undefined;

    return [["Divide", ["Negate", treeOf(difference.subs({[name]: 0}))], treeOf(slope)]];
}
