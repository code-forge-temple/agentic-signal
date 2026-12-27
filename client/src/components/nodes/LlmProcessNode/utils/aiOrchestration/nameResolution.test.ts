/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {resolveName} from './nameResolution';


describe('resolveName', () => {
    it('matches exactly, then in any case, then by letters and digits alone', () => {
        const known = ['searchWeb', 'plan-b.md'];

        expect([resolveName('searchWeb', known), resolveName('SEARCHWEB', known), resolveName('Plan B.md', known), resolveName('other', known)]).toEqual([
            {name: 'searchWeb', tier: 'exact'}, {name: 'searchWeb', tier: 'case-insensitive'}, {name: 'plan-b.md', tier: 'normalized'}, null,
        ]);
    });

    it('compares the letters of every alphabet, and accents however they are written', () => {
        expect(resolveName('合同 二.pdf', ['合同一.pdf', '合同二.pdf'])?.name).toBe('合同二.pdf');
        expect(resolveName('договор 2.pdf', ['счёт-2.pdf'])).toBeNull();
        expect(resolveName('r\u00e9sum\u00e9.pdf', ['re\u0301sume\u0301.pdf'])?.name).toBe('re\u0301sume\u0301.pdf');
    });

    it('takes a name that is known twice, as of two tools of one kind', () => {
        expect(resolveName('duck duck go search', ['duckDuckGoSearch', 'duckDuckGoSearch'])?.name).toBe('duckDuckGoSearch');
    });

    it('takes none when several names have the same letters', () => {
        expect(resolveName('plan 1.md', ['plan-1.md', 'plan_1.md'])).toBeNull();
        expect(resolveName('...', ['---'])).toBeNull();
        expect(resolveName('PLAN.md', ['Plan.md', 'plan.md'])).toBeNull();
    });
});
