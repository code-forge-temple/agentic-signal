/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {Calculator} from "iconoir-react";
import {ToolDefinition} from "../types";
import {extendSystemUserConfigSchema} from "../../../../../types/tool.types";
import {computeInWorker} from "./mathWorker";

export const MathToolDescriptor: ToolDefinition = {
    toolSubtype: "math",
    title: "Math Tool",
    icon: <Calculator />,
    toolSchema: {
        name: "math",
        // eslint-disable-next-line max-len
        description: "Computes math exactly: arithmetic, percentages, powers, algebra, equations, calculus, matrices and statistics. Use it for every calculation instead of working it out yourself. Returns `result` (exact when possible, or that there is none), `decimal` when it reads differently, `latex`, the result as LaTeX for showing it, and `note` when there is something to know about it.",
        parameters: {
            type: "object",
            properties: {
                expression: {
                    type: "string",
                    // eslint-disable-next-line max-len
                    description: "One expression in plain text, never LaTeX, e.g. 12500 * (1 + 0.0475/12)^84. Operators: + - * / ^ !. Write every *: 2 * (3 + 5), a * x^2, x * (x + 1), 1/(2 * x). No thousands separators, currency signs or percent signs: 15% of 1,240 is 15/100 * 1240. Functions: sqrt(x), cbrt(x), root(x, n), abs(x), exp(x), ln(x), log(x) in base 10, log(x, base), sin(x), cos(x), tan(x), arcsin(x), arccos(x), arctan(x), sinh(x), cosh(x), tanh(x) in radians (30 degrees is 30 * pi/180), round(x, decimals), floor(x), ceil(x), min(a, b), max(a, b), mod(a, b), gcd(a, b), lcm(a, b), factorial(n), binomial(n, k), D(f, x) for a derivative, D(f, x, 2) for the second, integrate(f, x), integrate(f, x, from, to), limit(f, x, to), sum(f, k, from, to), sum(list), product(f, k, from, to), solve(equation, x), solve([equation1, equation2], [x, y]), simplify(f), factor(f), expand(f), mean(list), median(list), variance(list), standardDeviation(list) of a sample, det(matrix), inverse(matrix), transpose(matrix), eigenvalues(matrix). A list is [1, 2, 3], a matrix [[1, 2], [3, 4]]. Constants: pi, e, i, oo for infinity; the variable you solve for can have any name. In a result, [] means no solution, n_1 any whole number and c_1 any value."
                }
            },
            required: ["expression"]
        }
    },
    // Not required by default: a text with nothing to calculate would fail for want of a call.
    userConfigSchema: extendSystemUserConfigSchema({}, {requireToolUse: false}),
    toSanitize: [],
    handlerFactory: () => async ({expression}: {expression: unknown}) => {
        if (typeof expression !== "string" || !expression.trim()) return {error: "`expression` tool parameter must be a non-empty string"};

        return computeInWorker(expression);
    },
};
