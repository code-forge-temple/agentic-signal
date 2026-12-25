/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {endlessTotal, type Series} from './endlessSums';


const sumOf = (termAt: Series['termAt'], exactTermAt = termAt) => endlessTotal({termAt, exactTermAt, from: 1, isSum: true});
const productOf = (termAt: Series['termAt']) => endlessTotal({termAt, exactTermAt: termAt, from: 1, isSum: false});


describe('endlessTotal', () => {
    it.each([
        ['1/k^2', (k: number) => 1 / k ** 2, Math.PI ** 2 / 6],
        ['1/k^1.5, which gets there slowly', (k: number) => k ** -1.5, 2.612375348685488],
        ['(-1)^(k+1)/sqrt(k)', (k: number) => (-1) ** (k + 1) / Math.sqrt(k), 0.6048986434216304],
        ['1/2^k', (k: number) => 0.5 ** k, 1],
        ['k^2/2^k, no number for a large k', (k: number) => k ** 2 / 2 ** k, 6],
    ])('finds the sum of %s', (_, termAt, value) => {
        expect(sumOf(termAt)! / value).toBeCloseTo(1, 8);
    });

    it('finds a product', () => {
        expect(productOf(k => 1 - 1 / (k + 1) ** 2)).toBeCloseTo(0.5, 8);
    });

    it('has no total for a sum without end, or one it can not be sure of', () => {
        const terms = [
            (k: number) => 1 / k, (k: number) => 1 / Math.sqrt(k), (k: number) => 1 / (k + 1) / Math.log(k + 1),
            (k: number) => 1 / (k + 1) / Math.log(k + 1) ** 2, () => 1,
        ];

        for (const termAt of terms) expect(sumOf(termAt)).toBeUndefined();
    });

    it('has no total for terms that change sign but never get smaller', () => {
        expect(sumOf(k => (-1) ** k)).toBeUndefined();
        expect(sumOf(k => (-1) ** k * k / (k + 1))).toBeUndefined();
        expect(productOf(k => (-1) ** k)).toBeUndefined();
    });

    it('has no total when every term it looks at is 0', () => {
        expect(sumOf(k => Math.exp(-((k - 200000) ** 2)))).toBeUndefined();
    });

    it('asks for the exact value of a term too large on the way', () => {
        const termAt = (k: number) => k ** 2 * 2 ** k / 4 ** k;

        expect(sumOf(termAt, k => k ** 2 / 2 ** k)).toBeCloseTo(6, 8);
        expect(sumOf(termAt, () => Infinity)).toBeUndefined();
        expect(sumOf(termAt, () => NaN)).toBeNaN();
    });

    it('has no total when the terms add up to more than a number can hold', () => {
        expect(sumOf(k => (k < 1020 ? 2 ** k : -(2 ** 1023)))).toBeUndefined();
    });

    it('has no total when the terms still count where they get too large on the way', () => {
        const ratio = (k: number) => 2 ** k / (2 ** k + 1);

        expect(sumOf(k => ratio(k) / k ** 2, k => 1 / k ** 2)).toBeUndefined();
        expect(sumOf(k => (k % 2) * ratio(k) / k ** 2, k => (k % 2) / k ** 2)).toBeUndefined();
    });
});
