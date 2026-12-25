/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {compute} from './compute';


const NOT_SOLVED = {result: 'Not solved: there is no answer, or none this tool can find.'};

describe('limits', () => {
    it.each([
        'limit(max(x, 0)/x, x, 0)', 'limit(round(x), x, 0.5)', 'limit(max(2 * (x - 3), 8 * (x - 3))/(x - 3), x, 3)', 'limit(round(x) + arctan(x), x, -1.5)',
        'limit(abs(x)/x, x, 0)', 'limit(10000000 + max(x, 0)/x, x, 0)', 'limit(sum(1/k^2, k, 1, n), n, oo)',
    ])('gives none for %s', (expression) => {
        expect(compute(expression)).toEqual(NOT_SOLVED);
    });

    it.each([
        ['limit(sqrt(x), x, 0)', '0'], ['limit(min(x, 1), x, 1)', '1'], ['limit(1/x^2, x, 0)', '+oo'], ['limit(-1/x^2, x, 0)', '-oo'], ['limit((1 - cos(x))/x^2, x, 0)', '1/2'],
        ['limit(((x + h)^2 - x^2)/h, h, 0)', '2x'], ['limit(sin(a * x)/x, x, 0)', 'a'], ['limit(1/ln(abs(x)), x, 0)', '0'], ['limit(sqrt(x - 5), x, 2)', 'sqrt(3)i'],
        ['limit(sin(x)/x, x, oo)', '0'], ['limit(x^3 * e^(-x), x, oo)', '0'], ['limit(e^x, x, -oo)', '0'], ['limit(ln(ln(x)), x, oo)', '+oo'],
        ['limit(e^(e^x), x, oo)', '+oo'], ['limit(2^(2^x), x, oo)', '+oo'], ['limit(2^(-1/x^2), x, 0)', '0'], ['limit(x^1000/e^x, x, oo)', '0'],
        ['limit(6.6e-34 * sin(x)/x, x, 0)', '6.6e-34'],
        // Close to the limit only far out, or only very near.
        ['limit(5000 * x/(x + 100000), x, oo)', '5000'], ['limit(ln(x)/x^0.1, x, oo)', '0'], ['limit((x - 3000)/abs(x - 3000), x, oo)', '1'],
        ['limit(sin(1000000000 * x)/x, x, 0)', '1000000000'], ['limit(abs(x)^0.01, x, 0)', '0'],
        // So near that rounding takes over.
        ['limit((sin(x) - x + x^3/6 - x^5/120)/x^7, x, 0)', '-1/5040'],
    ])('keeps the right one: %s is %s', (expression, result) => {
        expect(compute(expression)).toMatchObject({result});
    });

    it('checks one it estimates too', () => {
        expect(compute('limit(x^x, x, 0)')).toMatchObject({result: '1', note: expect.stringContaining('estimate') as string});
    });
});
