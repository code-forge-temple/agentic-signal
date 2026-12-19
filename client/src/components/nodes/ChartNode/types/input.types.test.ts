/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {ChartDataSchema} from './input.types';


// Past values in one line and a projection in another, as a model wrote it: each line has null where it has no value.
const PAST_AND_PROJECTION = {
    labels: ['2024', '2025', '2026', '2027', '2028'],
    datasets: [
        {label: 'Historical', data: [272.0, 287.4, 293.8, null, null], borderColor: 'blue'},
        {label: 'Projection', data: [null, null, 293.8, 311.7, 330.7], borderColor: 'orange'},
    ],
    title: 'Caffeine-Based Drinks Market',
};

describe('ChartDataSchema', () => {
    it('reads a null in a line\'s values as a gap, as Chart.js does', () => {
        expect(ChartDataSchema.safeParse(PAST_AND_PROJECTION).data).toEqual(PAST_AND_PROJECTION);
        expect(ChartDataSchema.safeParse({labels: ['Mon', 'Tue', 'Wed'], data: [1, null, 3]}).success).toBe(true);
    });

    it('still refuses a value that is neither a number nor null', () => {
        expect(ChartDataSchema.safeParse({labels: ['Mon', 'Tue'], data: [1, 'two']}).success).toBe(false);
        expect(ChartDataSchema.safeParse({labels: ['Mon'], datasets: [{data: ['1']}]}).success).toBe(false);
    });
});
