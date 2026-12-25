/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import katex from 'katex';
import {compute} from './compute';


describe('compute', () => {
    it('is exact where a model or a float is not', () => {
        expect(compute('84739281 * 5529173')).toMatchObject({result: '468538144544613'});
        expect(compute('0.1 + 0.2')).toMatchObject({result: '0.3'});
        expect(compute('1/3 + 2/7 * 5/11')).toEqual({
            result: '107/231',
            decimal: expect.stringMatching(/^0\.463203463203/) as string,
            latex: '\\frac{107}{231}',
        });
    });

    it('gives the decimal only when it reads differently', () => {
        expect(compute('2^10')).toEqual({result: '1024', latex: '1024'});
        expect(compute('sqrt(2)')).toMatchObject({result: 'sqrt(2)', decimal: expect.stringMatching(/^1\.41421356/) as string});
    });

    it.each([
        ['solve(x^2 - 5x + 6 = 0, x)', '[3,2]'],
        ['solve([x + y = 5, x - y = 1], [x, y])', '[(3, 2)]'],
        ['D(x^3 + 2x^2 + 5x, x)', '3x^2 + 4x + 5'],
        ['D(x^3, x, 2)', '6x'],
        ['integrate(x^2, x, 0, 3)', '9'],
        ['limit(sin(x)/x, x, 0)', '1'],
        ['limit((1 + 1/x)^x, x, oo)', 'e'],
        ['sum([1, 2, 3])', '6'],
        ['sum(k^2, k, 1, 10)', '385'],
        ['product(k, k, 1, 5)', '120'],
        ['simplify((x^2 - 1)/(x - 1))', 'x + 1'],
        ['factor(x^2 - 5x + 6)', '(x - 3) * (x - 2)'],
        ['expand((x + 1)^2)', 'x^2 + 2x + 1'],
        ['det([[1, 2], [3, 4]])', '-2'],
        ['inverse([[1, 2], [3, 4]])', '[[-2,1],[3/2,-1/2]]'],
        ['transpose([[1, 2], [3, 4]])', '[[1,3],[2,4]]'],
        ['[[1, 2], [3, 4]] * inverse([[1, 2], [3, 4]])', '[[1,0],[0,1]]'],
        ['[[1, 2], [3, 4]]^-1', '[[-2,1],[3/2,-1/2]]'],
        ['[[1, 2], [3, 4]]^2 / 2', '[[7/2,5],[15/2,11]]'],
        ['eigenvalues([[2, 1], [1, 2]])', '[3,1]'],
        ['mean([2, 4, 9])', '5'],
        ['median([2, 4, 9, 10])', '13/2'],
        ['variance([2, 4, 9])', '13'],
        ['standardDeviation([1, 2, 3])', '1'],
        ['sin(30 * pi/180)', '1/2'],
        ['arcsin(1)', '1/2 * pi'],
        ['arccos(1)', '0'],
        ['arctan(0)', '0'],
        ['cos(0) + tan(0)', '1'],
        ['log(100)', '2'],
        ['log(8, 2)', '3'],
        ['ln(e^2)', '2'],
        ['exp(1)', 'e'],
        ['root(8, 3)', '2'],
        ['abs(-3)', '3'],
        ['min(3, 1) + max([3, 1])', '4'],
        ['mod(17, 5)', '2'],
        ['cbrt(8)', '2'],
        ['sinh(0) + cosh(0) + tanh(0)', '1'],
        ['factorial(4)', '24'],
        ['gcd(12, 18) + lcm(4, 6)', '18'],
        ['5!', '120'],
        ['7 * .0 + 1', '1'],
        ['floor(10 / 3) + ceil(2.3)', '6'],
        ['binomial(49, 6)', '13983816'],
        ['2 * (3 + 5)', '16'],
        ['1/(2 * (3 + 5))', '1/16'],
        ['15/100 * 1240', '186'],
    ])('%s, as the tool description writes it, is %s', (expression, result) => {
        expect(compute(expression)).toMatchObject({result});
    });

    it('solves for a name the engine keeps for itself', () => {
        expect(compute('solve(6000 = 5000 * (1 + i)^3, i)')).toMatchObject({result: expect.stringMatching(/^\[0\.0626585691826110\d+,/) as string});
        expect(compute('solve(e + 2 = 5, e)')).toMatchObject({result: '[3]'});
        expect(compute('sum(i^2, i, 1, 10)')).toMatchObject({result: '385'});
        expect(compute('solve(D = 100 - 2 * P, P)')).toMatchObject({result: '[-1/2 * D + 50]', latex: '\\bigl\\lbrack50-\\frac{D}{2}\\bigr\\rbrack'});
        expect(compute('solve(M = N * V, V)')).toMatchObject({result: '[M / N]'});
        expect(compute('sqrt(D)')).toMatchObject({result: 'sqrt(D)'});
    });

    it.each([
        'standardDeviation([2, 4, 4, 4, 5, 5, 7, 9])', 'solve(3x^2 = 8, x)', '1/2 * i', 'solve(a * x^2 + b * x + c = 0, x)', 'integrate(x^2 * e^x, x)', 'D(x^3 * ln(x), x, 2)',
        '2/3 * 10^30', 'solve(sin(x) = 1/2, x)', 'e^(i * pi/3)', 'sqrt(i)', 'root(2, 3)', '2 * root(3, 5)', 'solve(x^3 = 2, x)', 'integrate(1/x, x)', 'abs(abs(x) - 1)',
        'round(x, 2)', 'mean([a, b])', 'median([a, b, c])', 'variance([a, b])', 'standardDeviation([a, b])',
    ])('writes the result of %s so that it can be used again', (expression) => {
        const {result} = compute(expression) as {result: string};

        expect(compute(result)).toMatchObject({result});
    });

    it('writes round as it was written', () => {
        expect(compute('expand(round(x, 2))')).toMatchObject({result: 'round(x, 2)'});
    });

    it('writes secants with cosines, which can be used again', () => {
        const {result} = compute('D(tan(x), x)') as {result: string};

        expect(result).toBe('(1 / cos(x))^2');
        expect(compute(`simplify(${result} - 1/cos(x)^2)`)).toMatchObject({result: '0'});
    });

    it('has every digit of a long number right', () => {
        expect(compute('round(123456789012345678901234/7, 2)')).toMatchObject({result: '1.763668414462081127160486e+22'});
        expect(compute('12345678901234567890123 * 1.5')).toMatchObject({result: '1.85185183518518518351845e+22'});
        expect(compute('2^100')).toMatchObject({result: '1267650600228229401496703205376'});
    });

    it('works a matrix with decimals out exactly', () => {
        expect(compute('det([[0.1, 0.2], [0.3, 0.4]])')).toMatchObject({result: '-1/50', decimal: '-0.02'});
        expect(compute('inverse([[0.1, 0.2], [0.3, 0.4]])')).toMatchObject({result: '[[-20,10],[15,-5]]'});
        expect(compute('[[0.1, 0.2], [0.3, 0.4]]^-1')).toMatchObject({result: '[[-20,10],[15,-5]]'});
        expect(compute('[[1, 2], [3, 4]]^2.0')).toMatchObject({result: '[[7,10],[15,22]]'});
        expect(compute('det([[1.5e-3, 0], [0, 1]])')).toMatchObject({decimal: '0.0015'});
    });

    it('has every digit of a root right, which the engine finds with 16', () => {
        expect(compute('solve((1 + r)^10 = 2, r)')).toMatchObject({result: expect.stringMatching(/^\[-2\.07177346253629316421,0\.071773462536293164213\]$/) as string});
        expect(compute('solve(x + 0.01 = 12345678901.99, x)')).toMatchObject({result: '[12345678901.98]'});
        expect(compute('solve(x = 1000 * 1.05^7, x)')).toMatchObject({result: '[1407.10042265625]'});
        expect(compute('solve([x + y = 0.3, x - y = 0.1], [x, y])')).toMatchObject({decimal: '[(0.2, 0.1)]'});
    });

    it.each([
        ['solve(P * V = n * R * T, T)', '[(P * V) / (R * n)]'],
        ['solve(A = 1/2 * b * h, b)', '[(2A) / h]'],
        ['solve(V = pi * r^2 * h, h)', '[V / (pi * r^2)]'],
        ['solve(m = (y - b) / (x - a), m)', '[(-b + y) / (-a + x)]'],
        ['solve(A = P * (1 + r)^t, r)', '[(A / P)^(1 / t) - 1]'],
        ['solve(A = P * e^(r * t), t)', '[ln(A / P) / r]'],
        ['solve(T = 2 * pi * sqrt(L / g), L)', '[(g * T^2) / (4pi^2)]'],
        ['solve(m * c^2 = K, c)', '[sqrt(K / m),-sqrt(K / m)]'],
        ['solve(A = P + P * r * t, P)', '[-A / (-r * t - 1)]'],
        ['solve(V = a^(2/3), a)', '[V^(3/2),-(V^(3/2))]'],
        ['solve(V = a^(1/2), a)', '[V^2]'],
    ])('rearranges a formula: %s', (expression, result) => {
        expect(compute(expression)).toMatchObject({result});
    });

    it.each([
        // 10,000 repaid at 470 a month for 24 months; 5,400 reached with 200 a month in 24; 41,000 repaid in 10 years.
        ['solve(200 * ((1 + i)^24 - 1)/i = 5400, i)', /^\[0\.01008291162816\d+\]$/],
        ['solve(41000 = 716.73 * (1 - (1 + r)^-120)/r, r)', /^\[0\.0142999174204\d+,/],
        ['solve(10000 = 470 * (1 - (1 + r)^-24)/r, r)', /^\[0\.0098688312819913\d+,-1\.857071928834\d+\]$/],
        ['solve(cos(x) = x, x)', /^\[0\.739085133215160641655\]$/],
        ['solve(2^x = x^2, x)', /^\[-0\.766664695962123\d+,2,4\]$/],
        ['solve(tan(x) = x, x)', /^\[0,-4\.493409457909\d+,4\.493409457909\d+,-7\.725251836937\d+,7\.725251836937\d+,/],
    ])('searches for the solutions of %s, which has no formula', (expression, result) => {
        expect(compute(expression)).toMatchObject({result: expect.stringMatching(result) as string, note: expect.stringContaining('There may be others') as string});
    });

    it('leaves out complex solutions when there are many, and says so', () => {
        expect(compute('solve((1 + r)^10 = 2, r)')).toMatchObject({
            result: '[-2.07177346253629316421,0.071773462536293164213]',
            note: 'These are the real solutions. The other 8 are complex numbers.',
        });
    });

    it('has no note when the solutions are all', () => {
        expect(compute('solve(x^2 = 4, x)')).not.toHaveProperty('note');
        expect(compute('solve(x^3 = 8, x)')).not.toHaveProperty('note');
    });

    it('gives each real solution when there are a few', () => {
        expect(compute('solve(x * e^(-x) = 0.2, x)')).toMatchObject({result: expect.stringMatching(/^\[0\.2591711018\d+,2\.5426413577\d+\]$/) as string});
    });

    it('says there is no solution only when there is none', () => {
        for (const expression of ['solve(sqrt(x) = -1, x)', 'solve(x = x + 1, x)', 'solve(1/x = 0, x)']) expect(compute(expression)).toMatchObject({result: '[]'});
    });

    it('integrates a product as written', () => {
        expect(compute('integrate((x * x)^-2, x)')).toMatchObject({result: '-1 / (3x^3)'});
        expect(compute('integrate((x * x)^-2, x, 1, 2)')).toMatchObject({result: '7/24'});
    });

    it('takes the wrong digits off what the engine only estimates', () => {
        const note = expect.stringContaining('estimate') as string;

        expect(compute('sum(k^2/2^k, k, 1, oo)')).toMatchObject({result: '6', note});
        expect(compute('sum(1/(k * (k + 2)), k, 1, oo)')).toMatchObject({result: '0.75', note});
        expect(compute('sum(1/(k^3 + k), k, 1, infinity)')).toMatchObject({result: '0.67186599', note});
        expect(compute('integrate(x^x, x, 0, 1)')).toMatchObject({result: '0.78343051', note});
    });

    it('gives no value to an integral without end', () => {
        for (const expression of ['integrate(e^(1/x)/x^2, x, -1, 1)', 'integrate(1/(1 - cos(x)), x, -1, 1)']) {
            expect(compute(expression)).toEqual({result: expect.stringContaining('Not solved') as string});
        }

        expect(compute('integrate(1/x^2, x, -1, 1)')).toMatchObject({result: '+oo'});
    });

    it('confirms an integral also with a corner or an end that is endless', () => {
        expect(compute('integrate(abs(x - 1), x, 0, 3)')).toMatchObject({decimal: '2.5'});
        expect(compute('integrate(1/sqrt(1 - x^2), x, -1, 1)')).toMatchObject({result: 'pi'});
        expect(compute('integrate(sin(x)/x, x, 0, oo)')).toMatchObject({result: '1/2 * pi', note: expect.stringContaining('could not be checked') as string});
    });

    it('has no solution where a side of the equation has no value', () => {
        expect(compute('solve((x^2 - 4)/(x - 2) = 4, x)')).toMatchObject({result: '[]'});
        expect(compute('solve((x^2 - 4)/(x - 2) = 5, x)')).toMatchObject({result: '[3]'});
    });

    it.each([
        ['mod(sum(k * 2^k, k, 1, 1010), 1000)', {result: String((1009n * 2n ** 1011n + 2n) % 1000n)}],
        ['mod((21/20)^3 * 20^3, 10)', {result: '1'}],
        ['mod(1.05^2000, 10)', {error: expect.stringContaining('40 digits') as string}],
        ['floor(1.05^2000)', {error: expect.stringContaining('40 digits') as string}],
        ['1.05^2000 * i', {result: '2.3911022046135522759e+42i'}],
    ])('never makes up a digit: %s', (expression, result) => {
        expect(compute(expression)).toMatchObject(result);
    });

    it('writes a very small number so that it can be used again', () => {
        expect(compute('10^-30')).toMatchObject({result: '1/1e+30', decimal: '1e-30'});
        expect(compute('1/1e+30')).toMatchObject({decimal: '1e-30'});
    });

    it('takes a list from another calculation', () => {
        expect(compute('mean([1, 2, 3] * 2)')).toMatchObject({result: '4'});
        expect(compute('max(solve(x^2 = 4, x))')).toMatchObject({result: '2'});
    });

    it('rounds a complex number in both parts', () => {
        expect(compute('round(1.2345 + 2.3456i, 2)')).toMatchObject({latex: '1.23+2.35i'});
        expect(compute('round(solve(x^2 + x + 1 = 0, x), 2)')).toMatchObject({result: '[(-0.5 + 0.87i),(-0.5 - 0.87i)]'});
        expect(compute('floor(sqrt(-3))')).toHaveProperty('error');
    });

    it.each([
        ['sum(k, k, 1, 1000000)', {result: '500000500000'}],
        ['sum(k, k, 1, n)', {result: '1/2 * (n^2 + n)'}],
        // pi^2/6 - 1/1100 + 1/(2 * 1100^2) - 1/(6 * 1100^3)
        ['sum(1/k^2, k, 1, 1100)', {result: expect.stringMatching(/^1\.64402538903/) as string}],
        ['sum(1.05^k, k, 1, 2000)', {result: expect.stringMatching(/^5\.0213146296884\d+e\+43$/) as string}],
        ['sum(k, k, 0.5, 3)', {error: expect.stringContaining('whole numbers') as string}],
    ])('uses a formula for a long sum, or decimals when there is none: %s', (expression, result) => {
        expect(compute(expression)).toMatchObject(result);
    });

    it('cuts decimals that never end, rounding the last one', () => {
        expect(compute('2/3')).toMatchObject({decimal: '0.666666666666666666667'});
        expect(compute('200/3')).toMatchObject({decimal: '66.6666666666666666667'});
        expect(compute('1/30000')).toMatchObject({decimal: '0.0000333333333333333333333'});
    });

    it('rounds to decimals, not to the nearest multiple', () => {
        expect(compute('round(3.14159, 2)')).toEqual({result: '3.14', latex: '3.14'});
        expect(compute('round(1249.99 * 0.82, 2)')).toEqual({result: '1024.99', latex: '1024.99'});
        expect(compute('round(12500 * (1 + 0.0475/12)^84, 2)')).toMatchObject({result: '17419.19'});
        expect(compute('round(2/3, 4)')).toMatchObject({result: '0.6667'});
        expect(compute('round(-2.567, 1)')).toMatchObject({result: '-2.6'});
        expect(compute('round([1.234, 5.678], 1)')).toMatchObject({result: '[1.2,5.7]'});
        expect(compute('round(2.6)')).toMatchObject({result: '3'});
        expect(compute('round(1234, -2)')).toMatchObject({result: '1200'});
    });

    it('gives a decimal when the exact answer is unknown or too long to read', () => {
        expect(compute('sum(1/k^2, k, 1, 700)')).toMatchObject({result: expect.stringMatching(/^1\.643506515/) as string});
        expect(compute('2^100000')).toMatchObject({result: expect.stringMatching(/^9\.99002\d+e\+30102$/) as string});
    });

    it('writes LaTeX that KaTeX can draw', () => {
        for (const expression of [
            'integrate(x^2 * e^x, x)', 'solve(x^2 + 1 = 0, x)', 'solve(sin(x) = 0, x)', 'solve(x = x, x)',
            'solve(C = pi * D, C)', 'integrate(pi * i^2, i)', 'integrate(x^x, x, 0, 1)', '[[1, 2], [3/2, 12345]]',
        ]) {
            const computed = compute(expression);

            expect(computed).toHaveProperty('latex');
            expect(() => katex.renderToString((computed as {latex: string}).latex, {throwOnError: true, strict: false})).not.toThrow();
        }
    });

    it('gives the real solution alone when the others are complex', () => {
        expect(compute('solve(2^x = 8, x)')).toMatchObject({result: '[3]'});
        expect(compute('solve(x * e^x = 1, x)')).toMatchObject({decimal: expect.stringMatching(/^\[0\.5671432904\d+\]$/) as string});
        expect(compute('solve(1000 * 1.05^t = 2000, t)')).toMatchObject({result: expect.stringMatching(/^\[14\.20669908\d+\]$/) as string});
    });

    it('keeps every solution when all are real, or none is', () => {
        expect(compute('solve(sin(x) = 0, x)')).toMatchObject({result: '[pi * n_1]'});
        expect(compute('solve(sin(x) = 1/2, x)')).toMatchObject({result: '[2pi * n_1 + 1/6 * pi,2pi * n_1 + 5/6 * pi]'});
        expect(compute('solve(e^x = -1, x)')).toMatchObject({result: '[2i * pi * n_1 + i * pi]'});
    });

    // As a result, not an error: the tool loop would have the model correct the expression, and fail a required tool.
    it('says when there is no value, or none it can find', () => {
        for (const expression of ['1/0', '0/0', '[10/2, 5/0]', '[0/0, 1]']) {
            expect(compute(expression)).toEqual({result: 'Undefined: the expression has no value.'});
        }

        for (const expression of [
            'solve(e^x + x^2 = -1, x)', 'solve(cos(x) = a * x, x)', 'solve(floor(x) = 2.5, x)', 'integrate(x^x, x)',
            'inverse([[1, 2], [2, 4]])', 'sum(1/k, k, 1, n)', 'limit(1/x, x, 0)', 'limit(x * sin(1/x), x, 0)',
        ]) {
            expect(compute(expression)).toEqual({result: 'Not solved: there is no answer, or none this tool can find.'});
        }
    });
});
