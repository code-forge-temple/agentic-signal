/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {describe, expect, it} from 'vitest';
import {
    chatCommandsPrompt,
    commandFailureText,
    commandReplySystemPrompt,
    commandResults,
    commandResultsLabel,
    commandResultsMessage,
    filesSentToCommands,
    formatUtcOffset,
    messageTimeStamp,
    NO_ATTACHMENTS_TEXT,
    parseCommandMessage,
    parseCommandSuggestion,
    resolveCommand,
    resultForModel,
    submitAction,
    toModelMessages,
} from './chatCommands';
import {messageWithAttachments} from './chatAttachments';
import {CommandError} from '../../../../../services/commandRouter';
import {ChatAttachment, ChatEntry} from '../constants';


const IMAGE: ChatAttachment = {name: 'chart.png', base64: 'iVBORw0KGgo=', mimeType: 'image/png'};
const NOTES: ChatAttachment = {name: 'notes.md', base64: btoa('# refunds within 30 days'), mimeType: 'text/markdown'};
const NOTES_NAMED = '[File sent to /analyze, not shown to you here: notes.md (text, 24 B)]';
const ANALYZED = {role: 'assistant', content: 'No errors.', commandResults: {label: 'Results of /analyze', content: 'Results: fine'}} as const;

/** The HTML the fold draws for `markdown`: GitHub Markdown, as the chat's MarkdownRenderer reads it. */
const drawnMarkdown = (markdown = '') => renderToStaticMarkup(createElement(ReactMarkdown, {remarkPlugins: [remarkGfm]}, markdown));


describe('parseCommandMessage', () => {
    it('reads the command and the text after it', () => {
        expect(parseCommandMessage('/research  quantum error correction ')).toEqual({command: 'research', text: 'quantum error correction'});
    });

    it('allows leading spaces and capitals', () => {
        expect(parseCommandMessage('   /Research bees')).toEqual({command: 'research', text: 'bees'});
    });

    it('returns empty text for a bare command', () => {
        expect(parseCommandMessage('/daily-report')).toEqual({command: 'daily-report', text: ''});
        expect(parseCommandMessage('/daily-report   ')).toEqual({command: 'daily-report', text: ''});
    });

    it('ignores ordinary messages, including a / that does not open the message', () => {
        expect(parseCommandMessage('tell me about bees')).toBeNull();
        expect(parseCommandMessage('please /research bees')).toBeNull();
        expect(parseCommandMessage('/ research')).toBeNull();
    });
});

describe('resolveCommand', () => {
    const workflows = [{command: 'weather', description: 'w'}, {command: 'crypto', description: 'c'}];

    it('finds the workflow that answers to the command, with the text after it', () => {
        expect(resolveCommand('/weather New York', workflows)).toEqual({command: 'weather', text: 'New York', workflow: workflows[0]});
    });

    it('names a command no workflow answers to, with no workflow', () => {
        expect(resolveCommand('/nope now', workflows)).toEqual({command: 'nope', text: 'now', workflow: undefined});
    });

    it('is null for an ordinary message', () => {
        expect(resolveCommand('what is the weather?', workflows)).toBeNull();
    });
});

describe('commandReplySystemPrompt', () => {
    it('names the command and what it does', () => {
        const prompt = commandReplySystemPrompt('research', 'Research a topic on the web and report back, with sources.', 'bees', '# Bees');

        expect(prompt).toContain('/research (Research a topic on the web and report back, with sources)');
    });

    it('names the request it answers, so an earlier question in the chat isn\'t taken for it', () => {
        const prompt = commandReplySystemPrompt('research', '', 'universal basic income', '# Basic income');

        expect(prompt).toContain('for the user\'s request "/research universal basic income"');
        expect(prompt).toContain('Answer that request from it');
    });

    it('keeps the answer to the result: the workflow read the attached files, the AI Buddy mustn\'t read them itself', () => {
        const prompt = commandReplySystemPrompt('medical-analysis', '', 'the attached file', 'All within range.');

        expect(prompt).toContain('Use only that result');
        expect(prompt).toContain('don\'t read them yourself, even if you can see them');
    });

    it('asks for the files\' own names, which the model otherwise rewords ("Blood Test (March)" for "blood test March.png")', () => {
        const prompt = commandReplySystemPrompt('medical-analysis', '', 'the attached file', 'All within range.');

        expect(prompt).toContain('name each one exactly as it does (its full file name)');
    });

    it('leaves the description and the text out when there are none', () => {
        expect(commandReplySystemPrompt('ping', '', '', 'pong')).toContain('the workflow /ping for the user\'s request "/ping"');
    });

    it('asks to keep the sources of a result with links', () => {
        const prompt = commandReplySystemPrompt('papers', '', 'bees', '[DOI 10.1000/bees](https://doi.org/10.1000/bees)');

        expect(prompt).toContain('in Markdown, keeping any sources (with their URLs) the result cites. When');
    });

    it('doesn\'t ask for sources when the result has no links, even if the request has one: small models make them up', () => {
        const prompt = commandReplySystemPrompt('summarize', '', 'https://example.com/bees', 'The page couldn\'t be opened.');

        expect(prompt).toContain('in Markdown. When');
        expect(prompt).not.toContain('sources');
    });
});

describe('resultForModel', () => {
    it('gives the result without the heading, which repeats the request', () => {
        expect(resultForModel({payload: '# Bees'}, 4096)).toBe('# Bees');
    });

    it('leaves out a link past the cut', () => {
        expect(resultForModel({payload: `${'a'.repeat(1000)} https://example.com`}, 100)).not.toContain('https://');
    });

    it('leaves out the links in a card the model reads a summary of', () => {
        const checkedAt = Date.UTC(2026, 11, 20);
        const quake = {id: 'us1', mag: 5.1, region: '104 km E of Tomioka, Japan', time: checkedAt, lat: 37, lng: 142, url: 'https://earthquake.usgs.gov/us1'};
        const card = {card: 'earthquake', data: {source: 'usgs', minMagnitude: 4, days: 7, checkedAt, quakes: [quake]}};
        const result = resultForModel({payload: card}, 4096);

        expect(result).toContain('104 km E of Tomioka, Japan');
        expect(result).not.toContain('https://');
    });
});

describe('commandResultsMessage', () => {
    it('passes a text result through, introduced with the command and what was asked', () => {
        const message = commandResultsMessage('research', 'bees', {payload: '# Bees\nThey dance.'}, 4096);

        expect(message).toContain('/research for "bees"');
        expect(message).toMatch(/# Bees\nThey dance\.$/);
    });

    it('writes a structured result out as compact JSON', () => {
        expect(commandResultsMessage('x', '', {payload: {findings: ['a']}}, 4096)).toMatch(/\{"findings":\["a"\]\}$/);
    });

    it('puts cards after the rest of an Aggregator\'s output, whatever the edge order', () => {
        const chart = {card: 'chart', data: {labels: ['Mon', 'Tue'], datasets: [{label: 'Close', data: [230.5, 228.1]}]}};
        const message = commandResultsMessage('stock', 'TSLA', {payload: [chart, [1, 2, 3], 'Bearish below 230.']}, 4096);

        expect(message).toMatch(/\[\[1,2,3\],"Bearish below 230\.",\{"card":"chart","data":\{"labels".*\}\}\]$/);
    });

    it('keeps an Aggregator\'s text when a chart card that came first is too long for the window', () => {
        const closes = Array.from({length: 300}, (_, day) => 200 + day);
        const message = commandResultsMessage('stock', '', {payload: [{card: 'chart', data: {labels: closes, data: closes}}, 'Bearish below 230.']}, 1000);

        expect(message).toContain('Bearish below 230.');
        expect(message).toMatch(/cut to fit the model's context window\]$/);
    });

    it('leaves a part naming a card the chat doesn\'t know where it is: it\'s data', () => {
        const message = commandResultsMessage('x', '', {payload: [{card: 'visa', data: {last4: '4242'}}, 'Paid.']}, 4096);

        expect(message).toMatch(/\[\{"card":"visa","data":\{"last4":"4242"\}\},"Paid\."\]$/);
    });

    it('leaves a result that is one card, or a list, as it is, compact', () => {
        expect(commandResultsMessage('x', '', {payload: {card: 'chart', data: [3, 1, 2]}}, 4096)).toMatch(/\{"card":"chart","data":\[3,1,2\]\}$/);
        expect(commandResultsMessage('x', '', {payload: [3, 1, 2]}, 4096)).toMatch(/\[3,1,2\]$/);
    });

    it('cuts a result too long for the context window, and says so', () => {
        // 100 tokens leave room for 100 * 0.5 * 3 = 150 characters.
        const message = commandResultsMessage('x', '', {payload: 'a'.repeat(1000)}, 100);

        expect(message).toContain('a'.repeat(150));
        expect(message).not.toContain('a'.repeat(151));
        expect(message).toMatch(/cut to fit the model's context window\]$/);
    });
});

describe('commandResults', () => {
    const CHART = {labels: ['Mon', 'Tue'], datasets: [{label: 'Close', data: [230.5, 228.1]}]};
    const chartCard = (data: unknown) => ({card: 'chart', data});

    it('keeps a text result as the model reads it, for the fold too, with no cards', () => {
        expect(commandResults('research', 'bees', {payload: '# Bees'}, 4096)).toEqual({
            label: commandResultsLabel('research'),
            content: commandResultsMessage('research', 'bees', {payload: '# Bees'}, 4096),
        });
    });

    it('shows a structured result in the fold as indented JSON, in the order the model reads it', () => {
        const {shown, content} = commandResults('stock', 'TSLA', {payload: [chartCard(CHART), {volume: 12}, 'Bearish below 230.']}, 4096);

        expect(content).toContain('[{"volume":12},"Bearish below 230.",{"card":"chart","data":{"labels"');
        expect(shown).toContain('/stock for "TSLA"');
        expect(shown).toMatch(/```json\n\[\n {4}\{\n {8}"volume": 12\n {4}\},\n {4}"Bearish below 230\.",\n {4}\{\n {8}"card": "chart",\n {8}"data": \{/);
        expect(shown).toMatch(/\]\n```$/);
    });

    describe('a list of only text and cards', () => {
        const STRUCTURE = {card: 'structure', data: {source: 'alphafold', id: 'P01308', name: 'Insulin'}};
        const STRUCTURE_LINE = '{"card":"structure","data":"A 3D view of Insulin (AlphaFold DB, P01308) is drawn under your reply."}';

        it('reads as its text, then a line of compact JSON for each card: what its card gives the model, else its data', () => {
            const {content} = commandResults('stock', 'TSLA', {payload: [chartCard(CHART), '## TSLA\n\nBearish below 230.', 'Volume fell.']}, 4096);

            expect(content).toMatch(/:\n\n## TSLA\n\nBearish below 230\.\n\nVolume fell\.\n\n\{"card":"chart","data":\{"labels":\["Mon","Tue"\].*\}\}$/);
        });

        it('gives a structure card one line, never its file', () => {
            const {content} = commandResults('protein', 'insulin', {payload: ['## Insulin (INS)', STRUCTURE]}, 4096);

            expect(content).toMatch(new RegExp(`## Insulin \\(INS\\)\n\n${STRUCTURE_LINE.replace(/[()]/g, '\\$&')}$`));
        });

        it('shows the text in the fold as Markdown, then the cards\' lines in a small JSON block', () => {
            const {shown} = commandResults('protein', 'insulin', {payload: ['## Insulin (INS)\n\n393 amino acids', STRUCTURE, chartCard(CHART)]}, 4096);

            expect(shown).toBe([
                'Results of /protein for "insulin", from the workflow you ran on the AI Buddy layer:',
                '## Insulin (INS)\n\n393 amino acids',
                `\`\`\`json\n${STRUCTURE_LINE}\n${JSON.stringify(chartCard(CHART))}\n\`\`\``,
            ].join('\n\n'));
        });

        it('shows only the cards\' lines when it holds no text', () => {
            const {content, shown} = commandResults('protein', '', {payload: [STRUCTURE]}, 4096);

            expect(content).toMatch(/:\n\n\{"card":"structure",.*\}$/);
            expect(shown).toMatch(/:\n\n```json\n\{"card":"structure",.*\}\n```$/);
        });

        it('says in the fold how much the model read when it was cut, without calling the text compact', () => {
            const {content, shown} = commandResults('stock', '', {payload: ['Bearish. '.repeat(300), chartCard(CHART)]}, 1000);

            expect(content).toMatch(/cut to fit the model's context window\]$/);
            expect(shown).toMatch(/\n```\n\n\*The model read it cut to fit its context window: the first 1,500 of its [\d,]+ characters\.\*$/);
        });

        it('shows at most 100,000 characters in the fold, card lines included, and says so', () => {
            const closes = Array.from({length: 20_000}, (_, day) => 200 + day);
            const {shown} = commandResults('stock', '', {payload: ['Bearish below 230.', chartCard({labels: closes, data: closes})]}, 4096);
            const block = /```json\n([\s\S]*)\n```/.exec(shown ?? '')?.[1] ?? '';

            expect('Bearish below 230.'.length + block.length).toBe(100_000);
            expect(shown).toMatch(/\n```\n\n\*Shown here: the first 100,000 of its [\d,]+ characters\.\*\n\n\*The model read it cut/);
        });

        it('closes a code block its cut in the fold leaves open, so the notes after it read as text', () => {
            const analysis = `Analysis:\n\n\`\`\`python\n${'x = 1\n'.repeat(20_000)}\`\`\`\n\nDone.`;
            const {shown} = commandResults('stock', '', {payload: [analysis, chartCard(CHART)]}, 4096);

            expect(shown).toMatch(/\n```\n\n\*Shown here: the first 100,000 of its [\d,]+ characters\.\*/);
            expect(shown?.match(/^```/gm)).toHaveLength(2);
        });

        it('closes a code block in a list item at the item\'s indentation, so the notes after it read as text', () => {
            const analysis = `Steps:\n\n- First:\n    - Run it:\n\n      \`\`\`bash\n${'      echo 1\n'.repeat(10_000)}      \`\`\`\n`;
            const {shown} = commandResults('stock', '', {payload: [analysis, chartCard(CHART)]}, 4096);

            expect(drawnMarkdown(shown)).toMatch(/<p><em>Shown here: the first 100,000 of its [\d,]+ characters\.<\/em><\/p>/);
        });

        it('closes a code block the cut leaves open in text with Windows line ends', () => {
            const analysis = `Analysis:\r\n\r\n\`\`\`python\r\n${'x = 1\r\n'.repeat(20_000)}\`\`\`\r\n\r\nDone.`;
            const {shown} = commandResults('stock', '', {payload: [analysis, chartCard(CHART)]}, 4096);

            expect(drawnMarkdown(shown)).toMatch(/<p><em>Shown here: the first 100,000 of its [\d,]+ characters\.<\/em><\/p>/);
        });

        it('takes a line of inline code for no code block, and adds no fence to the cut', () => {
            const analysis = `Run \n\`\`\`npm i\`\`\` first.\n\n${'Bearish below 230. '.repeat(6_000)}`;
            const {shown} = commandResults('stock', '', {payload: [analysis, chartCard(CHART)]}, 4096);

            expect(shown).toMatch(/[^`]\n\n\*Shown here: the first 100,000/);
            expect(shown?.match(/^```/gm)).toHaveLength(1);
        });

        it('stays JSON with anything else in it, or without a card', () => {
            expect(commandResultsMessage('x', '', {payload: ['Up.', [1, 2], chartCard(CHART)]}, 4096)).toMatch(/\["Up\.",\[1,2\],\{"card":"chart"/);
            expect(commandResultsMessage('x', '', {payload: ['Up.', 'Down.']}, 4096)).toMatch(/\["Up\.","Down\."\]$/);
            expect(commandResults('x', '', {payload: ['Up.', 'Down.']}, 4096).shown).toContain('```json\n[\n    "Up.",');
        });
    });

    it('says in the fold how much of the result the model read when it was cut', () => {
        const closes = Array.from({length: 300}, (_, day) => 200 + day);
        const {shown} = commandResults('stock', '', {payload: {labels: closes, data: closes}}, 1000);

        expect(shown).toContain('"data": [\n        200,');
        expect(shown).toMatch(/the first 1,500 of its [\d,]+ characters, compact\.\*$/);
        expect(shown).not.toContain('Shown here');
    });

    it('shows at most 100,000 characters of a result in the fold, and says so', () => {
        const rows = Array.from({length: 4000}, (_, day) => ({day, close: 200 + day, note: 'steady'}));
        const {shown} = commandResults('stock', '', {payload: rows}, 4096);
        const block = /```json\n([\s\S]*)\n```/.exec(shown ?? '')?.[1] ?? '';

        expect(block).toHaveLength(100_000);
        expect(shown).toMatch(/\*Shown here: the first 100,000 of its [\d,]+ characters, indented\.\*\n\n\*The model read it cut/);
    });

    it('keeps the order of everything not marked as a card: a table\'s rows, lists, chart data', () => {
        const table = Array.from({length: 5}, (_, day) => [day, 230 + day, 229 + day]);
        const withHeader = [['day', 'high', 'low'], ...table];

        expect(commandResultsMessage('x', '', {payload: withHeader}, 4096)).toContain(JSON.stringify(withHeader));
        expect(commandResultsMessage('x', '', {payload: [[1, 2, 3], 'Nothing found.']}, 4096)).toMatch(/\[\[1,2,3\],"Nothing found\."\]$/);
        expect(commandResultsMessage('x', '', {payload: [CHART, 'Up.']}, 4096)).toContain(JSON.stringify([CHART, 'Up.']));
    });

    it('fences the fold\'s JSON past any backticks the result holds', () => {
        const {shown} = commandResults('x', '', {payload: {note: 'run ```npm i``` first'}}, 4096);

        expect(shown).toMatch(/````json\n[\s\S]*\n````$/);
    });

    it('keeps the cards whole when the model\'s copy of the result was cut', () => {
        const closes = Array.from({length: 300}, (_, day) => 200 + day);
        const chart = {labels: closes, data: closes};
        const {content, cards} = commandResults('stock', '', {payload: ['Bearish below 230.', chartCard(chart)]}, 1000);

        expect(content).toMatch(/cut to fit the model's context window\]$/);
        expect(cards).toEqual([{type: 'chart', data: chart, command: 'stock'}]);
    });

    it('holds only the cards an Aggregator\'s outputs mark as cards', () => {
        const {cards} = commandResults('stock', '', {payload: ['text', chartCard(CHART), CHART, [1, 2, 3]]}, 4096);

        expect(cards).toEqual([{type: 'chart', data: CHART, command: 'stock'}]);
    });
});

describe('toModelMessages', () => {
    it('puts the results of a command just before its reply, as a user message', () => {
        expect(toModelMessages([
            {role: 'user', content: '/research bees'},
            {role: 'assistant', content: 'Bees pollinate.', thinking: 'hmm', commandResults: {label: 'Results of /research', content: 'Results: bees'}},
            {role: 'user', content: 'and wasps?'},
        ])).toEqual([
            {role: 'user', content: '/research bees'},
            {role: 'user', content: 'Results: bees'},
            {role: 'assistant', content: 'Bees pollinate.'},
            {role: 'user', content: 'and wasps?'},
        ]);
    });

    it('leaves out a reply that has no text yet, but not its results', () => {
        expect(toModelMessages([
            {role: 'user', content: '/research bees'},
            {role: 'assistant', content: '', commandResults: {label: 'Results of /research', content: 'Results: bees'}},
        ])).toEqual([
            {role: 'user', content: '/research bees'},
            {role: 'user', content: 'Results: bees'},
        ]);
    });

    it('leaves out a model switch', () => {
        expect(toModelMessages([
            {role: 'user', content: 'hi'},
            {role: 'notice', model: 'gemma4:31b-cloud', previousModel: 'llama3:latest'},
            {role: 'user', content: 'and now?'},
        ])).toEqual([
            {role: 'user', content: 'hi'},
            {role: 'user', content: 'and now?'},
        ]);
    });

    it('stamps the user\'s messages with when they were sent, and nothing else', () => {
        const sentAt = new Date(2026, 10, 1, 14, 3).getTime();
        const stamp = messageTimeStamp(sentAt);

        expect(toModelMessages([
            {role: 'user', content: '/holidays Cyprus', sentAt},
            {role: 'assistant', content: 'Christmas Eve is next.', commandResults: {label: 'Results of /holidays', content: 'Results: holidays'}},
        ])).toEqual([
            {role: 'user', content: `${stamp} /holidays Cyprus`},
            {role: 'user', content: 'Results: holidays'},
            {role: 'assistant', content: 'Christmas Eve is next.'},
        ]);
    });

    it('follows a message\'s text with the files it sent, after the stamp', () => {
        const sentAt = new Date(2026, 10, 1, 14, 3).getTime();
        const [message] = toModelMessages([{role: 'user', content: 'what is @attached-files?', sentAt, attachments: [IMAGE]}]);

        expect(message.content).toBe(`${messageTimeStamp(sentAt)} ${messageWithAttachments('what is @attached-files?', [IMAGE], true)}`);
        expect(message.content).toContain('what is the attached file?');
        expect(message.content).toContain('data:image/png;base64,');
    });

    it('only names the files a /command message sent: the workflow read them', () => {
        const [message] = toModelMessages([{role: 'user', content: '/analyze @attached-files', attachments: [NOTES]}, ANALYZED]);

        expect(message.content).toBe(`/analyze the attached file\n\n${NOTES_NAMED}`);
    });

    it('sends the files whole when the command failed or was stopped: nothing read them', () => {
        const [question, , run] = toModelMessages([
            {role: 'user', content: 'what about refunds in @attached-files?', attachments: [NOTES]},
            {role: 'assistant', content: 'Refunds take 30 days. Shall I check?'},
            {role: 'user', content: '/analyze refunds in @attached-files', attachments: [NOTES]},
            {role: 'assistant', content: '/analyze failed at **API Request**: HTTP 500'},
        ]);

        expect(question.content).toContain('# refunds within 30 days');
        expect(run.content).toContain('# refunds within 30 days');
    });

    it('keeps the files whole in the question that led to a suggested command, which the command message points to', () => {
        const copy = {...NOTES};
        const [question, , run] = toModelMessages([
            {role: 'user', content: 'what about refunds in @attached-files?', attachments: [NOTES, IMAGE]},
            {role: 'assistant', content: 'Refunds take 30 days. Shall I check?'},
            {role: 'user', content: '/analyze refunds in @attached-files', attachments: [copy]},
            ANALYZED,
        ]);

        expect(question.content).toContain('# refunds within 30 days');
        expect(question.content).toContain('data:image/png;base64,iVBORw0KGgo=');
        expect(run.content).toBe('/analyze refunds in the attached file\n\n[File sent to /analyze, shown to you in an earlier message: notes.md (text, 24 B)]');
    });

    it('sends the files whole with a question asked after the command, which leaves the command message as it was', () => {
        const [first, , , later] = toModelMessages([
            {role: 'user', content: '/analyze @attached-files', attachments: [NOTES]},
            ANALYZED,
            {role: 'user', content: 'quote @attached-files', attachments: [NOTES]},
        ]);

        expect(first.content).toContain(NOTES_NAMED);
        expect(later.content).toContain('# refunds within 30 days');
    });

    it('leaves images out for a model that can\'t read them', () => {
        const [message] = toModelMessages([{role: 'user', content: '@attached-files', attachments: [IMAGE]}], {readsImages: false});

        expect(message.content).not.toContain('data:image');
        expect(message.content).toContain('[Left out: the model in use can\'t read images.]');
    });
});

describe('filesSentToCommands', () => {
    it('marks each command message\'s files, and those an earlier message sent whole (the same name and bytes)', () => {
        const copy = {...NOTES};
        const renamed = {...NOTES, name: 'notes-2.md'};
        const sent = filesSentToCommands([
            {role: 'user', content: 'compare @attached-files', attachments: [NOTES, IMAGE]},
            {role: 'notice', model: 'b:1', previousModel: 'a:1'},
            {role: 'user', content: '/analyze @attached-files', attachments: [copy]},
            ANALYZED,
            {role: 'user', content: '/describe @attached-files', attachments: [renamed]},
            {...ANALYZED, commandResults: {label: 'Results of /describe', content: 'Results: a note'}},
        ]);

        expect(sent[0]).toBeUndefined();
        expect(sent[1]).toBeUndefined();
        expect(sent[2]).toEqual({command: 'analyze', shownEarlier: new Set([copy])});
        expect(sent[4]).toEqual({command: 'describe', shownEarlier: new Set()});
    });

    it('counts as shown only what the earlier message showed: not a PDF, nor an image to a model that can\'t read images', () => {
        const pdf: ChatAttachment = {name: 'labs.pdf', base64: btoa('%PDF-'), mimeType: 'application/pdf'};
        const chat: ChatEntry[] = [
            {role: 'user', content: 'what\'s in @attached-files?', attachments: [pdf, IMAGE, NOTES]},
            {role: 'assistant', content: 'Shall I run /analyze?'},
            {role: 'user', content: '/analyze @attached-files', attachments: [pdf, IMAGE, NOTES]},
            ANALYZED,
        ];

        expect(filesSentToCommands(chat)[2]?.shownEarlier).toEqual(new Set([IMAGE, NOTES]));
        expect(filesSentToCommands(chat, false)[2]?.shownEarlier).toEqual(new Set([NOTES]));
        expect(toModelMessages(chat, {readsImages: false})[2].content).toBe('/analyze the attached files\n\n'
            + '[Files sent to /analyze, not shown to you here: labs.pdf (binary, 5 B), chart.png (image, 8 B)]\n\n'
            + '[File sent to /analyze, shown to you in an earlier message: notes.md (text, 24 B)]');
    });

    it('doesn\'t count a command message\'s files as shown: it only names them', () => {
        const sent = filesSentToCommands([
            {role: 'user', content: '/analyze @attached-files', attachments: [NOTES]},
            ANALYZED,
            {role: 'user', content: '/describe @attached-files', attachments: [NOTES]},
            {...ANALYZED, commandResults: {label: 'Results of /describe', content: 'Results: a note'}},
        ]);

        expect(sent[2]?.shownEarlier.size).toBe(0);
    });

    it('marks nothing in a chat without commands', () => {
        expect(filesSentToCommands([{role: 'user', content: '@attached-files', attachments: [NOTES]}, {role: 'assistant', content: 'ok'}])).toEqual([undefined, undefined]);
    });
});

describe('submitAction', () => {
    const RESEARCH = {command: 'research', description: 'Looks things up', workflow: {}};

    it('sends an ordinary message to the AI Buddy, without the attached files', () => {
        expect(submitAction('hi there', [IMAGE], [RESEARCH])).toEqual({kind: 'send'});
    });

    it('sends a copy of the attached files with a message that has @attached-files', () => {
        expect(submitAction('what is @attached-files?', [IMAGE], [RESEARCH])).toEqual({kind: 'send', files: [IMAGE]});
    });

    it('refuses @attached-files with no files attached, before anything else', () => {
        expect(submitAction('/nosuch @attached-files', [], [RESEARCH])).toEqual({kind: 'refuse', warning: NO_ATTACHMENTS_TEXT});
    });

    it('runs a command, with the files and the keyword read out in its text', () => {
        expect(submitAction('/research @attached-files origins', [IMAGE], [RESEARCH])).toEqual({
            kind: 'command',
            call: {message: '/research @attached-files origins', workflow: RESEARCH, text: 'the attached file origins', attachments: [IMAGE]},
        });
    });

    it('runs a command sent nothing but @attached-files with the files and no text: no question', () => {
        expect(submitAction('/research @attached-files', [IMAGE], [RESEARCH])).toEqual({
            kind: 'command',
            call: {message: '/research @attached-files', workflow: RESEARCH, text: '', attachments: [IMAGE]},
        });
    });

    it('runs a command without files as before', () => {
        expect(submitAction('/research bees', [IMAGE], [RESEARCH])).toEqual({
            kind: 'command',
            call: {message: '/research bees', workflow: RESEARCH, text: 'bees'},
        });
    });

    it('refuses with the warning given: a suggestion has its own', () => {
        expect(submitAction('/research @attached-files', [], [RESEARCH], 'none sent')).toEqual({kind: 'refuse', warning: 'none sent'});
    });

    it('refuses a command no workflow answers to', () => {
        const action = submitAction('/nosuch thing', [], [RESEARCH]);

        expect(action.kind).toBe('refuse');
        expect(action.kind === 'refuse' && action.warning).toMatch(/^Unknown command \/nosuch\./);
    });
});

describe('messageTimeStamp', () => {
    it('gives the weekday, date, time and time zone, in the user\'s time zone', () => {
        const date = new Date(2026, 10, 1, 14, 3);

        expect(messageTimeStamp(date.getTime())).toBe(`[Sun 1 Nov 2026, 14:03 ${formatUtcOffset(-date.getTimezoneOffset())}]`);
    });

    it('pads hours and minutes', () => {
        expect(messageTimeStamp(new Date(2027, 0, 9, 7, 5).getTime())).toMatch(/^\[Sat 9 Jan 2027, 07:05 GMT/);
    });
});

describe('formatUtcOffset', () => {
    it('writes whole hours, half hours and Greenwich itself', () => {
        expect(formatUtcOffset(120)).toBe('GMT+2');
        expect(formatUtcOffset(-240)).toBe('GMT-4');
        expect(formatUtcOffset(330)).toBe('GMT+5:30');
        expect(formatUtcOffset(-570)).toBe('GMT-9:30');
        expect(formatUtcOffset(0)).toBe('GMT');
    });
});

describe('commandFailureText', () => {
    it('names the node a run failed at, when the error says', () => {
        const error = new CommandError('node_failed', 'failed', {nodeId: 'n1', nodeType: 'api-request', nodeTitle: 'API Request', message: 'HTTP 404'});

        expect(commandFailureText('crypto', error)).toBe('/crypto failed at **API Request**: HTTP 404');
    });

    it('gives the error\'s own message otherwise', () => {
        expect(commandFailureText('research', new Error('The AI Buddy layer isn\'t ready.'))).toBe('/research failed: The AI Buddy layer isn\'t ready.');
    });
});

describe('chatCommandsPrompt', () => {
    const prompt = chatCommandsPrompt([
        {command: 'research', description: 'Research a topic on the web and report back, with sources.'},
        {command: 'echo', description: ''},
    ]);

    it('lists the commands with what they do', () => {
        expect(prompt).toContain('- /research: Research a topic on the web and report back, with sources.');
        expect(prompt).toContain('- /echo\n');
    });

    it('asks for the answer first, then at most one suggestion, in a command block at the end', () => {
        expect(prompt).toContain('Answer first from what you have');
        expect(prompt).toContain('Suggest at most one, as the very last thing in the reply');
    });

    it('says how to pass the user\'s files on, and only to a command whose description says it reads files', () => {
        expect(prompt).toContain('write @attached-files in its input where you refer to them');
        expect(prompt).toContain('a command whose description says it reads files');
        expect(prompt).toContain('Never write it for any other command.');
        expect(prompt).toContain('```command\n/research universal basic income and AI-driven job displacement\n```');
    });

    it('says files sent to a command are only named, and how to get at them again', () => {
        expect(prompt).toContain('[Files sent to /command, not shown to you here: …]: you can\'t see what\'s in them');
        expect(prompt).toContain('suggest that command again with @attached-files if it would answer');
        expect(prompt).toContain('unless the line says they\'re shown to you in an earlier message, where you can read them');
        expect(prompt).toContain('never say a file does or doesn\'t hold something the results don\'t show');
        expect(prompt).toContain('ask the user to send their question again with @attached-files in it');
    });
});

describe('parseCommandSuggestion', () => {
    const commands = ['research', 'weather'];

    it('reads a command block naming a known command, as the message running it sends', () => {
        expect(parseCommandSuggestion('/research UBI and AI job loss\n', 'command', commands))
            .toEqual({command: 'research', text: 'UBI and AI job loss', message: '/research UBI and AI job loss'});
    });

    it('takes the block\'s language in any case', () => {
        expect(parseCommandSuggestion('/weather New York', 'Command', commands)?.command).toBe('weather');
    });

    it('leaves other blocks as code: another language, an unknown command, no command, or more than one line', () => {
        expect(parseCommandSuggestion('/research UBI', 'bash', commands)).toBeNull();
        expect(parseCommandSuggestion('/research UBI', undefined, commands)).toBeNull();
        expect(parseCommandSuggestion('/nosuch thing', 'command', commands)).toBeNull();
        expect(parseCommandSuggestion('research UBI', 'command', commands)).toBeNull();
        expect(parseCommandSuggestion('/research UBI\n/weather New York', 'command', commands)).toBeNull();
    });
});
