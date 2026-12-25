/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {compute} from './compute';


const note = expect.stringContaining('estimate') as string;

describe('integrals with a narrow peak or a corner', () => {
    it.each([
        ['integrate(e^(-1000 * (x - 37)^2) * cos(x), x, 0, 100)', '0.042890666'],
        // On top of something that is easy to add up, where a missed peak doesn't show.
        ['integrate(e^(-1000000000000 * (x - 0.37)^2) * cos(x) + 1, x, 0, 1)', '1.0000017'],
        ['integrate(e^(-1000000 * (x - 3)^2 * (x - 7)^2) + 1, x, 0, 10)', '10.000886'],
        ['integrate(1/sqrt(abs(x - 0.3)), x, 0, 1)', '2.7687651'],
        // 159.5 peaks of sqrt(pi)/50000 each
        ['integrate(e^(-100000000 * sin(5x)^2) + 1, x, 0, 100)', '100.00565'],
        // pi * J0(1): next to 1 and -1 x can't be told from them any more.
        ['integrate(1/sqrt(1 - x^2) * cos(x), x, -1, 1)', '2.4039394'],
        ['integrate(e^(-(x - 1000000)^2) * (1 + x/10^6), x, -oo, oo)', '3.5449077'],
    ])('estimates %s', (expression, result) => {
        expect(compute(expression)).toMatchObject({result, note});
    });

    it('confirms one with hundreds of corners', () => {
        expect(compute('integrate(abs(sin(x)), x, 0, 1000)')).toMatchObject({decimal: '636.437620923709297009'});
    });

    it('says it could not check one that ends too slowly', () => {
        for (const power of [2, 3]) expect(compute(`integrate(1/(x * ln(x)^${power}), x, 2, oo)`)).toMatchObject({note: expect.stringContaining('could not be checked') as string});
    });

    it('has no value where a peak has no end', () => {
        expect(compute('integrate(cos(x)/(x - 0.3)^2, x, 0, 1)')).toEqual({result: expect.stringContaining('Not solved') as string});
    });
});
