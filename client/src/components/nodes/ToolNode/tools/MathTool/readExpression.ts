/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/
import {headOf, isMatrix, MATH_FUNCTIONS, nameOf, namesIn, partsOf, wholeNumber, withFractions, type MathFunction, type Tree} from "./mathFunctions";
import {refuse, tokenize, type Token} from "./tokens";

type Reading = {
    tokens: Token[];
    at: number;
    inSolve: boolean;
};

const INFINITY = ["oo", "inf", "Inf", "infinity", "Infinity"];
const CONSTANTS = new Map<string, Tree>([
    ["pi", "Pi"], ["Pi", "Pi"], ["PI", "Pi"], ["e", "ExponentialE"], ["i", "ImaginaryUnit"], ...INFINITY.map((name): [string, Tree] => [name, "PositiveInfinity"]),
]);
const TWO_WAYS = "This can be read in two ways. Write every * and bracket: 1/2 * x or 1/(2 * x), x^2 * y or x^(2 * y).";
const LONGEST_JOINED_NAMES = 3;

// Marks an `i` or `e` that is a variable there, being what a call solves for, derives by and so on.
const VARIABLE = "'";

/**
 * Reads a calculation in our own small notation, and refuses whatever isn't clearly part of it with what to write
 * instead (a RefusedExpression). The engine has a text syntax too, but it's a programming language: it takes `2 m` for metres, `15%(240)` for a
 * remainder and `1/2(3+5)` for 1/16, all without an error.
 */
export function readExpression (expression: string): Tree {
    const reading: Reading = {tokens: tokenize(expression), at: 0, inSolve: false};
    const tree = readEquation(reading);

    if (next(reading).kind !== "end") refuse(`Unexpected "${next(reading).text}". Write every * and use one expression per call.`);

    return withConstants(tree);
}

const next = ({tokens, at}: Reading): Token => tokens[at];

function accept (reading: Reading, ...signs: string[]): string | undefined {
    const {kind, text} = next(reading);

    if (kind !== "sign" || !signs.includes(text)) return undefined;

    reading.at++;

    return text;
}

function expect (reading: Reading, sign: string): void {
    if (!accept(reading, sign)) refuse(`Expected "${sign}" ${next(reading).kind === "end" ? "at the end" : `before "${next(reading).text}"`}.`);
}

function readEquation (reading: Reading): Tree {
    const left = readSum(reading);

    if (!accept(reading, "=")) return left;

    if (!reading.inSolve) refuse("Write an equation as solve(x^2 = 4, x).");

    return ["Equal", left, readSum(reading)];
}

function readSum (reading: Reading): Tree {
    let sum = readProduct(reading);

    for (let sign = accept(reading, "+", "-"); sign; sign = accept(reading, "+", "-")) {
        sum = [sign === "+" ? "Add" : "Subtract", sum, readProduct(reading)];
    }

    return sum;
}

function readProduct (reading: Reading): Tree {
    let product = readFactors(reading).tree;

    for (let sign = accept(reading, "*", "/"); sign; sign = accept(reading, "*", "/")) {
        const {tree, several} = readFactors(reading);

        if (sign === "/" && several) refuse(TWO_WAYS);

        // The engine would divide number by number, though it multiplies matrices as matrices.
        if (sign === "/" && isMatrix(tree)) refuse("To divide by a matrix, write a * inverse(b).");

        product = [sign === "*" ? "Multiply" : "Divide", product, tree];
    }

    return product;
}

/** Factors that touch, with no `*` between them: 2x, 3sin(x), (x + 1)(x + 2). `several`: more than one. */
function readFactors (reading: Reading): {tree: Tree; several: boolean} {
    if (accept(reading, "+")) return readFactors(reading);

    if (accept(reading, "-")) {
        const {tree, several} = readFactors(reading);

        return {tree: ["Negate", tree], several};
    }

    let tree = readPower(reading);
    let several = false;

    while (touchesFactor(reading)) {
        tree = ["Multiply", tree, readPower(reading)];
        several = true;
    }

    return {tree, several};
}

function touchesFactor ({tokens, at}: Reading): boolean {
    const [previous, following] = [tokens[at - 1], tokens[at]];

    if (following.kind !== "name" && following.text !== "(") return false;

    // `x y` could be a name in two words, `5 mod 3` an operator we don't know.
    if (previous.kind === "name" || previous.text === "]") refuse("Write every *, as in x * y and 2 * (x + 1).");

    // x^2y: x^2 * y or x^(2 * y)?
    if (following.kind === "name" && previous.kind === "number" && isExponent(tokens, at - 1)) refuse(TWO_WAYS);

    return true;
}

const isExponent = (tokens: Token[], at: number): boolean => tokens[at - 1]?.text === "^" || (tokens[at - 1]?.text === "-" && tokens[at - 2]?.text === "^");

function readPower (reading: Reading): Tree {
    const base = readFactorial(reading);

    if (!accept(reading, "^")) return base;

    const exponent = readExponent(reading);

    refuseMatrixPower(base, exponent);

    // A negative power of a matrix is one of its inverse.
    return ["Power", isMatrix(base) ? withFractions(base) : base, exponent];
}

/** The engine takes a matrix to a whole power as a matrix, but any other power of its numbers one by one. */
function refuseMatrixPower (base: Tree, exponent: Tree): void {
    const size = headOf(exponent) === "Negate" ? partsOf(exponent)[0] : exponent;

    if (isMatrix(exponent) || (isMatrix(base) && wholeNumber(size) === undefined)) refuse("Only a matrix to the power of a whole number is supported.");
}

const readExponent = (reading: Reading): Tree => (accept(reading, "-") ? ["Negate", readExponent(reading)] : readPower(reading));

function readFactorial (reading: Reading): Tree {
    const value = readValue(reading);

    if (!accept(reading, "!")) return value;

    // The double factorial 5!! is 15, not (5!)!.
    if (accept(reading, "!")) refuse("Write a factorial of a factorial as (5!)!.");

    return ["Factorial", value];
}

function readValue (reading: Reading): Tree {
    const {kind, text} = next(reading);

    if (kind === "end") refuse("It ends too early.");

    reading.at++;

    // 2.0 is the whole number 2: the engine squares a matrix to the power of 2, but not of 2.0.
    if (kind === "number") return {num: text.replace(/^(\d+)\.0+$/, "$1")};

    if (kind === "name") return readName(reading, text);

    if (text === "[") return ["List", ...readValues(reading, "]")] as Tree;

    if (text !== "(") refuse(`Unexpected "${text}".`);

    const inside = readEquation(reading);

    expect(reading, ")");

    return inside;
}

/** The values up to the closing bracket, which it passes. */
function readValues (reading: Reading, closing: string): Tree[] {
    const values: Tree[] = [];

    if (accept(reading, closing)) return values;

    do values.push(readEquation(reading)); while (accept(reading, ","));

    expect(reading, closing);

    return values;
}

function readName (reading: Reading, name: string): Tree {
    const mathFunction = MATH_FUNCTIONS.get(name);

    if (next(reading).text !== "(") {
        // D alone is a quantity, such as a demand; sin alone is a mistake, as in sin x.
        if (mathFunction && name.length > 1) refuse(`"${name}" is a function: put its values in brackets, ${name}(...).`);

        return {sym: name};
    }

    if (!mathFunction) {
        return refuse(`Unknown function "${name}". Use only the functions the expression parameter lists; to multiply, write the *, as in x * (x + 1).`);
    }

    return readCall(reading, name, mathFunction);
}

function readCall (reading: Reading, name: string, {takes: [least, most], tree, unknowns}: MathFunction): Tree {
    const {inSolve} = reading;

    reading.inSolve = name === "solve";
    expect(reading, "(");

    const values = readValues(reading, ")");

    reading.inSolve = inSolve;

    if (values.length < least || values.length > most) refuse(`"${name}" can't take ${values.length} value${values.length === 1 ? "" : "s"}.`);

    const own = (unknowns?.(values) ?? []).map(unknown => nameOf(unknown) ?? refuse(`"${name}" needs the name of its variable in second place.`));

    return withNames(tree(values), named => ({sym: own.includes(named) && CONSTANTS.has(named) ? VARIABLE + named : named}));
}

const withNames = (tree: Tree, replaced: (name: string) => Tree): Tree => {
    const name = nameOf(tree);

    if (name !== undefined) return replaced(name);

    return Array.isArray(tree) ? [headOf(tree), ...partsOf(tree).map(part => withNames(part, replaced))] as Tree : tree;
};

/** The constants in place of their names, except where a call has `i` or `e` for its variable. */
function withConstants (tree: Tree): Tree {
    const variables = new Set(namesIn(tree).filter(name => !CONSTANTS.has(name)).map(name => name.replace(VARIABLE, "")));

    for (const name of variables) refuseJoined(name, variables);

    return withNames(tree, name => CONSTANTS.get(name) ?? {sym: name.replace(VARIABLE, "")});
}

/** `ax` next to an `x`, `sinx`, `x2`: a product, function or power not written out, which would count as a name of its own. */
function refuseJoined (name: string, variables: Set<string>): void {
    const others = [...variables].filter(other => other !== name);

    if (/^\p{L}+$/u.test(name) && name.length <= LONGEST_JOINED_NAMES && [...name].some(letter => others.includes(letter))) {
        refuse(`"${name}" is read as one name. Write ${[...name].join(" * ")}, or give it a longer name if it's one quantity.`);
    }

    const variable = others.join("|") || "(?!)";
    const functions = [...MATH_FUNCTIONS.keys()].filter(known => known.length > 1).join("|");

    if (new RegExp(`^(?:(?:${variable})?(?:${functions})(?:${variable}|\\d+)|(?:${variable})\\d+)$`, "u").test(name)) {
        refuse(`"${name}" is read as one name. Write a function as sin(x), a power as x^2 and a product as x * y, or give it another name.`);
    }
}
