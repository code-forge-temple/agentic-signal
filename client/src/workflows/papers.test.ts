/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import jsonata from 'jsonata';
import papers from './builtin/papers.json';


const expression = (id: string) => papers.nodes.find(node => node.id === id)?.data.jsonataExpression ?? '';
const SEARCH_URL = expression('papers-url');
const REPORT = expression('papers-report');

type Search = {query: string; sinceYear: number; lastYears: number; newestFirst: boolean};
type Request = {url: string; dataType: string; search: {terms: string; from: number; newestFirst: boolean}};

const SEARCH: Search = {query: '(transformer OR "large language model") AND "weather forecasting"', sinceYear: 0, lastYears: 0, newestFirst: false};
const THIS_YEAR = new Date().getUTCFullYear();
const RESEARCH_ONLY = 'type:article|review|preprint|conference-paper|book|book-chapter|dissertation|report,is_retracted:false';

const requestFor = (search: Partial<Search>) => jsonata(SEARCH_URL).evaluate({...SEARCH, ...search}) as Promise<Request>;
const urlFor = async (search: Partial<Search>) => new URL((await requestFor(search)).url);

const work = (extra: Record<string, unknown>) => ({
    id: 'https://openalex.org/W1', type: 'article', display_name: 'A study', publication_year: 2024, cited_by_count: 0,
    authorships: [{author: {display_name: 'Ada Lovelace'}}], primary_location: {source: {display_name: 'Journal'}}, ...extra,
});
const reply = (results: unknown[], meta: Record<string, unknown> = {}) => ({meta: {count: results.length, ...meta}, results});
const searched = (search: Partial<Request['search']> = {}): Request => ({
    url: 'https://api.openalex.org/works', dataType: 'json', search: {terms: 'qubits', from: 0, newestFirst: false, ...search},
});

// The Aggregator passes on the request and OpenAlex's reply, in the order they arrived.
const reportOf = (...inputs: unknown[]) => jsonata(REPORT).evaluate(inputs) as Promise<string>;
const firstLine = async (...inputs: unknown[]) => (await reportOf(...inputs)).split('\n\n')[0];

const FOUND = 'OpenAlex searched titles and abstracts for `qubits`';

describe('/papers search', () => {
    it('searches titles and abstracts for research works that weren\'t retracted, most relevant first, asking only for the fields the report shows', async () => {
        const url = await urlFor({});

        expect(`${url.origin}${url.pathname}`).toBe('https://api.openalex.org/works');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            'per-page': '8',
            'search.title_and_abstract': SEARCH.query,
            'filter': RESEARCH_ONLY,
            'select': 'id,doi,display_name,publication_year,type,primary_location,authorships,abstract_inverted_index,cited_by_count',
        });
    });

    it('keeps the works from a year on, up to next year, since a journal issue can carry its date', async () => {
        expect((await urlFor({sinceYear: 2023})).searchParams.get('filter')).toBe(`${RESEARCH_ONLY},publication_year:2023-${THIS_YEAR + 1}`);
    });

    it('counts "the last N years" from this year, and takes a named year over them', async () => {
        expect((await urlFor({lastYears: 5})).searchParams.get('filter')).toContain(`publication_year:${THIS_YEAR - 4}-${THIS_YEAR + 1}`);
        expect((await urlFor({lastYears: 5, sinceYear: 2020})).searchParams.get('filter')).toContain(`publication_year:2020-${THIS_YEAR + 1}`);
    });

    it('sorts by publication date only when asked for the newest', async () => {
        expect((await urlFor({newestFirst: true})).searchParams.get('sort')).toBe('publication_date:desc');
    });

    it('passes the search on, so the report can say what was searched', async () => {
        expect((await requestFor({query: ' qubits ', sinceYear: 2023, newestFirst: true})).search).toEqual({terms: 'qubits', from: 2023, newestFirst: true});
    });

    it('fails with an example when the model found no topic', async () => {
        await expect(requestFor({query: ''})).rejects.toMatchObject({message: 'Name a topic to search for, e.g. transformers for weather forecasting.'});
    });
});

describe('/papers report', () => {
    it('lists each work with its authors, venue, kind, year, citations and a link: the DOI, else its page, else OpenAlex', async () => {
        const report = await reportOf(searched({from: 2023}), reply([
            work({
                doi: 'https://doi.org/10.1088/x', display_name: 'Quantum <i>computing</i>', cited_by_count: 1821,
                authorships: ['Ada Lovelace', 'Alan Turing', 'Grace Hopper', 'Edsger Dijkstra'].map(name => ({author: {display_name: name}})),
                abstract_inverted_index: {of: [2], The: [0], theory: [1], '<b>qubits</b>.': [3]},
            }),
            work({type: 'preprint', cited_by_count: 1, primary_location: {source: {display_name: 'arXiv'}, landing_page_url: 'https://arxiv.org/abs/1'}}),
            work({id: 'https://openalex.org/W3', type: 'conference-paper', authorships: [], publication_year: null, primary_location: {source: {display_name: 'NeurIPS'}}}),
        ], {count: 537}));

        expect(report.split('\n\n')).toEqual([
            `${FOUND}, published 2023 or later, and found 537 works. The 3 most relevant:`,
            '### 1. Quantum computing\nAda Lovelace, Alan Turing, Grace Hopper et al. · *Journal* · 2024 · cited 1,821 times · [DOI 10.1088/x](https://doi.org/10.1088/x)',
            'The theory of qubits.',
            '### 2. A study\nAda Lovelace · arXiv preprint, not peer-reviewed · 2024 · cited once · [Link](https://arxiv.org/abs/1)',
            'No abstract.',
            '### 3. A study\n*NeurIPS*, conference paper · [OpenAlex](https://openalex.org/W3)',
            'No abstract.',
            'Source: OpenAlex (openalex.org).',
        ]);
    });

    it('reads the request and the reply whichever arrived first', async () => {
        const results = reply([work({})]);

        expect(await reportOf(results, searched())).toBe(await reportOf(searched(), results));
    });

    it('cuts a long abstract at 1000 characters and marks the cut', async () => {
        const abstract = (await reportOf(searched(), reply([work({abstract_inverted_index: {word: Array.from({length: 300}, (_, at) => at)}})]))).split('\n\n')[2];

        expect(abstract).toHaveLength(1001);
        expect(abstract.endsWith('…')).toBe(true);
    });

    it('says "newest" when sorted by date, adds no count of its own when it lists every work found, and says when the search ran out of time', async () => {
        expect(await firstLine(searched({newestFirst: true}), reply([work({}), work({})], {count: 50}))).toBe(`${FOUND} and found 50 works. The 2 newest:`);
        expect(await firstLine(searched(), reply([work({})]))).toBe(`${FOUND} and found 1 work.`);
        expect(await firstLine(searched(), reply([work({})], {timed_out: true}))).toBe(`${FOUND} and found 1 work. The search ran out of time, so there may be more.`);
    });

    it('says so when nothing was found', async () => {
        expect(await reportOf(searched(), reply([]))).toBe(`${FOUND} and found no works.`);
    });
});
