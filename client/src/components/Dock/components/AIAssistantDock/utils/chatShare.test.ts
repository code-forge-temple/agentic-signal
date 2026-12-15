/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {sharedConversation} from './chatShare';
import {ChatEntry} from '../constants';


const user = (content: string, extra = {}): ChatEntry => ({role: 'user', content, ...extra});
const reply = (content: string, extra = {}): ChatEntry => ({role: 'assistant', content, ...extra});
const notice = (model: string, previousModel: string): ChatEntry => ({role: 'notice', model, previousModel});

const REPORT = {name: 'report.pdf', base64: 'JVBERi0=', mimeType: 'application/pdf'};
const DATA = {name: 'data.csv', base64: 'YSxi', mimeType: 'text/csv'};

describe('a shared conversation', () => {
    it('is every message up to the one shared, under who said it, split by rules', () => {
        const chat = [user('Hi'), reply('Hello! How can I help?'), user('What is 2+2?'), reply('4')];

        expect(sharedConversation(chat, 2, false)).toBe('**You:**\nHi\n\n---\n\n**AI Buddy:**\nHello! How can I help?\n\n---\n\n**You:**\nWhat is 2+2?');
        expect(sharedConversation(chat, 3, false)).toMatch(/\*\*You:\*\*\nWhat is 2\+2\?\n\n---\n\n\*\*AI Buddy:\*\*\n4$/);
    });

    it('names the files a message sent after its text', () => {
        const chat = [user('Compare @attached-files', {attachments: [REPORT, DATA]}), reply('They agree.')];

        expect(sharedConversation(chat, 1, false)).toBe('**You:**\nCompare @attached-files\n\nFiles: `report.pdf`, `data.csv`\n\n---\n\n**AI Buddy:**\nThey agree.');
    });

    it('leaves out model switches, command results and thinking', () => {
        const results = {label: 'Results of /stock', content: '{"price": 12}'};
        const chat = [user('/stock ACME'), notice('qwen3:8b', 'gemma4:31b'), reply('It costs 12.', {commandResults: results, thinking: 'The result says 12.'})];

        expect(sharedConversation(chat, 2, false)).toBe('**You:**\n/stock ACME\n\n---\n\n**AI Buddy:**\nIt costs 12.');
    });

    it('leaves out a command still running and a reply with no answer', () => {
        const running = reply('Running /research on the AI Buddy layer…', {runningCommand: 'research'});

        expect(sharedConversation([user('/research tea'), running], 1, true)).toBe('**You:**\n/research tea');
        expect(sharedConversation([user('Hi'), reply('\n\n', {thinking: 'Hmm.'}), user('Hello?')], 2, false)).toBe('**You:**\nHi\n\n---\n\n**You:**\nHello?');
    });

    it('leaves out the last reply while it is still coming in, and only that one', () => {
        const chat = [user('Hi'), reply('Hello!'), user('Tell me more'), reply('Well, ')];

        expect(sharedConversation(chat, 3, true)).toBe('**You:**\nHi\n\n---\n\n**AI Buddy:**\nHello!\n\n---\n\n**You:**\nTell me more');
        expect(sharedConversation(chat, 3, false)).toMatch(/\*\*AI Buddy:\*\*\nWell, $/);
    });
});
