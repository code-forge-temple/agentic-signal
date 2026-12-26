/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {hasDrawing, imageArea, OperationCodes} from './pageDrawing';


const NAMES = [
    'save', 'restore', 'transform', 'beginGroup', 'endGroup', 'paintFormXObjectBegin', 'paintFormXObjectEnd', 'beginAnnotation', 'endAnnotation',
    'paintImageXObject', 'paintInlineImageXObject', 'paintImageMaskXObject', 'paintImageMaskXObjectGroup', 'paintInlineImageXObjectGroup',
    'paintImageXObjectRepeat', 'paintImageMaskXObjectRepeat', 'constructPath', 'endPath', 'shadingFill', 'showText', 'fill',
    'paintSolidColorImageMask', 'setFillColorN',
] as const;
const OPS = Object.fromEntries(NAMES.map((name, code) => [name, code + 1])) as unknown as OperationCodes;

type Step = [typeof NAMES[number], unknown?];

const steps = (...list: Step[]) => ({fnArray: list.map(([name]) => OPS[name]), argsArray: list.map(([, args]) => args ?? null)}) as Parameters<typeof imageArea>[0];
const area = (...list: Step[]) => imageArea(steps(...list), OPS);

describe('imageArea', () => {
    it('adds up the strips a scan is saved as, each scaled by the transformations around it', () => {
        const strip: Step[] = [['save'], ['transform', [500, 0, 0, 100, 40, 40]], ['paintImageXObject'], ['restore']];

        expect(area(...strip, ...strip)).toBe(100_000);
        expect(area(['transform', [0.5, 0, 0, 0.5, 0, 0]], ...strip)).toBe(12_500);
    });

    it('counts a fax-style scan, a mask, and one turned on its side', () => {
        expect(area(['save'], ['transform', [500, 0, 0, 700, 0, 0]], ['paintImageMaskXObject'], ['restore'])).toBe(350_000);
        expect(area(['transform', [0, 500, -700, 0, 0, 0]], ['paintImageMaskXObject'])).toBe(350_000);
    });

    it('counts images inside forms, groups and annotations, and nothing after they end twice', () => {
        const half = [0.5, 0, 0, 0.5, 0, 0];
        const image: Step[] = [['save'], ['transform', [100, 0, 0, 100, 0, 0]], ['paintImageXObject'], ['restore']];

        expect(area(['beginGroup', [{matrix: half}]], ['paintFormXObjectBegin', [half, null]], ...image, ['paintFormXObjectEnd'], ['endGroup'], ...image)).toBe(12_500);
        expect(area(['beginAnnotation', ['id', [], half, half]], ...image, ['endAnnotation'])).toBe(625);
        expect(area(['transform', half], ['beginAnnotation', ['id', [], half, null]], ...image, ['endAnnotation'], ...image)).toBe(5000);
    });

    it('counts the images pdf.js puts into one step', () => {
        const strips = [{transform: [500, 0, 0, 10, 0, 0]}, {transform: [500, 0, 0, 20, 0, 0]}];

        expect(area(['paintImageMaskXObjectGroup', [strips]])).toBe(15_000);
        expect(area(['paintInlineImageXObjectGroup', [{}, strips]])).toBe(15_000);
        expect(area(['paintImageXObjectRepeat', ['img', 10, 20, [0, 0, 5, 5]]])).toBe(400);
        expect(area(['paintImageMaskXObjectRepeat', ['img', 10, 0, 0, 20, [0, 0, 5, 5]]])).toBe(400);
    });
});

describe('imageArea of a pattern', () => {
    it('is more than any page when a shape is filled with an image, and nothing for a pattern of lines or a colour', () => {
        const pattern = (...list: Step[]): Step => ['setFillColorN', ['TilingPattern', null, steps(...list)]];

        expect(area(pattern(['transform', [595, 0, 0, 842, 0, 0]], ['paintImageXObject']), ['constructPath', [OPS.fill]])).toBe(Infinity);
        expect(area(pattern(['constructPath', [OPS.fill]]), ['constructPath', [OPS.fill]])).toBe(0);
        expect(area(['setFillColorN', ['#ff0000']])).toBe(0);
    });
});

describe('hasDrawing', () => {
    it('is true for an image, a mask or a drawn line, not for text and a path that only clips', () => {
        const draws = (...list: Step[]) => hasDrawing(steps(...list), OPS);

        expect(draws(['paintImageMaskXObject'])).toBe(true);
        expect(draws(['constructPath', [OPS.fill]])).toBe(true);
        expect(draws(['shadingFill'])).toBe(true);
        expect(draws(['paintSolidColorImageMask'])).toBe(true);
        expect(draws(['showText'], ['constructPath', [OPS.endPath]])).toBe(false);
    });
});
