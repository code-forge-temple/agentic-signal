/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {turningPoints} from './turningPoints';


describe('turningPoints', () => {
    it.each([
        {name: '0 of x - 37', part: (x: number) => x - 37, from: 0, to: 100, points: [37]},
        {name: 'turn of (x - 37)^2 + 1', part: (x: number) => (x - 37) ** 2 + 1, from: 0, to: 100, points: [37]},
        {name: '0s and turn of x^2 - 1', part: (x: number) => x ** 2 - 1, from: -2, to: 2, points: [-1, 0, 1]},
        {name: '0 of x - 5000, up to infinity', part: (x: number) => x - 5000, from: 0, to: Infinity, points: [5000]},
        {name: '0 of x + 5000, from minus infinity', part: (x: number) => x + 5000, from: -Infinity, to: 0, points: [-5000]},
        {name: '0 of x - 3, endless both ways', part: (x: number) => x - 3, from: -Infinity, to: Infinity, points: [3]},
        {name: '0 of x - 37, between bounds the other way round', part: (x: number) => x - 37, from: 100, to: 0, points: [37]},
        {name: 'nothing in e^x', part: Math.exp, from: 0, to: 10, points: []},
        {name: 'nothing in sin(500x), which has too many', part: (x: number) => Math.sin(500 * x), from: 0, to: 10, points: []},
    ])('finds the $name', ({part, from, to, points}) => {
        const found = turningPoints([part], from, to);

        expect(found).toHaveLength(points.length);
        points.forEach((point, index) => expect(found[index]).toBeCloseTo(point, 5));
    });

    it('gives a place that several parts have in common once, and all of them in order', () => {
        expect(turningPoints([x => x - 7, x => x - 2, x => (x - 2) ** 3], 0, 10).map(Math.round)).toEqual([2, 7]);
    });
});
