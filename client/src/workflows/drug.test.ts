/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import jsonata from 'jsonata';
import drug from './builtin/drug.json';


const expression = (id: string) => drug.nodes.find(node => node.id === id)?.data.jsonataExpression ?? '';
const LABEL_URL = expression('label-url');
const REACTIONS_URL = expression('reactions-url');
const REPORT = expression('drug-report');

const urlOf = async (urlExpression: string, genericName: string) => new URL(((await jsonata(urlExpression).evaluate({genericName})) as {url: string}).url);

const labelReply = (label: Record<string, unknown>, total = 1) => ({meta: {results: {total}}, results: [{set_id: 'abc', ...label}]});
const REACTIONS = {meta: {results: {total: 2}}, results: [{term: 'NAUSEA', count: 22000}, {term: 'VOMITING', count: 15000}]};

// The Aggregator passes on the model's answer and both replies, in the order they arrived: a reply is null when openFDA
// has nothing for the name (a 404).
const reportOf = (...inputs: unknown[]) => jsonata(REPORT).evaluate(inputs) as Promise<string>;
const ASKED = {genericName: ' semaglutide '};

const SIDE_EFFECTS = [
    '### Most reported side effects',
    'Reports to the FDA in which semaglutide was among the medicines taken. A report doesn\'t prove the medicine caused it.',
    '| Reaction | Reports |\n|---|---|\n| nausea | 22000 |\n| vomiting | 15000 |',
];

describe('/drug lookups', () => {
    it('asks for a label with exactly this generic name, and for the reactions reported with it', async () => {
        const label = await urlOf(LABEL_URL, ' Semaglutide ');
        const reactions = await urlOf(REACTIONS_URL, ' Semaglutide ');

        expect(`${label.origin}${label.pathname}`).toBe('https://api.fda.gov/drug/label.json');
        expect(Object.fromEntries(label.searchParams)).toEqual({limit: '1', search: 'openfda.generic_name.exact:"SEMAGLUTIDE"'});
        expect(`${reactions.origin}${reactions.pathname}`).toBe('https://api.fda.gov/drug/event.json');
        expect(Object.fromEntries(reactions.searchParams)).toEqual({
            count: 'patient.reaction.reactionmeddrapt.exact', limit: '10', search: 'patient.drug.openfda.generic_name:"Semaglutide"',
        });
    });

    it('leaves out quotes the model copied, which would break openFDA\'s quoted search', async () => {
        expect((await urlOf(LABEL_URL, '"Zyx"')).searchParams.get('search')).toBe('openfda.generic_name.exact:"ZYX"');
        expect((await urlOf(REACTIONS_URL, '"Zyx"')).searchParams.get('search')).toBe('patient.drug.openfda.generic_name:"Zyx"');
    });

    it.each(['', ' none ', '""'])('fails with an example when the model found no medicine (%j)', async (genericName) => {
        const message = 'Name a medicine to look up, e.g. ibuprofen.';

        await expect(jsonata(LABEL_URL).evaluate({genericName})).rejects.toMatchObject({message});
        await expect(jsonata(REACTIONS_URL).evaluate({genericName})).rejects.toMatchObject({message});
    });
});

describe('/drug report', () => {
    const OZEMPIC = labelReply({
        adverse_reactions: [`The most common adverse reactions are ${'nausea, '.repeat(100)}`],
        openfda: {generic_name: ['SEMAGLUTIDE'], brand_name: ['Ozempic', 'Ozempic'], route: ['SUBCUTANEOUS'], product_type: ['HUMAN PRESCRIPTION DRUG']},
        boxed_warning: ['WARNING: RISK OF <b>THYROID C-CELL TUMORS</b>'],
        indications_and_usage: ['1 INDICATIONS AND USAGE', 'Ozempic is indicated to lower blood sugar.'],
    }, 3);

    it('gives the label\'s sections in a fixed order, shortened, then the most reported reactions and where it all comes from', async () => {
        const parts = (await reportOf(ASKED, OZEMPIC, REACTIONS)).split('\n\n');
        const labelSideEffects = parts[7];

        expect(parts.slice(0, 7)).toEqual([
            '## Semaglutide',
            'Brand on this label: Ozempic · Route: subcutaneous · Type: human prescription drug',
            '### Boxed warning',
            'WARNING: RISK OF THYROID C-CELL TUMORS',
            '### Uses',
            '1 INDICATIONS AND USAGE Ozempic is indicated to lower blood sugar.',
            '### Side effects on the label',
        ]);
        expect(labelSideEffects).toHaveLength(701);
        expect(labelSideEffects.endsWith('…')).toBe(true);
        expect(parts.slice(8)).toEqual([
            ...SIDE_EFFECTS,
            'Data: openFDA (US Food and Drug Administration), one of 3 labels for this medicine. Not medical advice: ask a doctor or pharmacist.',
        ]);
    });

    it('reads the answer and the replies whichever arrived first', async () => {
        expect(await reportOf(REACTIONS, ASKED, OZEMPIC)).toBe(await reportOf(ASKED, OZEMPIC, REACTIONS));
        expect(await reportOf(REACTIONS, null, ASKED)).toBe(await reportOf(ASKED, null, REACTIONS));
    });

    it('shows an over-the-counter label\'s own sections, and leaves out the line about brand and route when the label has none', async () => {
        const label = labelReply({
            openfda: {generic_name: ['SEMAGLUTIDE']},
            purpose: ['Purpose Pain reliever'],
            do_not_use: ['Do not use right before heart surgery'],
            stop_use: ['Stop use if you feel faint'],
        });

        expect((await reportOf(ASKED, label, REACTIONS)).split('\n\n')).toEqual([
            '## Semaglutide',
            '### Purpose',
            'Purpose Pain reliever',
            '### Do not use',
            'Do not use right before heart surgery',
            '### Stop use and ask a doctor',
            'Stop use if you feel faint',
            ...SIDE_EFFECTS,
            'Data: openFDA (US Food and Drug Administration), the only label for this medicine. Not medical advice: ask a doctor or pharmacist.',
        ]);
    });

    it('says when openFDA has no US label, and still shows the reported side effects', async () => {
        expect((await reportOf(ASKED, null, REACTIONS)).split('\n\n')).toEqual([
            '## Semaglutide',
            'openFDA has no US label for semaglutide: it may not be sold in the US, or go by another name there.',
            ...SIDE_EFFECTS,
            'Data: openFDA (US Food and Drug Administration), side-effect reports only. Not medical advice: ask a doctor or pharmacist.',
        ]);
    });

    it('says when no reports name the medicine', async () => {
        expect((await reportOf(ASKED, labelReply({openfda: {generic_name: ['SEMAGLUTIDE']}}), null)).split('\n\n')).toEqual([
            '## Semaglutide',
            '### Most reported side effects',
            'No reports to the FDA name semaglutide.',
            'Data: openFDA (US Food and Drug Administration), the only label for this medicine. Not medical advice: ask a doctor or pharmacist.',
        ]);
    });

    it.each(['zzqx', ' "zzqx" '])('names what was searched, without quotes, when openFDA has neither a label nor reports (%j)', async (genericName) => {
        expect(await reportOf({genericName}, null, null))
            .toBe('openFDA has no US label and no side-effect reports for `zzqx`: it may not be sold in the US, or go by another name there.');
    });
});
