/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {searchedRoots} from './search';


describe('searchedRoots', () => {
    it('finds roots of any size, those nearest to 0 first', () => {
        for (const root of [0.00001234, 0.0098, 3.7, 88000, 5e9]) {
            const [found, ...others] = searchedRoots(at => [at, root]);

            expect(found / root).toBeCloseTo(1, 12);
            expect(others).toEqual([]);
        }

        const roots = searchedRoots(at => [(at - 5) * (at + 0.5) * (at - 1.25), 0]);

        expect(roots.map(root => Number(root.toFixed(9)))).toEqual([-0.5, 1.25, 5]);
    });

    it('finds only 0 where the sides are too close to tell apart around it', () => {
        expect(searchedRoots(at => [Math.sinh(at), at])).toEqual([0]);
        expect(searchedRoots(at => [Math.exp(at), 1 + at + at ** 2]).map(root => Number(root.toFixed(6)))).toEqual([0, 1.793282]);
    });

    it('goes past what has no value', () => {
        expect(searchedRoots(at => [Math.log(at), 1])[0]).toBeCloseTo(Math.E, 12);
        expect(searchedRoots(() => [NaN, 0])).toEqual([]);
    });
});
