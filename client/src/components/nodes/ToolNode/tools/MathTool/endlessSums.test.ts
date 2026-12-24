/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {endlessTotal} from './endlessSums';


describe('endlessTotal', () => {
    it.each([
        ['1/k^2', (k: number) => 1 / k ** 2, Math.PI ** 2 / 6],
        ['1/k^1.5, which gets there slowly', (k: number) => k ** -1.5, 2.612375348685488],
        ['(-1)^(k+1)/sqrt(k)', (k: number) => (-1) ** (k + 1) / Math.sqrt(k), 0.6048986434216304],
        ['1/2^k', (k: number) => 0.5 ** k, 1],
        ['k^2/2^k, no number for a large k', (k: number) => k ** 2 / 2 ** k, 6],
    ])('finds the sum of %s', (_, termAt, value) => {
        expect(endlessTotal(termAt, 1, true)! / value).toBeCloseTo(1, 8);
    });

    it('finds a product', () => {
        expect(endlessTotal(k => 1 - 1 / (k + 1) ** 2, 1, false)).toBeCloseTo(0.5, 8);
    });

    it('has no total for a sum without end, or one it can not be sure of', () => {
        const terms = [
            (k: number) => 1 / k, (k: number) => 1 / Math.sqrt(k), (k: number) => 1 / (k + 1) / Math.log(k + 1),
            (k: number) => 1 / (k + 1) / Math.log(k + 1) ** 2, () => 1,
        ];

        for (const termAt of terms) expect(endlessTotal(termAt, 1, true)).toBeUndefined();
    });
});
