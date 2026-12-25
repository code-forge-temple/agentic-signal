/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {compute} from './compute';


const mayBeMore = expect.stringContaining('There may be other') as string;

describe('equations with a remainder or rounding', () => {
    it.each([
        ['solve(mod(x, 7) = 3, x)', '[7 * n_1 + 3]'],
        ['solve(mod(2x + 1, 7) = 3, x)', '[7/2 * n_1 + 1]'],
        ['solve(mod(x, 7)^2 = 9, x)', '[7 * n_1 + 3]'],
        ['solve(mod(x, -7) = -3, x)', '[-7 * n_1 - 3]'],
        ['solve(y = mod(x, 7), x)', '[7 * n_1 + y]'],
    ])('gives every solution of %s', (expression, result) => {
        const computed = compute(expression);

        expect(computed).toMatchObject({result});
        expect(computed).not.toHaveProperty('note');
    });

    it('has none where the remainder is too large', () => {
        for (const expression of ['solve(mod(x, 7) = 8, x)', 'solve(mod(x, 7) = 7, x)', 'solve(mod(3x - 1, 3) = 3, x)']) {
            expect(compute(expression)).toEqual({result: expect.stringContaining('Not solved') as string});
        }
    });

    it('says that there may be more where it can not undo the function', () => {
        expect(compute('solve(mod(x, 7) + x = 3, x)')).toMatchObject({result: '[1.5,-2]', note: mayBeMore});
        expect(compute('solve(mod(mod(x, 10), 7) = 3, x)')).toMatchObject({result: expect.stringMatching(/^\[3,-7,13,-17,/) as string, note: mayBeMore});
        // Not (7n + 3)^2 for every n: the root of 16 is 4.
        expect(compute('solve(mod(sqrt(x), 7) = 3, x)')).toMatchObject({result: expect.stringMatching(/^\[9,100,289,/) as string, note: mayBeMore});
        expect(compute('solve(floor(x) = x, x)')).toMatchObject({note: mayBeMore});
    });

    it('leaves an equation alone whose remainder has no unknown in it', () => {
        expect(compute('solve(x + mod(5, 3) = 4, x)')).toEqual({result: '[2]', latex: expect.any(String) as string});
    });
});

describe('equations with complex solutions', () => {
    it.each([
        ['solve(x^20 = 1, x)', '[1,-1]', 18],
        ['solve((x - 1)^15 = 3, x)', '[1 + root(3, 15)]', 14],
        ['solve(1/x^14 = 3, x)', '[root(1/3, 14),-root(1/3, 14)]', 12],
        ['solve(x^5 = 32, x)', '[2]', 4],
    ])('says how many %s leaves out', (expression, result, count) => {
        expect(compute(expression)).toMatchObject({result, note: `These are the real solutions. The other ${count} are complex numbers.`});
    });

    it('does not count them for a high power, which would take seconds', () => {
        const start = performance.now();

        expect(compute('solve((1 + r)^360 = 6, r)')).toMatchObject({note: 'These are the real solutions. The others are complex numbers.'});
        expect(compute('solve((x - 1)^100 = 0, x)')).toEqual({result: '[1]', latex: expect.any(String) as string});
        expect(performance.now() - start).toBeLessThan(5000);
    });

    it('lists a solution once', () => {
        expect(compute('solve((x^12 - 1)^12 = 0, x)')).toMatchObject({result: '[1,-1]'});
        expect(compute('solve(x^20 = 0, x)')).toEqual({result: '[0]', latex: expect.any(String) as string});
    });

    it('says so also when none is real', () => {
        expect(compute('solve(x^20 = -1, x)')).toMatchObject({note: 'There are 18 more solutions, complex numbers too.'});
    });

    it('has no note when a solution only counts several times', () => {
        expect(compute('solve((x - 1)^5 = 0, x)')).toEqual({result: '[1]', latex: expect.any(String) as string});
    });
});
