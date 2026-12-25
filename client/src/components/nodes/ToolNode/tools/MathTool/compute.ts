/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ComputeEngine, isFunction, type Expression} from "@cortex-js/compute-engine";
import {ToolError} from "../../../../../types/tool.types";
import {withEngineNames} from "./engineNames";
import {ROUND_TO_DECIMALS} from "./mathFunctions";
import {isDecimal, NotSolved, PRECISION, sizeOf} from "./numbers";
import {readExpression} from "./readExpression";
import {RefusedExpression} from "./tokens";
import {workedOut} from "./workedOut";

export type MathResult = ToolError | {
    /**
     * Exact where there is an exact answer of a readable length, else a decimal: "107/231", "[3,2]", "3x^2 + 4x + 5". Or
     * that there is none: an error would have the model correct an expression that is right.
     */
    result: string;
    /** Only when it reads differently from `result`. */
    decimal?: string;
    latex?: string;
    /** What to know about the result: solutions found by searching may not be all. */
    note?: string;
};

const SHOWN_DIGITS = 21;
const LONG_NUMBER_DIGITS = 20;
const MAX_RESULT_LENGTH = 1000;

// What the engine couldn't compute it gives back as it was asked: Inverse([[1,2],[2,4]]).
const UNSOLVED = ["Solve", "Integrate", "Limit", "D", "Derivative", "Sum", "Product", "Inverse", "Apply"];
const NOT_SOLVED = "Not solved: there is no answer, or none this tool can find.";
const UNDEFINED = ["NaN", "ComplexInfinity", "Undefined", "Nothing"];

// KaTeX doesn't know the engine's own \exponentialE and \imaginaryI.
const KATEX_STYLE = {exponentialE: "e", imaginaryUnit: "i", digitGroupSeparator: ""};

/**
 * Computes one expression: `12500 * (1 + 0.0475/12)^84`, `solve(x^2 = 4, x)`. It can run for minutes, and the engine's own
 * time limit can be overrun, so the app calls it through `computeInWorker`.
 */
export function compute (expression: string): MathResult {
    try {
        return answer(expression);
    } catch (error) {
        if (error instanceof RefusedExpression) return {error: `The expression has an error: ${error.message}`};

        if (error instanceof NotSolved) return {result: NOT_SOLVED};

        throw error;
    }
}

function answer (expression: string): MathResult {
    const engine = new ComputeEngine();

    engine.precision = PRECISION;
    declareRounding(engine);

    const {tree, restore} = withEngineNames(engine, readExpression(expression));
    const notes = new Set<string>();
    const value = engine.box(workedOut(engine, tree, notes)).evaluate();
    const decimal = value.N();
    // Some only show in the decimal: floor(sqrt(-3)).
    const [failure] = [...value.errors, ...decimal.errors];

    if (failure) return {error: `The calculation failed: ${restore(String(failure))}`};

    if (decimal.has(UNSOLVED)) return {result: NOT_SOLVED};

    if (holdsUndefined(decimal)) return {result: "Undefined: the expression has no value."};

    return {...shown(engine, value, text => restore(shortDecimals(text))), ...(notes.size > 0 && {note: [...notes].join(" ")})};
}

function declareRounding (engine: ComputeEngine) {
    engine.declare(ROUND_TO_DECIMALS, {
        signature: "(broadcastable<number>, integer?) -> number",
        evaluate: ([number, decimals]) => {
            const places = decimals?.re ?? 0;
            const rounded = (part: Expression) => roundedReal(engine, part, places);

            const decimal = number.N();

            if (!decimal.im) return rounded(number);

            return engine.box(["Add", rounded(engine.box(["Real", decimal])), ["Multiply", rounded(engine.box(["Imaginary", decimal])), "ImaginaryUnit"]]).evaluate();
        },
    });
}

function roundedReal (engine: ComputeEngine, number: Expression, places: number): Expression {
    const scale = engine.box(["Power", 10, places]);
    const scaled = engine.box(["Round", ["Multiply", number, scale]]).evaluate();

    // A decimal, not the fraction a division gives: 1024.99, not 102499/100.
    if (/^-?\d+$/.test(String(scaled))) return engine.box({num: `${String(scaled)}e${-places}`});

    return engine.box(["Divide", scaled, scale]).evaluate();
}

/** `written`: the text or LaTeX as it goes to the model. */
function shown (engine: ComputeEngine, exact: Expression, written: (text: string) => string): MathResult {
    const decimal = withoutUnknownDigits(engine, exact.N());
    const value = [withoutUnknownDigits(engine, exact), decimal, engine.box(["N", exact, LONG_NUMBER_DIGITS]).evaluate()].find(isReadable);

    if (!value) return {error: "The result is too long to show."};

    const result = written(asText(engine, value));
    const asDecimal = isReadable(decimal) ? written(asText(engine, decimal)) : result;

    return {
        result,
        ...(asDecimal !== result && {decimal: asDecimal}),
        latex: written(value.toLatex(KATEX_STYLE)),
    };
}

/** A decimal of more digits than the engine knows is written with zeros for the others: 1.05^2000 in full. */
function withoutUnknownDigits (engine: ComputeEngine, value: Expression): Expression {
    const cut = (part: Expression) => (isDecimal(part) && sizeOf(part) >= 10 ** (PRECISION - 1) ? engine.box(["N", part, LONG_NUMBER_DIGITS]).evaluate() : part);

    return value.map(cut);
}

/** Also as one value of a list. The engine keeps these as numbers, which `has` doesn't look for. */
function holdsUndefined (value: Expression): boolean {
    const json = JSON.stringify(value.json);

    return UNDEFINED.some(name => json.includes(`"${name}"`));
}

const isReadable = (value: Expression) => !value.has(UNSOLVED) && String(value).length <= MAX_RESULT_LENGTH;

/** The engine quotes a name with a digit, 2pi * "n_1", and writes 4/7sqrt(14), which reads as 4/(7sqrt(14)). */
const asText = (engine: ComputeEngine, value: Expression) => (
    String(withReadableNames(engine, value)).replace(/"([^"]+)"/g, "$1").replace(/([\d)]\/\d+)(?!e[+-]\d)(?=[\p{L}(])/gu, "$1 * ")
);

// The engine would write root(3)(x), |x|, Round(x) and Mean([a,b]).
const READABLE_NAMES: Record<string, string> = {
    Root: "root", Abs: "abs", Round: "round", [ROUND_TO_DECIMALS]: "round", Mean: "mean", Median: "median", Variance: "variance", StandardDeviation: "standardDeviation",
};
const ONE_OVER: Record<string, string> = {Sec: "Cos", Csc: "Sin", Cot: "Tan", Sech: "Cosh", Csch: "Sinh", Coth: "Tanh"};

/** With the functions that `readExpression` knows, so that a result can be used in the next expression. */
const withReadableNames = (engine: ComputeEngine, value: Expression) => value.map((part) => {
    if (!isFunction(part)) return part;

    const {operator, ops} = part;

    if (operator in ONE_OVER) return engine.box(["Divide", 1, engine.function(ONE_OVER[operator], ops)]);

    return operator in READABLE_NAMES ? engine.function(READABLE_NAMES[operator], ops) : part;
});

/** Decimals that go on past the engine's precision (1/3), cut to a readable length; complete ones stay as they are. */
function shortDecimals (text: string): string {
    return text.replace(/(\d+)\.(\d+)/g, (number, whole: string, fraction: string) => (
        (whole + fraction).replace(/^0+/, "").length < PRECISION - 2 ? number : cutDecimal(whole, fraction, SHOWN_DIGITS)
    ));
}

function cutDecimal (whole: string, fraction: string, digits: number): string {
    const leadingZeros = (whole + fraction).length - (whole + fraction).replace(/^0+/, "").length;
    const kept = Math.max(0, digits + leadingZeros - whole.length);
    const roundUp = Number(fraction[kept] ?? 0) >= 5 ? 1n : 0n;
    const rounded = String(BigInt(whole + fraction.slice(0, kept)) + roundUp).padStart(kept + 1, "0");
    const point = rounded.length - kept;

    return `${rounded.slice(0, point)}.${rounded.slice(point)}`.replace(/\.?0*$/, "");
}
