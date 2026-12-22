/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {blockCardFor, cardForModel, cardProblemNote, chatCardsPrompt, hasCardBlock, isMarkedCard, readCardBlock, resultCards} from './cards';
import {CHART_CARD} from './chart/chartCardType';
import {NEAR_TOKYO} from './earthquake/earthquake.test-utils';
import {FLIGHT_CARD} from './flight/flightCardType';
import {STRUCTURE_CARD} from './structure/structureCardType';


const OHLC = {labels: ['Mon', 'Tue'], datasets: [{label: 'Close', data: [230.5, 228.1]}], title: 'TSLA'};
const chart = (data: unknown) => ({card: 'chart', data});

const FLIGHT = {
    flight: 'BA117',
    callsign: 'BAW117',
    airline: 'British Airways',
    from: {icao: 'EGLL', iata: 'LHR', city: 'London', name: 'London Heathrow Airport', lat: 51.4706, lng: -0.46194, utcOffsetMinutes: 0},
    to: {icao: 'KJFK', iata: 'JFK', city: 'New York', name: 'John F Kennedy International Airport', lat: 40.6398, lng: -73.7789, utcOffsetMinutes: -300},
    checkedAt: Date.UTC(2026, 11, 16, 10),
};

const INSULIN = {source: 'alphafold', id: 'P01308', name: 'Insulin'};
const structure = (data: unknown) => ({card: 'structure', data});
const structureLine = (what: string) => ({card: 'structure', data: `A 3D view of ${what} is drawn under your reply.`});

describe('resultCards', () => {
    it('draws a result marked as a chart card, from the command that gave it', () => {
        expect(resultCards(chart(OHLC), 'stock')).toEqual([{type: 'chart', data: OHLC, command: 'stock'}]);
    });

    it('finds each card among an Aggregator\'s outputs, in their order', () => {
        expect(resultCards(['Bearish below 230.', chart(OHLC), chart([1, 2])], 'stock')).toEqual([
            {type: 'chart', data: OHLC, command: 'stock'},
            {type: 'chart', data: [1, 2], command: 'stock'},
        ]);
    });

    it('draws nothing that isn\'t marked as a card, however much it looks like a chart', () => {
        for (const payload of [OHLC, [1, 2, 3], ['Bearish below 230.', OHLC], 'Bearish below 230.', null]) {
            expect(resultCards(payload, 'x')).toEqual([]);
        }
    });

    it('looks no deeper than an array\'s elements', () => {
        expect(resultCards({result: chart(OHLC)}, 'x')).toEqual([]);
        expect(resultCards([[chart(OHLC)], 'text'], 'x')).toEqual([]);
    });

    it('keeps a card whose data its card can\'t read, to say so', () => {
        expect(resultCards(['text', chart({findings: ['a']})], 'x')).toEqual([{type: 'chart', problem: 'unreadable'}]);
    });

    it('takes a part naming a card the chat doesn\'t know for data, as another API\'s records may look', () => {
        expect(resultCards([{card: 'visa', data: {last4: '4242'}}, {card: 'map', data: {}}], 'x')).toEqual([]);
        expect(resultCards({card: 'visa', data: {last4: '4242'}}, 'x')).toEqual([]);
    });

    it('draws a structure card after /protein\'s report', () => {
        expect(resultCards(['## Insulin (INS)', structure(INSULIN)], 'protein')).toEqual([{type: 'structure', data: INSULIN, command: 'protein'}]);
    });

    it('can\'t draw a structure whose id isn\'t in its source\'s form', () => {
        expect(resultCards(['text', structure({source: 'alphafold', id: 'AF-P01308-F1'})], 'x')).toEqual([{type: 'structure', problem: 'unreadable'}]);
    });

    it('draws a flight card from the /flight result', () => {
        expect(resultCards({card: 'flight', data: FLIGHT}, 'flight')).toEqual([{type: 'flight', data: FLIGHT, command: 'flight'}]);
    });

    it('draws an earthquake card from the /earthquake result', () => {
        expect(resultCards({card: 'earthquake', data: NEAR_TOKYO}, 'earthquake')).toEqual([{type: 'earthquake', data: NEAR_TOKYO, command: 'earthquake'}]);
    });

    it('reads a card\'s type whatever its case', () => {
        expect(resultCards({card: 'Chart', data: [1, 2]}, 'x')).toEqual([{type: 'Chart', data: [1, 2], command: 'x'}]);
    });
});

describe('isMarkedCard', () => {
    it('takes a part as a card only when it names a card the chat knows and has data', () => {
        expect(isMarkedCard({card: 'chart', data: null})).toBe(true);
        expect(isMarkedCard({card: 'visa', data: {}})).toBe(false);
        expect(isMarkedCard({card: 'chart'})).toBe(false);
        expect(isMarkedCard({card: 7, data: []})).toBe(false);
        expect(isMarkedCard([{card: 'chart', data: []}])).toBe(false);
        expect(isMarkedCard('chart')).toBe(false);
    });
});

describe('cardProblemNote', () => {
    it('says why a result\'s card can\'t be drawn', () => {
        expect(cardProblemNote({type: 'chart', problem: 'unreadable'})).toBe('The result\'s chart card couldn\'t be drawn: its data isn\'t in a form it reads.');
    });
});

describe('cardForModel', () => {
    it('gives the model what a card gives it in place of its data: a flight\'s few lines', () => {
        const marked = {card: 'flight', data: FLIGHT};

        expect(cardForModel(marked)).toEqual({card: 'flight', data: FLIGHT_CARD.forModel?.(FLIGHT_CARD.read(FLIGHT)!)});
        expect(JSON.stringify(cardForModel(marked))).toContain('BA117 (British Airways, callsign BAW117), London LHR to New York JFK');
    });

    it('gives the model a few lines about an earthquake card\'s quakes, never the list', () => {
        const forModel = cardForModel({card: 'earthquake', data: NEAR_TOKYO}) as {card: string; data: string};

        expect(forModel.card).toBe('earthquake');
        expect(forModel.data).toMatch(/^3 earthquakes of M2\.5\+ within 300 km of Tokyo, Japan in the past 7 days, from EMSC/);
        expect(forModel.data).not.toContain('emsc-csem.org');
    });

    it('leaves a flight card it can\'t read as the result has it', () => {
        const broken = {card: 'flight', data: {flight: 'BA117'}};

        expect(cardForModel(broken)).toBe(broken);
    });

    it('gives the model one line for a structure card, never its file', () => {
        expect(cardForModel(structure(INSULIN))).toEqual(structureLine('Insulin (AlphaFold DB, P01308)'));
        expect(cardForModel(structure({source: 'pdb', id: '4INS', name: 'Insulin'}))).toEqual(structureLine('Insulin (PDB, 4INS)'));
        expect(cardForModel(structure({source: 'pubchem', id: 2519, name: 'Caffeine'}))).toEqual(structureLine('Caffeine (PubChem, CID 2519)'));
    });

    it('names a structure by its source and id alone when its data has no name', () => {
        expect(cardForModel(structure({source: 'pubchem', id: '2519'}))).toEqual(structureLine('PubChem CID 2519'));
    });

    it('leaves a card as the result has it when its card gives the model nothing else, or there is no such card', () => {
        const marked = chart({...OHLC, note: 'Closes this week'});

        expect(cardForModel(marked)).toBe(marked);
        expect(cardForModel({card: 'map', data: 1})).toEqual({card: 'map', data: 1});
    });
});

describe('card blocks', () => {
    it('are drawn only for a card the AI Buddy may write, whatever the language\'s case', () => {
        expect(blockCardFor('chart')).toBe(CHART_CARD);
        expect(blockCardFor('structure')).toBe(STRUCTURE_CARD);
        expect(hasCardBlock('```structure\n{"source": "pdb", "id": "4INS"}\n```')).toBe(true);
        expect(blockCardFor('flight')).toBeUndefined();
        expect(blockCardFor('earthquake')).toBeUndefined();
        expect(hasCardBlock('```flight\n{}\n```')).toBe(false);
        expect(blockCardFor('Chart')).toBe(CHART_CARD);
        expect(blockCardFor('json')).toBeUndefined();
        expect(blockCardFor(undefined)).toBeUndefined();
    });

    it('are read from their JSON', () => {
        expect(readCardBlock(CHART_CARD, JSON.stringify(OHLC), {forgiving: false})).toEqual(OHLC);
        expect(readCardBlock(CHART_CARD, '[3, 1, 2]', {forgiving: false})).toEqual([3, 1, 2]);
    });

    it('read a structure as its source writes the id', () => {
        expect(readCardBlock(STRUCTURE_CARD, '{"source": "PDB", "id": "4ins", "name": "Insulin"}', {forgiving: false})).toEqual({source: 'pdb', id: '4INS', name: 'Insulin'});
        expect(readCardBlock(STRUCTURE_CARD, JSON.stringify(structure(INSULIN)), {forgiving: false})).toEqual(INSULIN);
        expect(readCardBlock(STRUCTURE_CARD, '{"source": "pdb", "id": "insulin"}', {forgiving: true})).toBeUndefined();
    });

    it('are read from inside a card of their own type, as the AI Buddy may copy one from a result', () => {
        expect(readCardBlock(CHART_CARD, JSON.stringify(chart(OHLC)), {forgiving: false})).toEqual(OHLC);
        expect(readCardBlock(CHART_CARD, JSON.stringify({card: 'Chart', data: [1, 2]}), {forgiving: false})).toEqual([1, 2]);
        expect(readCardBlock(CHART_CARD, JSON.stringify({card: 'map', data: OHLC}), {forgiving: true})).toBeUndefined();
    });

    it('need the forgiving parser for JSON with a trailing comma', () => {
        const sloppy = '{"labels": ["a", "b"], "data": [1, 2],}';

        expect(readCardBlock(CHART_CARD, sloppy, {forgiving: false})).toBeUndefined();
        expect(readCardBlock(CHART_CARD, sloppy, {forgiving: true})).toEqual({labels: ['a', 'b'], data: [1, 2]});
    });

    it('give nothing when cut short, or when they hold nothing their card draws', () => {
        expect(readCardBlock(CHART_CARD, '{"labels": ["a", "b"], "data": [1,', {forgiving: false})).toBeUndefined();
        expect(readCardBlock(CHART_CARD, '{"findings": ["a"]}', {forgiving: true})).toBeUndefined();
        expect(readCardBlock(CHART_CARD, 'not a chart at all', {forgiving: true})).toBeUndefined();
        expect(readCardBlock(CHART_CARD, '[]', {forgiving: true})).toBeUndefined();
    });

    it('are found where a line opens one, not in the words in passing', () => {
        expect(hasCardBlock('The closes:\n\n```chart\n[1, 2, 3]\n```')).toBe(true);
        expect(hasCardBlock('```Chart\n[1, 2, 3]')).toBe(true);
        expect(hasCardBlock('~~~chart\n[1, 2, 3]\n~~~')).toBe(true);
        expect(hasCardBlock('```chart json\n[1, 2, 3]\n```')).toBe(true);
        expect(hasCardBlock('```chart-json\n[1, 2, 3]\n```')).toBe(true);
        expect(hasCardBlock('```json\n[1, 2, 3]\n```')).toBe(false);
        expect(hasCardBlock('```charts\n[1, 2, 3]\n```')).toBe(false);
        expect(hasCardBlock('```\ncode\n```\nChart of the results is not available.')).toBe(false);
        expect(hasCardBlock('a ```chart block, in passing')).toBe(false);
    });
});

describe('chatCardsPrompt', () => {
    it('shows the model how to write the cards it may write, and names nothing as drawn', () => {
        expect(chatCardsPrompt()).toBe(`${CHART_CARD.blockPrompt}${STRUCTURE_CARD.blockPrompt}`);
    });

    it('names the cards drawn under the reply, once each', () => {
        const prompt = chatCardsPrompt(resultCards([chart(OHLC), chart([1, 2, 3])], 'stock'));

        expect(prompt).toContain('## Under your reply\n\n- A chart of the result\'s data is already drawn under your reply');
        expect(prompt.match(/already drawn/g)).toHaveLength(1);
    });

    it('names a flight card drawn under the reply', () => {
        expect(chatCardsPrompt(resultCards({card: 'flight', data: FLIGHT}, 'flight'))).toContain('- A flight card is already drawn under your reply');
    });

    it('names a structure card drawn under the reply', () => {
        expect(chatCardsPrompt(resultCards(['text', structure(INSULIN)], 'protein'))).toContain('- A 3D view of the structure is already drawn under your reply');
    });

    it('names no card that can\'t be drawn', () => {
        expect(chatCardsPrompt(resultCards([{card: 'map', data: 1}, chart({})], 'x'))).not.toContain('Under your reply');
    });
});
