/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {integralBetween, isSettled} from './quadrature';


describe('integralBetween', () => {
    it.each([
        {name: 'x^2 from 0 to 3', valueAt: (x: number) => x ** 2, from: 0, to: 3, value: 9},
        {name: 'x^2 from 3 to 0', valueAt: (x: number) => x ** 2, from: 3, to: 0, value: -9},
        {name: '1/sqrt(x), endless at 0', valueAt: (x: number) => 1 / Math.sqrt(x), from: 0, to: 1, value: 2},
        {name: 'e^-x to infinity', valueAt: (x: number) => Math.exp(-x), from: 0, to: Infinity, value: 1},
        {name: 'e^x from minus infinity', valueAt: (x: number) => Math.exp(x), from: -Infinity, to: 0, value: 1},
        {name: 'e^-x^2, endless both ways', valueAt: (x: number) => Math.exp(-(x ** 2)), from: -Infinity, to: Infinity, value: Math.sqrt(Math.PI)},
        {name: 'a very small one', valueAt: (x: number) => 6.6e-34 * x, from: 0, to: 1, value: 3.3e-34},
    ])('adds up $name', ({valueAt, from, to, value}) => {
        const added = integralBetween(valueAt, from, to)!;

        expect(isSettled(added)).toBe(true);
        expect(added.value / value).toBeCloseTo(1, 8);
    });

    it('has no value for an integral without end', () => {
        expect(integralBetween(x => 1 / x, 0, 1)).toBeUndefined();
        expect(integralBetween(x => 1 / x, 1, Infinity)).toBeUndefined();
        expect(integralBetween(x => 1 / x ** 2, -1, 1)).toBeUndefined();
    });

    it('comes close, but does not settle, where the function has a corner', () => {
        const added = integralBetween(x => Math.abs(x - 1), 0, 3)!;

        expect(isSettled(added)).toBe(false);
        expect(added.value).toBeCloseTo(2.5, 3);
    });
});
