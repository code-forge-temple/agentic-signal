/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {compute} from './compute';


const NOT_SOLVED = {result: 'Not solved: there is no answer, or none this tool can find.'};
const UNDEFINED = {result: 'Undefined: the expression has no value.'};

describe('endless sums and products', () => {
    it.each([
        'sum(factorial(k), k, 1, oo)', 'sum((-2)^k, k, 0, oo)', 'sum((-1)^k, k, 0, oo)', 'product((-1)^k, k, 1, oo)', 'sum(2^k/((2^k + 1) * k^2), k, 1, oo)',
        'sum(mod(k, 2) * 2^k/((2^k + 1) * k^2), k, 1, oo)', 'sum(1/(k^2 + a), k, 1, oo)', 'sum(1/k^2, k, n, oo)', 'sum(2^k, k, -oo, n)', 'sum(ln(k - 11/2)/k^3, k, 1, oo)',
    ])('has no value for %s that it could be sure of', (expression) => {
        expect(compute(expression)).toEqual(NOT_SOLVED);
    });

    it('is undefined when a term is, as a sum with an end is', () => {
        for (const expression of ['sum(1/k^2, k, 0, oo)', 'sum(1/(k^2 - 10000), k, 1, oo)', 'sum(1/k^2, k, 0, 10)', 'sum(k, k, -oo, oo)']) {
            expect(compute(expression)).toEqual(UNDEFINED);
        }
    });

    it.each([
        // Terms of k! and k^k are too large for ordinary numbers from k = 171 on, but the sum is settled by then.
        ['sum(factorial(k)/k^k, k, 1, oo)', '1.8798539'],
        ['sum(k^k/(factorial(k) * 10^k), k, 1, oo)', '0.12591382'],
        ['sum(factorial(3 * k)/(factorial(k)^3 * 54^k), k, 0, oo)', '1.1595953'],
        ['sum(e^(k^2)/e^(2 * k^2), k, 1, oo)', '0.3863186'],
        ['sum((1 + 1/k)^(k^2)/3^k, k, 1, oo)', '6.2251286'],
        ['sum((-1)^k * factorial(k)/k^k, k, 1, oo)', '-0.6558316'],
        ['sum((-2)^k * k/(3^k + 1), k, 1, oo)', '-0.1379857'],
        // By leaps: tan(k) is large where k is close to an odd multiple of pi/2.
        ['sum(tan(k)/k^4, k, 1, oo)', '1.4013626'],
        // pi * coth(pi)
        ['sum(1/(k^2 + 1), k, -oo, oo)', '3.153348'],
        ['sum(exp(-k^2), k, -oo, oo)', '1.7726372'],
    ])('estimates %s', (expression, result) => {
        expect(compute(expression)).toMatchObject({result, note: expect.stringContaining('estimate') as string});
    });

    it('counts from minus infinity', () => {
        expect(compute('sum(2^k, k, -oo, 0)')).toMatchObject({result: '2'});
        expect(compute('sum(2^k, k, -oo, 3)')).toMatchObject({result: '16'});
        expect(compute('sum(k, k, -oo, 5)')).toMatchObject({result: '-oo'});
    });
});
