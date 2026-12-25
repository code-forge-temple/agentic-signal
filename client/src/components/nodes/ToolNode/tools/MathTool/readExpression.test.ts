/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {readExpression} from './readExpression';


const SOURCES = import.meta.glob<string>(['./*.ts', '!./*.test.ts'], {query: '?raw', import: 'default', eager: true});


const n = (num: string) => ({num});
const x = {sym: 'x'};
const y = {sym: 'y'};

describe('readExpression', () => {
    it.each([
        ['1 + 2 * 3', ['Add', n('1'), ['Multiply', n('2'), n('3')]]],
        ['8 - 3 - 2', ['Subtract', ['Subtract', n('8'), n('3')], n('2')]],
        ['8/4*2', ['Multiply', ['Divide', n('8'), n('4')], n('2')]],
        ['2^3^2', ['Power', n('2'), ['Power', n('3'), n('2')]]],
        ['-x^2', ['Negate', ['Power', x, n('2')]]],
        ['2^-x', ['Power', n('2'), ['Negate', x]]],
        ['2 * -3', ['Multiply', n('2'), ['Negate', n('3')]]],
        ['2^3!', ['Power', n('2'), ['Factorial', n('3')]]],
        ['1.5e-3', n('1.5e-3')],
        ['[1, [x, 2]]', ['List', n('1'), ['List', x, n('2')]]],
        ['[[1],\n [2]]', ['List', ['List', n('1')], ['List', n('2')]]],
        ['pi + e + i + oo', ['Add', ['Add', ['Add', 'Pi', 'ExponentialE'], 'ImaginaryUnit'], 'PositiveInfinity']],
        ['log(8, 2)', ['Log', n('8'), n('2')]],
    ])('reads %j', (expression, tree) => {
        expect(readExpression(expression)).toEqual(tree);
    });

    it.each([
        ['2x', '2 * x'], ['2 m', '2 * m'], ['(1 + 2)(3 + 4)', '(1 + 2) * (3 + 4)'], ['3sin(x)', '3 * sin(x)'], ['(x + 1)y', '(x + 1) * y'], ['2^3(4)', '2^3 * (4)'],
        ['2x/3', '(2 * x)/3'], ['6 ÷ 2 × 3', '6 / 2 * 3'], ['x² − 1', 'x^2 - 1'], ['2**3', '2^3'], ['2π', '2 * pi'], ['5!+1', '5! + 1'], ['10!/(3!*7!)', '10! / (3! * 7!)'],
        ['PI + Pi + inf + infinity', 'pi + pi + oo + oo'], ['max(1, 5)', 'max([1, 5])'], ['asin(1)', 'arcsin(1)'], ['D(x, x, 1)', 'D(x, x)'], ['2.0x', '2 * x'],
        ['10²³', '10^(23)'], ['x⁻²y', 'x^(-2) * y'], ['[1, 2.50]^2', '[1, 2.50] ^ 2'],
    ])('reads %s as %s', (expression, same) => {
        expect(readExpression(expression)).toEqual(readExpression(same));
    });

    it('takes the name solved for as a variable everywhere, also e and i', () => {
        const i = {sym: 'i'};

        expect(readExpression('solve(i + e = 5, i)')).toEqual(['Solve', ['Equal', ['Add', i, 'ExponentialE'], n('5')], i]);
        expect(readExpression('i * sum(i, i, 1, 3)')).toEqual(['Multiply', 'ImaginaryUnit', ['Sum', i, ['Limits', i, n('1'), n('3')]]]);
        expect(readExpression('D(x, x, 3)')).toEqual(['D', x, x, x, x]);
        expect(readExpression('solve([x + y = 5, x - y], [x, y])')).toEqual(
            ['Solve', ['List', ['Equal', ['Add', x, y], n('5')], ['Equal', ['Subtract', x, y], 0]], ['List', x, y]],
        );
    });

    it.each([
        ['1/2(3+5)', 'two ways'], ['1/2x', 'two ways'], ['1 ÷ 2x', 'two ways'], ['3 + 6/2(1+2)', 'two ways'], ['1/-2x', 'two ways'], ['x^2y', 'two ways'], ['e^-2x', 'two ways'],
        ['x y', 'Write every *'], ['5 of 240', 'Write every *'], ['[1, 2](3)', 'Write every *'], ['1 200', 'Write every *'], ['(2 + 3)4', 'Write every *'],
        ['mean([1,200, 1,300])', 'thousands separators'], ['1,234,567 + 1', 'thousands separators'],
        ['17 // 5 + 1', 'floor(a / b)'], ['15%(240)', '15/100 * 240'], ['15% of 240', '15/100 * 240'], ['\\frac{1}{2}', 'not LaTeX'], ['$5 * 3', 'currency'],
        ['|-3|', 'abs(x)'], ['sin(30°)', 'pi/180'], ['√2', 'sqrt(x)'], ['2 < 3', 'Comparisons'], ['{1, 2}', 'Unexpected "{"'],
        ['1 + 2; 3', 'one expression per call'], ['1 + 2\n3 + 4', 'one expression per call'], ['(1 + 2)\n(3 + 4)', 'one expression per call'],
        ['foo(3) * 0', 'Unknown function "foo"'], ['x(x + 1)', 'Unknown function "x"'], ['Math.sqrt(4)', 'Unexpected "."'],
        ['sin x', '"sin" is a function'], ['5 mod 3', '"mod" is a function'],
        ['sqrt(1, 2)', "can't take 2 values"], ['round()', "can't take 0 values"], ['integrate(x, x, 0)', 'integrate(f, x, from, to)'], ['sum(k, k, 1)', 'sum(f, k, from, to)'],
        ['solve(x = 1, 2)', 'name of its variable'], ['sum(1, 2, 3, 4)', 'name of its variable'], ['x + 1 = 2', 'solve(x^2 = 4, x)'],
        ['D(x^3, x, n)', 'has to be a number'], ['D(x^n, x, n)', 'D(D(f, x), y)'], ['D(x^3, x, 1000)', 'from 1 to 20'],
        ['solve([sin(x) = 0, y = 1], [x, y])', 'one at a time'], ['0xFF', 'in decimal'], ['6.02x10^23', '6.02 * 10^23'], ['x²3', 'Write every *'], ['max([1, 5], 9)', 'one list'],
        ['D(sinx, x)', 'sin(x)'], ['D(xlnx, x)', 'sin(x)'], ['100 / ln2', 'sin(x)'], ['D(x2, x)', 'x^2'],
        ['sqrt([[1, 2], [3, 4]])', 'of a matrix'], ['cbrt([[1, 2], [3, 4]])', 'of a matrix'],
        ['1 / round([[1, 2], [3, 4]])', 'a * inverse(b)'], ['[[1, 2], [3, 4]]^20e-1', 'whole number'],
        ['[[1, 2], [3, 4]] / [[1, 2], [3, 4]]', 'a * inverse(b)'], ['1/(2 * inverse([[1, 2], [3, 4]]))', 'a * inverse(b)'],
        ['[[1, 2], [3, 4]]^(1/2)', 'whole number'], ['2^[[1, 2], [3, 4]]', 'whole number'],
        ['D(xy, x)', 'x * y'], ['solve(ax^2 + bx + c = 0, x)', 'a * x'], ['5!!', '(5!)!'],
        ['', 'ends too early'], ['1 +', 'ends too early'], ['(1 + 2', 'Expected ")" at the end'], ['1 + 2)', 'Unexpected ")"'], ['(1, 2)', 'Expected ")" before ","'],
    ])('turns down %j, saying what to write: %s', (expression, hint) => {
        expect(() => readExpression(expression)).toThrow(hint);
    });

    it('tells thousands separators and hexadecimal numbers from other numbers', () => {
        for (const expression of ['max(1200,300)', 'max(1.5,300)', 'max(12, 300)', '10 * 0', 'solve(x_0 = 2, x_0)']) expect(() => readExpression(expression)).not.toThrow();

        expect(() => readExpression('max(0, 1,200)')).toThrow('thousands separators');
        expect(() => readExpression('1 + 0b11')).toThrow('in decimal');
    });

    it('needs no lookbehind, which WebKit before Safari 16.4 can not read', () => {
        const code = Object.values(SOURCES).join('\n').replace(/\/\/.*/g, '');

        expect(code).toContain('export function readExpression');
        expect(code).not.toMatch(/\(\?<[=!]/);
    });

    it('takes a quantity with a longer name', () => {
        for (const expression of ['solve(price * 1.2 = 100, price)', 'solve(cost * 1.2 = 100, cost)', '2 * tax + x_1', 'solve([x1 + x2 = 5, x1 - x2 = 1], [x1, x2])']) {
            expect(() => readExpression(expression)).not.toThrow();
        }
    });
});
