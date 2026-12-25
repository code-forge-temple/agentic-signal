/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

/** What the reader turns down, with what to write instead: the message goes to the model. */
export class RefusedExpression extends Error {}

export function refuse (problem: string): never {
    throw new RefusedExpression(problem);
}

export type Token = {kind: "number" | "name" | "sign" | "end"; text: string};

const ONE_EXPRESSION = "Send one expression per call, on one line.";

// No lookbehind, (?<!x): with one, WebKit before Safari 16.4 can't load the tool.
const REFUSED: [pattern: RegExp, problem: string][] = [
    [/\/\//, "`//` is not an operator. Write a whole-number division as floor(a / b)."],
    [
        /(?:^|[^\d.])\d{1,3},\d{3}(?!\d)/,
        "Write a number without thousands separators: 1200, not 1,200. If these are two values, put a space after the comma: 1, 200.",
    ],
    [/%/, "`%` is not an operator. Write 15% of 240 as 15/100 * 240, and a remainder as mod(a, b)."],
    [/\\/, "Write plain text, not LaTeX: sqrt(2), 1/2, x^2."],
    [/[$€£¥]/, "Leave out currency signs."],
    [/\|/, "Write an absolute value as abs(x)."],
    [/°/, "Angles are in radians: write 30 degrees as 30 * pi/180."],
    [/√/, "Write a square root as sqrt(x)."],
    [/[<>≤≥≠]/, "Comparisons are not supported. Compute each side on its own."],
    [/;/, ONE_EXPRESSION],
    [/(?:^|[^\w.])0[xXbBoO][\dA-Fa-f]/, "Write numbers in decimal: 255, not 0xFF."],
    // 6.02x10^23, where the x is a times sign. The e of 1.5e3 is part of the number.
    [/\d[A-DF-Za-df-z]\d/, "Write every *: 6.02 * 10^23, 2 * x1."],
];

const SPELLINGS: [pattern: RegExp, sign: string][] = [
    [/\*\*/g, "^"],
    [/[×·⋅]/g, "*"],
    [/[÷∕]/g, "/"],
    [/−/g, "-"],
    [/==/g, "="],
    [/π/g, " pi "],
    [/∞/g, " oo "],
];

const TOKEN = /\s*(?:(?<number>(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)|(?<name>[A-Za-z\u0370-\u03FF][\w\u0370-\u03FF]*)|(?<sign>[-+*/^!()[\],=]))/uy;

/** The numbers, names and signs of the expression, in order, with an "end" after the last. */
export function tokenize (expression: string): Token[] {
    const refused = REFUSED.find(([pattern]) => pattern.test(expression));

    if (refused) refuse(refused[1]);

    const text = SPELLINGS.reduce((spelled, [pattern, sign]) => spelled.replace(pattern, sign), withPowers(expression)).trim();
    const tokens: Token[] = [];
    let openBrackets = 0;

    TOKEN.lastIndex = 0;

    while (TOKEN.lastIndex < text.length) {
        const start = TOKEN.lastIndex;
        const token = tokenOf(TOKEN.exec(text)) ?? refuse(`Unexpected "${text.slice(start).trim()[0]}".`);

        // Between brackets a line break is only layout, as in a matrix with a row on each line.
        if (openBrackets === 0 && /^\s*\n/.test(text.slice(start))) refuse(ONE_EXPRESSION);

        if ("([".includes(token.text)) openBrackets++;

        if (")]".includes(token.text)) openBrackets--;

        tokens.push(token);
    }

    return [...tokens, {kind: "end", text: ""}];
}

const SUPERSCRIPTS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** 10²³ is 10^(23): its raised digits are one number. */
const withPowers = (expression: string) => expression.replace(
    /(⁻?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g,
    (_, minus: string, digits: string) => `^(${minus && "-"}${[...digits].map(digit => SUPERSCRIPTS.indexOf(digit)).join("")})`,
);

function tokenOf (match: RegExpExecArray | null): Token | undefined {
    const found = Object.entries(match?.groups ?? {}).find(([, text]) => text !== undefined);

    return found && {kind: found[0] as Token["kind"], text: found[1]};
}
