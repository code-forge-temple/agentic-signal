/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import jsonata from 'jsonata';
import biomedicalPapers from './builtin/biomedical-papers.json';


const expression = (id: string) => biomedicalPapers.nodes.find(node => node.id === id)?.data.jsonataExpression ?? '';
const SEARCH_URL = expression('papers-url');
const REPORT = expression('papers-report');

type Search = {query: string; sinceYear: number; lastYears: number; newestFirst: boolean};

const SEARCH: Search = {query: '(semaglutide OR Ozempic) AND "heart failure"', sinceYear: 0, lastYears: 0, newestFirst: false};
const THIS_YEAR = new Date().getUTCFullYear();

const urlFor = async (search: Partial<Search>) => new URL(((await jsonata(SEARCH_URL).evaluate({...SEARCH, ...search})) as {url: string}).url);

const paper = (extra: Record<string, unknown>) => ({
    id: '1', source: 'MED', title: 'A trial', authorString: 'Smith J.', pubYear: '2023', abstractText: 'Text.', ...extra,
});
const reply = (result: unknown[], hitCount = result.length, sort = '') => ({hitCount, request: {queryString: 'TITLE_ABS:(semaglutide)', sort}, resultList: {result}});
const reportOf = (searchReply: unknown) => jsonata(REPORT).evaluate(searchReply) as Promise<string>;

const FOUND = 'Europe PMC searched titles and abstracts for `TITLE_ABS:(semaglutide)` and found';

describe('/biomedical-papers search', () => {
    it('searches the topic in titles and abstracts, most relevant first, with no year limit', async () => {
        const url = await urlFor({});

        expect(`${url.origin}${url.pathname}`).toBe('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            resultType: 'core', format: 'json', pageSize: '8', query: 'TITLE_ABS:((semaglutide OR Ozempic) AND "heart failure")',
        });
    });

    it('keeps the papers from a year on, up to next year, since a journal issue can carry its date', async () => {
        expect((await urlFor({sinceYear: 2023})).searchParams.get('query')).toMatch(new RegExp(` AND PUB_YEAR:\\[2023 TO ${THIS_YEAR + 1}\\]$`));
    });

    it('counts "the last N years" from this year, and takes a named year over them', async () => {
        expect((await urlFor({lastYears: 5})).searchParams.get('query')).toContain(`PUB_YEAR:[${THIS_YEAR - 4} TO ${THIS_YEAR + 1}]`);
        expect((await urlFor({lastYears: 5, sinceYear: 2020})).searchParams.get('query')).toContain(`PUB_YEAR:[2020 TO ${THIS_YEAR + 1}]`);
    });

    it('sorts by publication date only when asked for the newest', async () => {
        expect((await urlFor({newestFirst: true})).searchParams.get('sort')).toBe('P_PDATE_D desc');
    });

    it('fails with an example when the model found no topic', async () => {
        await expect(jsonata(SEARCH_URL).evaluate({...SEARCH, query: '  '})).rejects.toMatchObject({
            message: 'Name a topic to search for, e.g. semaglutide and heart failure.',
        });
    });
});

describe('/biomedical-papers report', () => {
    it('lists each paper with its authors, journal, year and a link: PubMed, else the DOI, else Europe PMC', async () => {
        const report = await reportOf(reply([
            paper({
                pmid: '37622681', doi: '10.1056/x', title: '<i>Semaglutide</i> in  HFpEF',
                authorString: 'Kosiborod MN, Abildstrøm SZ, Borlaug BA, Butler J.', journalInfo: {journal: {title: 'N Engl J Med'}},
                abstractText: '<h4>Background</h4>Obesity raises HbA<sub>1c</sub>.',
            }),
            paper({id: 'PPR1', source: 'PPR', doi: '10.1101/y', abstractText: undefined}),
            paper({id: 'PMC9', source: 'PMC', authorString: undefined, pubYear: undefined}),
        ], 364));

        expect(report.split('\n\n')).toEqual([
            `${FOUND} 364 papers. The 3 most relevant:`,
            '### 1. Semaglutide in HFpEF\nKosiborod MN, Abildstrøm SZ, Borlaug BA et al. · *N Engl J Med* · 2023 · [PubMed 37622681](https://pubmed.ncbi.nlm.nih.gov/37622681/)',
            'Background Obesity raises HbA1c.',
            '### 2. A trial\nSmith J · preprint, not peer-reviewed · 2023 · [DOI 10.1101/y](https://doi.org/10.1101/y)',
            'No abstract.',
            '### 3. A trial\n[Europe PMC](https://europepmc.org/article/PMC/PMC9)',
            'Text.',
            'Source: Europe PMC (europepmc.org).',
        ]);
    });

    it('cuts a long abstract at 1000 characters and marks the cut', async () => {
        const abstract = (await reportOf(reply([paper({abstractText: 'word '.repeat(300)})]))).split('\n\n')[2];

        expect(abstract).toHaveLength(1001);
        expect(abstract.endsWith('…')).toBe(true);
    });

    it('says "newest" when sorted by date, and adds no count of its own when it lists every paper found', async () => {
        expect((await reportOf(reply([paper({}), paper({})], 50, 'P_PDATE_D desc'))).split('\n\n')[0]).toBe(`${FOUND} 50 papers. The 2 newest:`);
        expect((await reportOf(reply([paper({})]))).split('\n\n')[0]).toBe(`${FOUND} 1 paper.`);
    });

    it('says so when nothing was found', async () => {
        expect(await reportOf(reply([]))).toBe(`${FOUND} no papers.`);
    });
});
