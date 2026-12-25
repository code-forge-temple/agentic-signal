/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {compute} from './compute';


const valuesOf = (expression: string) => {
    const {result, decimal = result} = compute(expression) as {result: string; decimal?: string};

    return decimal.slice(1, -1).split(',').map(Number);
};
const identity = (size: number) => Array.from({length: size}, (_, row) => Array.from({length: size}, (__, column) => Number(row === column)));

describe('eigenvalues', () => {
    it('are exact for one that counts several times', () => {
        expect(compute('eigenvalues([[0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [-1, 4, -6, 4]])')).toMatchObject({result: '[1,1,1,1]'});
        expect(compute('eigenvalues([[1, 1, 0, 0, 0], [0, 1, 1, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 2, 1], [0, 0, 0, 0, 2]])')).toMatchObject({result: '[1,1,1,2,2]'});
        // (x^2 - 2)^2
        expect(valuesOf('eigenvalues([[0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [-4, 0, 4, 0]])').map(value => value ** 2)).toEqual(Array(4).fill(expect.closeTo(2, 14)));
        // ((x^2 + 1)^2)
        expect(compute('eigenvalues([[0, -1, 1, 0], [1, 0, 0, 1], [0, 0, 0, -1], [0, 0, 1, 0]])')).toMatchObject({result: expect.stringMatching(/^\[(-?i,?){4}\]$/) as string});
    });

    it('have every digit right', () => {
        expect(compute('eigenvalues([[1, 2, 3], [4, 5, 6], [7, 8, 10]])')).toMatchObject({
            result: '[16.7074933161247483394,-0.905740179521758467305,0.198246863397010127901]',
        });
    });

    it('add up to the trace for a matrix of 8 rows, also with a root in it', () => {
        const rows = Array.from({length: 8}, (_, row) => Array.from({length: 8}, (__, column) => (row * 7 + column * 13 + row * column) % 5));
        const trace = rows.reduce((sum, row, index) => sum + row[index], 0);
        const real = (text: string) => Number(/^\(?(-?[\d.]+)/.exec(text)![1]);
        const {result} = compute(`eigenvalues(${JSON.stringify(rows)})`) as {result: string};

        expect(result.slice(1, -1).split(',').reduce((sum, value) => sum + real(value), 0)).toBeCloseTo(trace, 10);
        expect(valuesOf('eigenvalues([[sqrt(2), 1, 0], [1, 2, 1], [0, 1, 3]])').reduce((sum, value) => sum + value, 0)).toBeCloseTo(5 + Math.SQRT2, 12);
    });

    it('are found also when only their decimals are known', () => {
        const [first, ...others] = (compute('eigenvalues([[cos(1), -sin(1), 0], [sin(1), cos(1), 0], [0, 0, 1]])') as {result: string}).result.slice(1, -1).split(',');

        expect(first).toBe('1');

        // cos(1) and sin(1)
        for (const value of others) expect(value).toMatch(/^\(0\.54030230586813971\d* [+-] 0\.8414709848078965\d*i\)$/);
    });

    it('stay formulas where the matrix has names in it', () => {
        expect(compute('eigenvalues([[a, 1, 0], [0, a, 1], [0, 0, b]])')).toMatchObject({result: '[a,a,b]'});
        expect(compute('eigenvalues([[a, b, 0], [b, a, b], [0, b, a]])')).toMatchObject({result: expect.stringContaining('Not solved') as string});
    });

    it('come with a note when the matrix is too large to check them', () => {
        const rows = identity(12).map((row, index) => row.map((value, column) => value * index + Number(Math.abs(index - column) === 1)));

        expect(compute(`eigenvalues(${JSON.stringify(rows)})`)).toMatchObject({note: expect.stringContaining('not checked') as string});
        expect(compute(`eigenvalues(${JSON.stringify(identity(12))})`)).not.toHaveProperty('note');
    });

    it('are an error for what is no square matrix', () => {
        for (const matrix of ['[1, 2]', '[[1, 2, 3], [4, 5, 6]]']) expect(compute(`eigenvalues(${matrix})`)).toHaveProperty('error');
    });
});
