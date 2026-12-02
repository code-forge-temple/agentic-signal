/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import jsonata from 'jsonata';
import trials from './builtin/trials.json';


const expression = (id: string) => trials.nodes.find(node => node.id === id)?.data.jsonataExpression ?? '';
const SEARCH_URL = expression('trials-url');
const REPORT = expression('trials-report');

type Search = {condition: string; treatment: string; location: string; recruitingOnly: boolean; phase: number};

const SEARCH: Search = {condition: 'asthma', treatment: '', location: '', recruitingOnly: false, phase: 0};

const urlFor = async (search: Partial<Search>) => new URL(((await jsonata(SEARCH_URL).evaluate({...SEARCH, ...search})) as {url: string}).url);

type Study = {id: string; title: string; phases?: string[]; status: string; countries?: string[]; start?: string; sponsor?: string};

// A study as ClinicalTrials.gov returns it for the fields the search asks for.
const study = ({id, title, phases, status, countries = [], start, sponsor}: Study) => ({
    protocolSection: {
        identificationModule: {nctId: id, briefTitle: title},
        statusModule: {overallStatus: status, ...(start ? {startDateStruct: {date: start}} : {})},
        ...(sponsor ? {sponsorCollaboratorsModule: {leadSponsor: {name: sponsor}}} : {}),
        ...(phases ? {designModule: {phases}} : {}),
        ...(countries.length ? {contactsLocationsModule: {locations: countries.map(country => ({country}))}} : {}),
    },
});
const reportOf = (studies: unknown[], totalCount = studies.length) => jsonata(REPORT).evaluate({studies, totalCount}) as Promise<string>;

const HEADER = '| Trial | Phase | Status | Countries | Start | Sponsor |\n|---|---|---|---|---|---|';
const CLOSING = 'Data: ClinicalTrials.gov. Each trial\'s page says who can join and whom to contact. Ask a doctor before taking part.';

describe('/trials search', () => {
    it('asks only for the fields the report shows, and the total, for the condition', async () => {
        const url = await urlFor({});

        expect(`${url.origin}${url.pathname}`).toBe('https://clinicaltrials.gov/api/v2/studies');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            'pageSize': '10',
            'countTotal': 'true',
            'fields': 'NCTId,BriefTitle,OverallStatus,Phase,StartDate,LeadSponsorName,LocationCountry',
            'query.cond': 'asthma',
        });
    });

    it('adds the treatment, the place, recruiting only and the phase when the input names them', async () => {
        const url = await urlFor({condition: ' asthma ', treatment: 'dupilumab', location: 'Germany', recruitingOnly: true, phase: 3});

        expect(Object.fromEntries(url.searchParams)).toMatchObject({
            'query.cond': 'asthma',
            'query.intr': 'dupilumab',
            'query.locn': 'Germany',
            'filter.overallStatus': 'RECRUITING',
            'filter.advanced': 'AREA[Phase]PHASE3',
        });
    });

    it('leaves out a blank treatment or place, and a phase that isn\'t 1 to 4', async () => {
        const params = [...(await urlFor({treatment: '  ', location: '', phase: 7})).searchParams.keys()];

        expect(params).toEqual(['pageSize', 'countTotal', 'fields', 'query.cond']);
    });

    it('fails with an example when the model found no condition', async () => {
        await expect(jsonata(SEARCH_URL).evaluate({...SEARCH, condition: ''})).rejects.toMatchObject({message: 'Name a condition to search for, e.g. asthma.'});
    });
});

describe('/trials report', () => {
    it('shows each trial as a row linked to its page, with its phases, status in words and countries', async () => {
        const report = await reportOf([
            study({
                id: 'NCT01', title: 'Dupilumab | asthma', phases: ['PHASE2', 'PHASE3'], status: 'RECRUITING',
                countries: ['Germany', 'Germany', 'France', 'Spain', 'Italy', 'Poland', 'Austria'], start: '2024-03', sponsor: 'Sanofi',
            }),
            study({id: 'NCT02', title: 'Early look', phases: ['EARLY_PHASE1'], status: 'ACTIVE_NOT_RECRUITING', countries: ['Japan'], start: '2025-01-15'}),
            study({id: 'NCT03', title: 'Registry', status: 'SOME_NEW_STATUS'}),
        ], 18);

        expect(report.split('\n\n')).toEqual([
            'ClinicalTrials.gov found 18 trials; the first 3:',
            [
                HEADER,
                '| [Dupilumab / asthma](https://clinicaltrials.gov/study/NCT01) | 2/3 | recruiting | Germany, France, Spain, Italy +2 | 2024-03 | Sanofi |',
                '| [Early look](https://clinicaltrials.gov/study/NCT02) | early 1 | active, not recruiting | Japan | 2025-01-15 | – |',
                '| [Registry](https://clinicaltrials.gov/study/NCT03) | – | SOME_NEW_STATUS | – | – | – |',
            ].join('\n'),
            CLOSING,
        ]);
    });

    it('gives the count alone when it shows every trial found', async () => {
        expect((await reportOf([study({id: 'NCT01', title: 'One', status: 'COMPLETED'})])).split('\n\n')[0]).toBe('ClinicalTrials.gov found 1 trial:');
    });

    it('says so when nothing was found', async () => {
        expect(await reportOf([], 0)).toBe('ClinicalTrials.gov found no trials for this search.');
    });
});
