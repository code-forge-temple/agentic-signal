/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/
import type {MathJsonExpression} from "@cortex-js/compute-engine";
import {refuse} from "./tokens";

/** A calculation as the engine takes it (MathJSON): `["Multiply", {num: "2"}, {sym: "x"}]`. The variables are `sym`s. */
export type Tree = MathJsonExpression;

/** Rounds to decimals; `compute` declares it, as the engine's own Round(x, 2) gives the nearest multiple of 2. */
export const ROUND_TO_DECIMALS = "RoundToDecimals";

export type MathFunction = {
    takes: [least: number, most: number];
    tree: (values: Tree[]) => Tree;
    /** The values that name the unknown, as the x of solve(x^2 = 4, x). */
    unknowns?: (values: Tree[]) => Tree[];
};

const MAX_DERIVATIVE = 20;

const plain = (head: string, least = 1, most = least): MathFunction => ({takes: [least, most], tree: values => [head, ...values] as Tree});

/** The engine takes the root of a matrix number by number, which isn't the root of the matrix. */
const ofNumbers = (head: string, least = 1, most = least): MathFunction => ({
    takes: [least, most],
    tree: values => (values.some(isMatrix) ? refuse("Roots, powers, logarithms and angles of a matrix are not supported.") : [head, ...values] as Tree),
});

/** Takes its values one by one or as a list: max(1, 5) and max([1, 5]). */
const ofList = (head: string): MathFunction => ({
    takes: [1, Infinity],
    tree: (values) => {
        if (values.length === 1) return [head, values[0]] as Tree;

        if (values.some(isList)) refuse("Give one list, or only numbers: max([1, 5, 9]) or max(1, 5, 9).");

        return [head, ["List", ...values]] as Tree;
    },
});

/** The engine works these out with some 16 digits when the matrix has decimals, but exactly when it has fractions. */
const ofMatrix = (head: string): MathFunction => ({takes: [1, 1], tree: ([matrix]) => [head, withFractions(matrix)] as Tree});

/** f, its unknown, and the bounds between which it runs. */
const between = (head: string): MathFunction => ({
    takes: [4, 4],
    tree: ([f, unknown, from, to]) => [head, f, ["Limits", unknown, from, to]] as Tree,
    unknowns: ([, unknown]) => [unknown],
});

export const MATH_FUNCTIONS = new Map<string, MathFunction>(Object.entries({
    sqrt: ofNumbers("Sqrt"),
    cbrt: {takes: [1, 1], tree: ([value]) => ofNumbers("Root").tree([value, {num: "3"}])},
    root: ofNumbers("Root", 2),
    abs: plain("Abs"),
    exp: ofNumbers("Exp"),
    ln: ofNumbers("Ln"),
    log: ofNumbers("Log", 1, 2),
    log10: {takes: [1, 1], tree: ([value]) => ofNumbers("Log").tree([value, {num: "10"}])},
    log2: {takes: [1, 1], tree: ([value]) => ofNumbers("Log").tree([value, {num: "2"}])},
    sin: ofNumbers("Sin"),
    cos: ofNumbers("Cos"),
    tan: ofNumbers("Tan"),
    arcsin: ofNumbers("Arcsin"),
    arccos: ofNumbers("Arccos"),
    arctan: ofNumbers("Arctan"),
    asin: ofNumbers("Arcsin"),
    acos: ofNumbers("Arccos"),
    atan: ofNumbers("Arctan"),
    sinh: ofNumbers("Sinh"),
    cosh: ofNumbers("Cosh"),
    tanh: ofNumbers("Tanh"),
    round: plain(ROUND_TO_DECIMALS, 1, 2),
    floor: plain("Floor"),
    ceil: plain("Ceil"),
    min: ofList("Min"),
    max: ofList("Max"),
    mod: plain("Mod", 2),
    gcd: plain("GCD", 2, Infinity),
    lcm: plain("LCM", 2, Infinity),
    factorial: plain("Factorial"),
    binomial: plain("Binomial", 2),
    mean: ofList("Mean"),
    median: ofList("Median"),
    variance: ofList("Variance"),
    standardDeviation: ofList("StandardDeviation"),
    det: ofMatrix("Determinant"),
    inverse: ofMatrix("Inverse"),
    transpose: plain("Transpose"),
    eigenvalues: ofMatrix("Eigenvalues"),
    simplify: plain("Simplify"),
    factor: plain("Factor"),
    expand: plain("Expand"),
    D: {takes: [2, 3], tree: derivative, unknowns: ([, unknown]) => [unknown]},
    integrate: {takes: [2, 4], tree: integral, unknowns: ([, unknown]) => [unknown]},
    limit: {takes: [3, 3], tree: values => ["Limit", ...values] as Tree, unknowns: ([, unknown]) => [unknown]},
    sum: {
        takes: [1, 4],
        tree: values => (values.length === 1 ? ["Sum", ...values] as Tree : between("Sum").tree(exactly(values, 4, "sum(f, k, from, to), or sum(list)"))),
        unknowns: ([, ...unknown]) => unknown.slice(0, 1),
    },
    product: between("Product"),
    solve: {takes: [2, 2], tree: solution, unknowns: ([, unknown]) => (isList(unknown) ? partsOf(unknown) : [unknown])},
} satisfies Record<string, MathFunction>));

/** D(f, x, 3) is the third derivative: the engine wants the name repeated. */
function derivative ([f, unknown, order]: Tree[]): Tree {
    if (order === undefined) return ["D", f, unknown];

    const times = wholeNumber(order) ?? refuse("The order of a derivative has to be a number: D(f, x, 2). By two variables, it's D(D(f, x), y).");

    if (times < 1 || times > MAX_DERIVATIVE) refuse(`The order of a derivative has to be from 1 to ${MAX_DERIVATIVE}.`);

    return ["D", f, ...Array<Tree>(times).fill(unknown)];
}

function integral ([f, unknown, ...bounds]: Tree[]): Tree {
    if (bounds.length === 0) return ["Integrate", f, unknown];

    exactly(bounds, 2, "integrate(f, x), or integrate(f, x, from, to)");

    return ["Integrate", f, ["Limits", unknown, ...bounds]] as Tree;
}

/** An equation without an `=` is one with 0, as in solve(x^2 - 4, x). */
function solution ([equations, unknown]: Tree[]): Tree {
    // Of a system the engine lists only the solutions between 0 and 2 * pi.
    if (isList(equations) && namesInAngles(equations).length > 0) refuse("Equations with sin, cos or tan have endless solutions: solve them one at a time.");

    const equation = (tree: Tree): Tree => (headOf(tree) === "Equal" ? tree : ["Equal", tree, 0]);

    return ["Solve", isList(equations) ? ["List", ...partsOf(equations).map(equation)] : equation(equations), unknown] as Tree;
}

const namesInAngles = (tree: Tree): string[] => (["Sin", "Cos", "Tan"].includes(headOf(tree) ?? "") ? namesIn(tree) : partsOf(tree).flatMap(namesInAngles));

function exactly (values: Tree[], count: number, usage: string): Tree[] {
    return values.length === count ? values : refuse(`Write ${usage}.`);
}

export function wholeNumber (tree: Tree): number | undefined {
    const text = typeof tree === "object" && "num" in tree ? tree.num : "";

    return /^\d+$/.test(text) ? Number(text) : undefined;
}

/** 0.25 as 25/100, in every number of the tree. */
export function withFractions (tree: Tree): Tree {
    if (Array.isArray(tree)) return [headOf(tree), ...partsOf(tree).map(withFractions)] as Tree;

    const [, whole, decimals = "", power = "0"] = /^(\d*)\.?(\d*)(?:[eE]([+-]?\d+))?$/.exec(typeof tree === "object" && "num" in tree ? tree.num : "") ?? [];

    if (whole === undefined || (!decimals && power === "0")) return tree;

    return ["Multiply", {num: whole + decimals}, ["Power", 10, Number(power) - decimals.length]];
}

export const headOf = (tree: Tree): string | undefined => (Array.isArray(tree) ? tree[0] as string : undefined);

export const partsOf = (tree: Tree): Tree[] => (Array.isArray(tree) ? tree.slice(1) as Tree[] : []);

export const isList = (tree: Tree) => headOf(tree) === "List";

const MATRIX_IF_ONE_PART_IS = [
    "Add", "Subtract", "Multiply", "Divide", "Negate", "Power", "Inverse", "Transpose", "Abs", "Floor", "Ceil", "Mod", ROUND_TO_DECIMALS, "Simplify", "Expand",
    "Factor", "D", "Integrate",
];

export function isMatrix (tree: Tree): boolean {
    if (isList(tree)) return partsOf(tree).some(isList);

    return MATRIX_IF_ONE_PART_IS.includes(headOf(tree) ?? "") && partsOf(tree).some(isMatrix);
}

export const nameOf = (tree: Tree): string | undefined => (typeof tree === "object" && "sym" in tree ? tree.sym : undefined);

export const namesIn = (tree: Tree): string[] => [nameOf(tree) ?? [], partsOf(tree).map(namesIn)].flat(3) as string[];
