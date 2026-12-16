/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {blockCardFor, cardForModel, cardProblemNote, chatCardsPrompt, hasCardBlock, isMarkedCard, readCardBlock, resultCards} from './cards';
import {CHART_CARD} from './chart/chartCardType';


const OHLC = {labels: ['Mon', 'Tue'], datasets: [{label: 'Close', data: [230.5, 228.1]}], title: 'TSLA'};
const chart = (data: unknown) => ({card: 'chart', data});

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
    it('leaves a card as the result has it when its card gives the model nothing else, or there is no such card', () => {
        const marked = chart({...OHLC, note: 'Closes this week'});

        expect(cardForModel(marked)).toBe(marked);
        expect(cardForModel({card: 'map', data: 1})).toEqual({card: 'map', data: 1});
    });
});

describe('card blocks', () => {
    it('are drawn only for a card the AI Buddy may write, whatever the language\'s case', () => {
        expect(blockCardFor('chart')).toBe(CHART_CARD);
        expect(blockCardFor('Chart')).toBe(CHART_CARD);
        expect(blockCardFor('json')).toBeUndefined();
        expect(blockCardFor(undefined)).toBeUndefined();
    });

    it('are read from their JSON', () => {
        expect(readCardBlock(CHART_CARD, JSON.stringify(OHLC), {forgiving: false})).toEqual(OHLC);
        expect(readCardBlock(CHART_CARD, '[3, 1, 2]', {forgiving: false})).toEqual([3, 1, 2]);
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
        expect(chatCardsPrompt()).toBe(CHART_CARD.blockPrompt);
    });

    it('names the cards drawn under the reply, once each', () => {
        const prompt = chatCardsPrompt(resultCards([chart(OHLC), chart([1, 2, 3])], 'stock'));

        expect(prompt).toContain('## Under your reply\n\n- A chart of the result\'s data is already drawn under your reply');
        expect(prompt.match(/already drawn/g)).toHaveLength(1);
    });

    it('names no card that can\'t be drawn', () => {
        expect(chatCardsPrompt(resultCards([{card: 'map', data: 1}, chart({})], 'x'))).not.toContain('Under your reply');
    });
});
