/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 ************************************************************************/

// @vitest-environment jsdom

import {act, renderHook, waitFor} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {useAIProcessor} from './useAIProcessor';
import {AIRequest} from '../utils/aiRequest';
import {LlmService} from '../../../../services/llm/llmService';
import {FetchAiResponse} from '../../../../services/llm/types';
import {useOllamaModels} from '../../../../stores/ollamaModels';

type FetchParams = Parameters<LlmService['fetchAIResponse']>[0];

/** Mocks the public `fetchAIResponse` directly. Both the single/two-phase path
 * (via runSingleCall) and orchestration mode (via runOrchestration -> runSingleCall)
 * bottom out here, so this one mock point exercises every mode useAIProcessor supports.
 * A step can be a function of the call, to run its tools first, as the tool loop would.
 * Asked about a model's tools, Ollama says it has none: a model the list says has them
 * (TOOL_MODEL) is the one that does. */
function mockFetchAIResponse (responses: (FetchAiResponse | ((params: FetchParams) => Promise<FetchAiResponse>))[]) {
    LlmService.reloadInstance();

    const service = LlmService.getInstance();
    let callIndex = 0;
    const receivedCalls: FetchParams[] = [];

    service.fetchModelCallsTools = async () => ({success: true, callsTools: false});

    service.fetchAIResponse = async (params) => {
        receivedCalls.push(params);

        const next = responses[callIndex++];

        if (!next) throw new Error(`Mock ran out of responses at call #${callIndex}`);

        return typeof next === 'function' ? next(params) : next;
    };

    return {receivedCalls, getCallCount: () => callIndex};
}

const success = (reply: string): FetchAiResponse => ({success: true, final: true, reply});
const failure = (error: string): FetchAiResponse => ({success: false, error});

function makeHistory (initial: any[] = []) {
    let value = initial;
    const onChange = vi.fn((newHistory: any[]) => { value = newHistory; });

    return {
        get value () { return value; },
        onChange,
    };
}

describe('useAIProcessor.processAIRequest', () => {
    beforeEach(() => {
        LlmService.reloadInstance();
    });

    it('sends the context window with every call, the ones that plan and sum up in orchestration too', async () => {
        const request = {payload: 'hi', prompt: undefined, message: undefined, model: 'm', maxToolRetries: 3, contextWindow: 8192};
        const schema = {onSuccess: '{"type":"object"}'};
        const tools = [{schema: {name: 't'}, systemUserConfigValues: {}, handler: async () => 'ok'}];
        const run = async (more: Partial<AIRequest>, replies: string[]) => {
            const {receivedCalls} = mockFetchAIResponse(replies.map(success));
            const {result} = renderHook(() => useAIProcessor({}));

            await act(async () => { await result.current.processAIRequest({...request, format: undefined, conversationHistory: makeHistory(), ...more}); });

            return receivedCalls.map(({contextWindow}) => contextWindow);
        };

        expect(await run({}, ['hello'])).toEqual([8192]);
        expect(await run({format: schema, tools}, ['text', '{}'])).toEqual([8192, 8192]);
        expect(await run({orchestrationMode: true}, ['{"tasks":[{"content":"a"}]}', 'done', 'all'])).toEqual([8192, 8192, 8192]);
    });

    describe('with a request for each element', () => {
        const run = async (payload: unknown, replies: FetchAiResponse[], more: Partial<AIRequest> = {}) => {
            const {receivedCalls} = mockFetchAIResponse(replies);
            const onError = vi.fn();
            const history = makeHistory();
            const {result} = renderHook(() => useAIProcessor({onError}));
            let output: unknown;

            await act(async () => {
                output = await result.current.processAIRequest({
                    payload, prompt: 'Read it.', message: undefined, model: 'reader', format: undefined,
                    maxToolRetries: 3, conversationHistory: history, eachElement: true, ...more,
                });
            });

            return {output, onError, history, sent: receivedCalls.map(({messages}) => messages.map(({content}) => content))};
        };

        it('answers each element of a list by itself, and puts the answers out as a list in the same order', async () => {
            const {output, sent} = await run(['one', {page: 2}], ['first', 'second'].map(success));

            expect(output).toEqual(['first', 'second']);
            expect(sent).toEqual([['Read it.', 'one'], ['Read it.', JSON.stringify({page: 2}, null, 4)]]);
        });

        it('puts out a list for a list of one, an empty one for an empty one, and keeps a missing element\'s place', async () => {
            expect((await run(['one'], [success('first')])).output).toEqual(['first']);
            expect((await run([], [])).output).toEqual([]);
            expect((await run([null, 'two'], [success('second')])).output).toEqual([null, 'second']);
        });

        it('sends no request for a blank element, unless the node writes a message around it', async () => {
            const blank = await run(['one', '', ' \n', 0], ['first', 'zero'].map(success), {message: {prefix: '', suffix: ''}});
            const wrapped = await run([''], [success('hello')], {message: {prefix: 'Say hello.', suffix: ''}});

            expect(blank.output).toEqual(['first', null, null, 'zero']);
            expect(blank.sent.map(messages => messages[1])).toEqual(['one', '0']);
            expect(wrapped.output).toEqual(['hello']);
        });

        it('puts out nothing when it\'s cancelled while the last element\'s tools close', async () => {
            const {getCallCount} = mockFetchAIResponse([success('old')]);
            const history = makeHistory();
            const onSuccess = vi.fn();
            const {result, unmount} = renderHook(() => useAIProcessor({onSuccess}));
            const elementTools = () => ({tools: undefined, cleanup: async () => { unmount(); }});

            const output = await result.current.processAIRequest({
                payload: ['one'], prompt: 'p', message: undefined, model: 'm', format: undefined,
                maxToolRetries: 3, conversationHistory: history, eachElement: true, elementTools,
            });

            expect([output, getCallCount()]).toEqual([null, 1]);
            expect(onSuccess).not.toHaveBeenCalled();
            expect(history.onChange).not.toHaveBeenCalled();
        });

        it('takes any other input for a single request, with the same answer as an agent\'s', async () => {
            const asAgent = await run('one', [success('first')], {eachElement: false});
            const asSubagent = await run('one', [success('first')]);

            expect(asSubagent.output).toBe('first');
            expect(asSubagent.sent).toEqual(asAgent.sent);
        });

        it('gives each element the message around it, the tools and the format, and reads each answer by it', async () => {
            const tools = [{schema: {name: 't'}, systemUserConfigValues: {}, handler: async () => 'ok'}] as unknown as AIRequest['tools'];
            const {output, sent} = await run(['one', 'two'], ['{"n":1}', '{"n":2}'].map(success), {message: {prefix: '<', suffix: '>'}, format: {onSuccess: '{"type":"object"}'}});

            expect(output).toEqual([{n: 1}, {n: 2}]);
            expect(sent.map(messages => messages[1])).toEqual(['<one>', '<two>']);
            expect(sent[1][0]).toContain('"type": "object"');

            const {receivedCalls} = mockFetchAIResponse(['a', 'b'].map(success));
            const {result} = renderHook(() => useAIProcessor({}));

            await act(async () => {
                await result.current.processAIRequest({
                    payload: [1, 2], prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), eachElement: true, tools,
                });
            });
            expect(receivedCalls.map(call => call.tools?.length)).toEqual([1, 1]);
        });

        it('gives each element the tools in a session of its own, closed after it, also when it fails', async () => {
            const steps: string[] = [];
            let session = 0;
            const elementTools = () => {
                const name = `session ${++session}`;

                steps.push(`open ${name}`);

                return {tools: undefined, cleanup: async () => { steps.push(`close ${name}`); }};
            };

            await run(['one', 'two'], [success('first'), failure('gone')], {elementTools});
            expect(steps).toEqual(['open session 1', 'close session 1', 'open session 2', 'close session 2']);
        });

        it('fails as a whole when one element does, and says which', async () => {
            const format = {onSuccess: '{"type":"object"}', onError: '{"type":"object","required":["error"]}'};
            const {output, onError, sent} = await run(['one', 'two', 'three'], ['{"n":1}', '{"error":"unreadable"}'].map(success), {format});

            expect(output).toBeNull();
            expect(sent).toHaveLength(2);
            expect(onError).toHaveBeenCalledWith(expect.stringMatching(/^Element 2 of 3: .*unreadable/s));
        });

        it('runs every element again after feedback, each told of it, and keeps no conversation', async () => {
            const {sent, history} = await run(['one', 'two'], ['first', 'second'].map(success), {feedback: 'too long'});

            expect(sent.map(messages => messages[2])).toEqual([expect.stringContaining('too long'), expect.stringContaining('too long')]);
            expect(history.onChange).toHaveBeenCalledTimes(1);
            expect(history.onChange).toHaveBeenCalledWith([]);
        });
    });

    describe('input validation', () => {
        it('fails immediately when no model is provided, without calling LlmService', async () => {
            const {getCallCount} = mockFetchAIResponse([]);
            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));

            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: 'hi', prompt: undefined, message: undefined, model: '', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(returned).toBeNull();
            expect(onError).toHaveBeenCalledWith('Please select a model first.');
            expect(getCallCount()).toBe(0);
        });

        it('fails when the subagents have no model, without calling LlmService', async () => {
            const {getCallCount} = mockFetchAIResponse([]);
            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'x', prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true, subagent: {model: ''},
                });
            });

            expect(onError).toHaveBeenCalledWith('Please select a model for the subagents first.');
            expect(getCallCount()).toBe(0);
        });

        it('fails when there is no prompt, message, or input at all', async () => {
            mockFetchAIResponse([]);

            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));

            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: undefined, prompt: undefined, message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(returned).toBeNull();
            expect(onError).toHaveBeenCalledWith('Please provide a prompt, message, or input data.');
        });

        it('sends no user message for a null input with no message', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const {result} = renderHook(() => useAIProcessor({}));

            await act(async () => {
                await result.current.processAIRequest({
                    payload: null, prompt: 'Be brief.', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(receivedCalls[0].messages).toEqual([{role: 'system', content: 'Be brief.'}]);
        });

        it.each([0, false, ''])('sends an input of %j to the model like any other value', async (payload) => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const onError = vi.fn();
            const onSuccess = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError, onSuccess}));

            await act(async () => {
                await result.current.processAIRequest({
                    payload, prompt: undefined, message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(onError).not.toHaveBeenCalled();
            expect(onSuccess).toHaveBeenCalledWith('ok');
            expect(receivedCalls[0].messages).toEqual([{role: 'user', content: String(payload)}]);
        });
    });

    describe('other exposed behavior', () => {
        it('fetchModels shows a failure in the error log only: no onError, so no output cleared and no feedback sent', async () => {
            LlmService.reloadInstance();

            const service = LlmService.getInstance();

            service.fetchModels = async () => ({success: false, error: 'daemon not running'});

            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));

            let models: string[] | null = [];

            await act(async () => {
                models = await result.current.fetchModels();
            });

            expect(models).toBeNull();
            expect(result.current.error).toEqual([expect.stringContaining('daemon not running')]);
            expect(onError).not.toHaveBeenCalled();
        });

        it('clearError resets the error list back to empty', async () => {
            mockFetchAIResponse([]);

            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: undefined, prompt: undefined, message: undefined, model: '', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(result.current.error).toEqual(['Please select a model first.']);

            act(() => {
                result.current.clearError();
            });

            expect(result.current.error).toEqual([]);
        });

        it('reports an "Unexpected error" via the catch-all when something outside the normal flow throws', async () => {
            mockFetchAIResponse([success('ok')]);

            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));
            const history = makeHistory();

            history.onChange = vi.fn(() => { throw new Error('history store corrupted'); });

            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: 'hi', prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: history,
                });
            });

            expect(returned).toBeNull();
            expect(onError).toHaveBeenCalledWith(expect.stringContaining('Unexpected error: history store corrupted'));
        });
    });

    describe('normal single-call mode', () => {
        it('succeeds with a plain prompt + input, calling LlmService once', async () => {
            const {receivedCalls, getCallCount} = mockFetchAIResponse([success('Hello back!')]);
            const onSuccess = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onSuccess}));
            const history = makeHistory();

            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: 'hi there', prompt: 'You are helpful.', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: history,
                });
            });

            expect(getCallCount()).toBe(1);
            expect(returned).toBe('Hello back!');
            expect(onSuccess).toHaveBeenCalledWith('Hello back!');
            expect(receivedCalls[0].messages).toEqual([
                {role: 'system', content: 'You are helpful.'},
                {role: 'user', content: 'hi there'},
            ]);
            expect(history.onChange).toHaveBeenCalled();
        });

        it('passes the tools on to the single call, each running the node\'s own handler', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('done')]);
            const handler = vi.fn(async () => ({success: true}));
            const tools = [{schema: {name: 't1', parameters: {}}, systemUserConfigValues: {}, handler}];
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'go', prompt: 'p', message: undefined, model: 'm', format: undefined, tools,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            const passed = receivedCalls[0].tools ?? [];

            expect(passed.map(tool => tool.schema)).toEqual([tools[0].schema]);
            expect(await passed[0].handler({url: 'x'})).toEqual({success: true});
            expect(handler).toHaveBeenCalledWith({url: 'x'});
        });

        it('wraps serialized input with message prefix/suffix', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'core', prompt: undefined, message: {prefix: '>>', suffix: '<<'}, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(receivedCalls[0].messages[0]).toEqual({role: 'user', content: '>>core<<'});
        });

        it('reports a clear error when the call fails', async () => {
            mockFetchAIResponse([failure('connection refused')]);

            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));

            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: 'hi', prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(returned).toBeNull();
            expect(onError).toHaveBeenCalledWith('Failed to fetch AI response: connection refused');
        });

        it('parses the reply as an object when a format schema expects one', async () => {
            mockFetchAIResponse([success(JSON.stringify({greeting: 'hi'}))]);

            const {result} = renderHook(() => useAIProcessor());
            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: 'hi', prompt: 'p', message: undefined, model: 'm',
                    format: {onSuccess: JSON.stringify({type: 'object', properties: {greeting: {type: 'string'}}})},
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(returned).toEqual({greeting: 'hi'});
        });

        it('fails when the reply matches the onError schema', async () => {
            mockFetchAIResponse([success(JSON.stringify({error: 'nope'}))]);

            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));
            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: 'hi', prompt: 'p', message: undefined, model: 'm',
                    format: {
                        onSuccess: JSON.stringify({type: 'object', properties: {greeting: {type: 'string'}}}),
                        onError: JSON.stringify({type: 'object', required: ['error'], properties: {error: {type: 'string'}}}),
                    },
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(returned).toBeNull();
            expect(onError).toHaveBeenCalledWith(expect.stringContaining('onError schema'));
        });

        it('fails with a clear error when the format JSON itself is malformed, without calling LlmService', async () => {
            const {getCallCount} = mockFetchAIResponse([]);
            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'hi', prompt: 'p', message: undefined, model: 'm', format: {onSuccess: 'not json {{'},
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(getCallCount()).toBe(0);
            expect(onError).toHaveBeenCalledWith(expect.stringContaining('Invalid format JSON'));
        });

        it('fails when the reply cannot be parsed into the object a format schema expects', async () => {
            mockFetchAIResponse([success('][}{')]);

            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));
            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: 'hi', prompt: 'p', message: undefined, model: 'm',
                    format: {onSuccess: JSON.stringify({type: 'object'})},
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(returned).toBeNull();
            expect(onError).toHaveBeenCalledWith(expect.stringContaining('Failed to parse AI response'));
        });

        it('calls the RAG handler and prepends its context to the user message', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const ragHandler = vi.fn(async (input: string) => `context for: ${input}`);
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'question', prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), ragHandler,
                });
            });

            expect(ragHandler).toHaveBeenCalledWith('question');
            expect(receivedCalls[0].messages[1].content).toBe('## CONTEXT\ncontext for: question\n\nquestion');
        });

        it('leaves the user message untouched when the RAG handler resolves with a falsy context', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const ragHandler = vi.fn(async () => '');
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'question', prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), ragHandler,
                });
            });

            expect(receivedCalls[0].messages[1].content).toBe('question');
        });

        // A question with a Markdown file whose own "###" heading the RAG node must not cut it at.
        const RAG_INPUT = 'What does the guide say?\n\n### File name "guide.md"\n```markdown\n# Guide\n\n### Usage\n\nUse it daily.\n```\n\n';

        it('with a RAG node, gives the RAG node the whole message and the LLM what it found and the question, not the files', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const ragHandler = vi.fn(async () => '[1] (guide.md)\nUse it daily.');
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: RAG_INPUT, prompt: 'p', message: {prefix: 'Q: ', suffix: 'Answer briefly.'}, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), ragHandler,
                });
            });

            expect(ragHandler).toHaveBeenCalledWith(`Q: ${RAG_INPUT}Answer briefly.`);
            expect(receivedCalls[0].messages[1].content).toBe('## CONTEXT\n[1] (guide.md)\nUse it daily.\n\nQ: What does the guide say?\n\nAnswer briefly.');
        });

        it('without a RAG node, sends the files to the LLM as they are', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: RAG_INPUT, prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(receivedCalls[0].messages[1].content).toBe(RAG_INPUT);
        });

        it('with a RAG node and files but no question, still asks the LLM, with what is left of the message', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const ragHandler = vi.fn(async () => '');
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: '\n\n### File name "notes.txt"\n```\nNotes.\n```\n\n', prompt: 'p', message: {prefix: 'Summarize. ', suffix: ''}, model: 'm',
                    format: undefined, maxToolRetries: 3, conversationHistory: makeHistory(), ragHandler,
                });
            });

            expect(receivedCalls).toHaveLength(1);
            expect(receivedCalls[0].messages[1].content).toBe('Summarize. \n\n');
        });

        it('with a RAG node, also leaves out a file at the very start of the input, as in a Slack message with only files', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const ragHandler = vi.fn(async () => '[1] (x.txt)\nFound.');
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: '### File name "x.txt"\n```\nSLACK-FILE-TEXT\n```', prompt: 'p', message: {prefix: 'Summarize.\n\n', suffix: ''}, model: 'm',
                    format: undefined, maxToolRetries: 3, conversationHistory: makeHistory(), ragHandler,
                });
            });

            expect(ragHandler).toHaveBeenCalledWith('Summarize.\n\n### File name "x.txt"\n```\nSLACK-FILE-TEXT\n```');
            expect(receivedCalls[0].messages[1].content).toBe('## CONTEXT\n[1] (x.txt)\nFound.\n\nSummarize.\n\n');
        });

        it('uses a plain format-only system prompt when no node-level prompt is configured', async () => {
            const {receivedCalls} = mockFetchAIResponse([success(JSON.stringify({greeting: 'hi'}))]);
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'hi', prompt: undefined, message: undefined, model: 'm',
                    format: {onSuccess: JSON.stringify({type: 'object', properties: {greeting: {type: 'string'}}})},
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            const systemMessage = receivedCalls[0].messages[0];

            expect(systemMessage.content.startsWith('Your response must be valid JSON')).toBe(true);
        });

        it('sends only a system message for a prompt-only call with no input or message config', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: undefined, prompt: 'You are a helpful assistant.', message: undefined, model: 'm',
                    format: undefined, maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(receivedCalls[0].messages).toEqual([{role: 'system', content: 'You are a helpful assistant.'}]);
        });

        it('uses empty prefix/suffix defaults when message config omits them', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'core', prompt: undefined, message: {}, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(receivedCalls[0].messages[0]).toEqual({role: 'user', content: 'core'});
        });

        it('fails when the RAG handler throws, without calling LlmService', async () => {
            const {getCallCount} = mockFetchAIResponse([]);
            const ragHandler = vi.fn(async () => { throw new Error('vector store down'); });
            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'question', prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), ragHandler,
                });
            });

            expect(getCallCount()).toBe(0);
            expect(onError).toHaveBeenCalledWith(expect.stringContaining('RAG retrieval failed'));
        });

        it('resets the conversation to just the system message when new input arrives without feedback', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const {result} = renderHook(() => useAIProcessor());
            const history = makeHistory([
                {role: 'system', content: 'sys'},
                {role: 'user', content: 'old question'},
                {role: 'assistant', content: 'old answer'},
            ]);

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'new question', prompt: 'sys', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: history,
                });
            });

            expect(receivedCalls[0].messages).toEqual([
                {role: 'system', content: 'sys'},
                {role: 'user', content: 'new question'},
            ]);
        });

        it('appends the feedback message onto the existing conversation instead of resetting it', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('corrected')]);
            const {result} = renderHook(() => useAIProcessor());
            const history = makeHistory([
                {role: 'system', content: 'sys'},
                {role: 'user', content: 'question'},
                {role: 'assistant', content: 'wrong answer'},
            ]);

            await act(async () => {
                await result.current.processAIRequest({
                    payload: undefined, prompt: 'sys', message: undefined, model: 'm', format: undefined,
                    feedback: 'that was wrong', maxToolRetries: 3, conversationHistory: history,
                });
            });

            expect(receivedCalls[0].messages).toHaveLength(4);
            expect(receivedCalls[0].messages[3].content).toContain('that was wrong');
        });

        it('resets to just the system message when continuing a conversation with no feedback and no new input', async () => {
            const {receivedCalls} = mockFetchAIResponse([success('ok')]);
            const {result} = renderHook(() => useAIProcessor());
            const history = makeHistory([
                {role: 'system', content: 'sys'},
                {role: 'user', content: 'old question'},
                {role: 'assistant', content: 'old answer'},
            ]);

            await act(async () => {
                await result.current.processAIRequest({
                    payload: undefined, prompt: 'sys', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: history,
                });
            });

            expect(receivedCalls[0].messages).toEqual([{role: 'system', content: 'sys'}]);
        });
    });

    describe('two-phase mode (format + tools together)', () => {
        const tools = [{schema: {name: 't1', parameters: {}}, systemUserConfigValues: {}, handler: async () => ({success: true})}];
        const format = {onSuccess: JSON.stringify({type: 'object', properties: {status: {type: 'string'}}})};

        it('short-circuits to phase 1 when it already satisfies the format schema (only one call made)', async () => {
            const {getCallCount} = mockFetchAIResponse([success(JSON.stringify({status: 'ok'}))]);
            const {result} = renderHook(() => useAIProcessor());
            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: 'go', prompt: 'p', message: undefined, model: 'm', format, tools,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(getCallCount()).toBe(1);
            expect(returned).toEqual({status: 'ok'});
        });

        it('runs a phase 2 reformat call when phase 1 does not already match the schema', async () => {
            const {receivedCalls, getCallCount} = mockFetchAIResponse([
                success('the raw tool-calling answer, not JSON'),
                success(JSON.stringify({status: 'reformatted'})),
            ]);
            const {result} = renderHook(() => useAIProcessor());
            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: 'go', prompt: 'p', message: undefined, model: 'm', format, tools,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(getCallCount()).toBe(2);
            expect(returned).toEqual({status: 'reformatted'});
            // Phase 1 uses the plain prompt (no schema instructions) so tool-calling isn't hindered.
            expect(receivedCalls[0].messages[0].content).toBe('p');
            // Phase 2 references phase 1's raw reply and asks for a reformat.
            expect(receivedCalls[1].messages[1].content).toContain('the raw tool-calling answer');
            expect(receivedCalls[1].tools).toBeUndefined();
        });

        it('fails when phase 1 fails, without attempting phase 2', async () => {
            const {getCallCount} = mockFetchAIResponse([failure('phase1 down')]);
            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'go', prompt: 'p', message: undefined, model: 'm', format, tools,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(getCallCount()).toBe(1);
            expect(onError).toHaveBeenCalledWith(expect.stringContaining('Failed to fetch AI response (phase 1)'));
        });

        it('fails when phase 2 fails', async () => {
            mockFetchAIResponse([success('raw answer'), failure('phase2 down')]);

            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'go', prompt: 'p', message: undefined, model: 'm', format, tools,
                    maxToolRetries: 3, conversationHistory: makeHistory(),
                });
            });

            expect(onError).toHaveBeenCalledWith(expect.stringContaining('Failed to fetch AI response (phase 2)'));
        });
    });

    describe('orchestration mode', () => {
        it('fails on a malformed format JSON with the same error as a single call, before planning or any agent runs', async () => {
            const {getCallCount} = mockFetchAIResponse([
                success(JSON.stringify({tasks: [{content: 'task 1'}]})),
                success('task 1 done'),
            ]);
            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));

            await act(async () => {
                await result.current.processAIRequest({
                    payload: ['url-1'], prompt: 'p', message: undefined, model: 'm', format: {onSuccess: 'not json {{'},
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true,
                });
            });

            expect(getCallCount()).toBe(0);
            expect(onError).toHaveBeenCalledWith(expect.stringContaining('Invalid format JSON'));
        });

        it('routes an array input through runOrchestration instead of the normal single-call path', async () => {
            const {getCallCount} = mockFetchAIResponse([
                success(JSON.stringify({tasks: [{content: 'task 1'}]})), // planning
                success('task 1 done'), // agent
                success('Aggregated summary.'), // aggregation
            ]);
            const onSuccess = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onSuccess}));
            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: ['url-1'], prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true,
                });
            });

            // 3 calls (planning + 1 agent + aggregation) — proves it went through orchestration,
            // not the 1-call normal path.
            expect(getCallCount()).toBe(3);
            expect(returned).toBe('Aggregated summary.');
            expect(onSuccess).toHaveBeenCalledWith('Aggregated summary.');
        });

        it('with a RAG node, asks it once and plans from what it found and the question, not from the files', async () => {
            const {receivedCalls} = mockFetchAIResponse([
                success(JSON.stringify({tasks: [{content: 'task 1'}]})), // planning
                success('task 1 done'), // agent
                success('Aggregated summary.'), // aggregation
            ]);
            const ragHandler = vi.fn(async () => 'FOUND-IN-RAG');
            const payload = 'Compare the plans.\n\n### File name "plan.md"\n```markdown\n# Plan\n\nSECRET-FILE-TEXT\n```\n\n';
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload, prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true, ragHandler,
                });
            });

            const everythingSent = JSON.stringify(receivedCalls.map(call => call.messages));

            expect(ragHandler).toHaveBeenCalledTimes(1);
            expect(ragHandler).toHaveBeenCalledWith(payload);
            expect(everythingSent).toContain('FOUND-IN-RAG');
            expect(everythingSent).toContain('Compare the plans.');
            expect(everythingSent).not.toContain('SECRET-FILE-TEXT');
        });

        describe('with a RAG node', () => {
            const TOOL_MODEL = 'tool-model';
            const QUESTION_WITH_FILE = 'What does the guide say?\n\n### File name "guide.md"\n```markdown\nSECRET-FILE-TEXT\n```\n\n';
            const PLAN = JSON.stringify({tasks: [{content: 'Find the setting', tools: ['searchDocuments']}]});
            const userMessage = (call: FetchParams) => call.messages.find(m => m.role === 'user')?.content ?? '';
            const toolNames = (call: FetchParams) => call.tools?.map(tool => tool.schema.name);

            async function orchestrate (payload: AIRequest['payload'], ragHandler: (input: string) => Promise<string>, overrides: Partial<AIRequest> = {}) {
                const onError = vi.fn();
                const {result} = renderHook(() => useAIProcessor({onError}));
                let returned: unknown;

                await act(async () => {
                    returned = await result.current.processAIRequest({
                        payload, prompt: 'p', message: undefined, model: 'm', format: undefined,
                        maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true, ragHandler, ...overrides,
                    });
                });

                return {returned, onError};
            }

            beforeEach(() => {
                useOllamaModels.setState({modelDetails: [{name: TOOL_MODEL, capabilities: ['completion', 'tools']}]});
            });

            it('plans from what the RAG node found and the question, as a single call reads them, never from the files', async () => {
                const {receivedCalls} = mockFetchAIResponse([success(PLAN), success('the value'), success('The guide gives the value.')]);
                const ragHandler = vi.fn(async () => 'FIRST-LOOK');

                const {returned} = await orchestrate(QUESTION_WITH_FILE, ragHandler, {model: TOOL_MODEL});

                expect(returned).toBe('The guide gives the value.');
                expect(ragHandler.mock.calls).toEqual([[QUESTION_WITH_FILE]]);
                expect(userMessage(receivedCalls[0])).toContain('Input:\n## CONTEXT\nFIRST-LOOK\n\nWhat does the guide say?');
                expect(JSON.stringify(receivedCalls.map(call => call.messages))).not.toContain('SECRET-FILE-TEXT');
            });

            it('gives a task the images of a list too, but no text file: those are the RAG node\'s', async () => {
                const plan = {tasks: [{content: 'Describe it', files: ['a.png']}]};
                const {receivedCalls} = mockFetchAIResponse([success(JSON.stringify(plan)), success('a cat'), success('A cat.')]);
                const list = [`${QUESTION_WITH_FILE}\n\n### Image 1 (file name "a.png") attached\n![a.png](data:image/png;base64,AAAA)`, {more: 1}];

                await orchestrate(list, async () => '', {model: TOOL_MODEL});

                expect(userMessage(receivedCalls[0])).toContain('assigning to tasks):\n- a.png\n\nInput:');
                expect(userMessage(receivedCalls[1])).toBe('Describe it\n\n### Image 1 (file name "a.png") attached\n![a.png](data:image/png;base64,AAAA)');
            });

            it('answers with a model that doesn\'t call tools by the single call, which reads what the RAG node found, without orchestrating', async () => {
                const {receivedCalls} = mockFetchAIResponse([success('The guide gives the value.')]);

                const {returned} = await orchestrate(QUESTION_WITH_FILE, async () => 'FIRST-LOOK');

                expect(returned).toBe('The guide gives the value.');
                expect(receivedCalls).toHaveLength(1);
                expect(receivedCalls[0].tools).toBeUndefined();
                expect(userMessage(receivedCalls[0])).toContain('## CONTEXT\nFIRST-LOOK\n\nWhat does the guide say?');
                expect(userMessage(receivedCalls[0])).not.toContain('SECRET-FILE-TEXT');
            });

            it('does a search task with its own model when the subagents\' doesn\'t call tools', async () => {
                const plan = {tasks: [{content: 'Find the setting', tools: ['searchDocuments']}, {content: 'Say hello'}]};
                const {receivedCalls} = mockFetchAIResponse([JSON.stringify(plan), 'the value', 'hello', 'Done.'].map(success));

                await orchestrate(QUESTION_WITH_FILE, async () => 'FIRST-LOOK', {model: TOOL_MODEL, think: true, subagent: {model: 'm', think: false}});

                expect(receivedCalls.map(({model, think}) => [model, think])).toEqual([[TOOL_MODEL, true], [TOOL_MODEL, true], ['m', false], [TOOL_MODEL, true]]);
            });

            it('treats a model as having no tools when Ollama can\'t say: the single call', async () => {
                const {receivedCalls} = mockFetchAIResponse([success('The guide gives the value.')]);

                LlmService.getInstance().fetchModelCallsTools = async () => ({success: false, error: 'unreachable'});

                await orchestrate(QUESTION_WITH_FILE, async () => 'FIRST-LOOK', {model: 'unknown-model'});

                expect(receivedCalls).toHaveLength(1);
                expect(receivedCalls[0].tools).toBeUndefined();
            });

            it('gives a model that calls tools the RAG node\'s search to plan with, and required for the tasks given it', async () => {
                const {receivedCalls} = mockFetchAIResponse([success(PLAN), success('the value'), success('Done.')]);

                await orchestrate(QUESTION_WITH_FILE, async () => 'FIRST-LOOK', {model: TOOL_MODEL});

                // The plan already has the schema's shape, so planning took one call with the tool, and no reformat.
                expect(toolNames(receivedCalls[0])).toEqual(['searchDocuments']);
                expect(receivedCalls[0].format).toBeUndefined();
                expect(receivedCalls[0].tools?.[0].systemUserConfigValues.requireToolUse).toBe(false);
                expect(toolNames(receivedCalls[1])).toEqual(['searchDocuments']);
                expect(receivedCalls[1].tools?.[0].systemUserConfigValues.requireToolUse).toBe(true);
            });

            it('sends the RAG node only the query a model searches with, never a file in it', async () => {
                const ragHandler = vi.fn<(input: string) => Promise<string>>(async input => (input === QUESTION_WITH_FILE ? 'FIRST-LOOK' : `FOUND FOR ${input}`));
                let found: unknown;

                mockFetchAIResponse([
                    async (params) => {
                        found = await params.tools?.[0].handler({query: 'the setting\n\n### File name "x.md"\n```\nFILE-IN-QUERY\n```'});

                        return success(PLAN);
                    },
                    success('the value'),
                    success('Done.'),
                ]);

                await orchestrate(QUESTION_WITH_FILE, ragHandler, {model: TOOL_MODEL});

                expect(ragHandler.mock.calls[1][0]).toBe('the setting');
                expect(found).toBe('FOUND FOR the setting');
            });

            it('stores files sent with no question by a single call, without orchestrating', async () => {
                const {receivedCalls} = mockFetchAIResponse([success('The files are stored.')]);
                const onlyFiles = '### File name "guide.md"\n```markdown\nSECRET-FILE-TEXT\n```\n\n';
                const ragHandler = vi.fn(async () => '');

                const {returned} = await orchestrate(onlyFiles, ragHandler, {model: TOOL_MODEL});

                expect(returned).toBe('The files are stored.');
                expect(ragHandler).toHaveBeenCalledWith(onlyFiles);
                expect(receivedCalls).toHaveLength(1);
                expect(receivedCalls[0].tools).toBeUndefined();
            });

            it('fails with the RAG node\'s error when its searches fail: planned again without the tool, the agent\'s search fails too', async () => {
                const ragHandler = vi.fn()
                    .mockResolvedValueOnce('FIRST-LOOK')
                    .mockRejectedValue(new Error('Could not reach the Weaviate server'));

                const {receivedCalls} = mockFetchAIResponse([
                    // As the tool loop does: a tool that throws ends the call, which reports the error.
                    async (params) => params.tools![0].handler({query: 'the setting'}).catch((error: Error) => failure(error.message)),
                    success(PLAN),
                    async (params) => params.tools![0].handler({query: 'the setting'}).catch((error: Error) => failure(error.message)),
                ]);

                const {onError} = await orchestrate(QUESTION_WITH_FILE, ragHandler, {model: TOOL_MODEL});

                expect(receivedCalls[1].tools).toBeUndefined();
                expect(onError).toHaveBeenCalledWith(expect.stringContaining('RAG retrieval failed: Could not reach the Weaviate server'));
            });
        });

        it('has the subagents\' model do the tasks, each with its files, and the agent\'s plan and answer', async () => {
            const image = (index: number, data: string) => `### Image ${index} (file name "${data}.png") attached\n![${data}.png](data:image/png;base64,${data})`;
            const plan = {tasks: [{content: 'Read it', files: ['one.png']}, {content: 'Read it', files: ['two.png']}]};
            const {receivedCalls} = mockFetchAIResponse([JSON.stringify(plan), 'first', 'second', 'all'].map(success));
            const {result} = renderHook(() => useAIProcessor({}));

            await act(async () => {
                await result.current.processAIRequest({
                    payload: `Read these.\n\n${image(1, 'one')}\n\n${image(2, 'two')}`, prompt: undefined, message: undefined, model: 'planner', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true, contextWindow: 4096, subagent: {model: 'reader', contextWindow: 8192},
                });
            });

            expect(receivedCalls.map(({model, contextWindow}) => [model, contextWindow])).toEqual([['planner', 4096], ['reader', 8192], ['reader', 8192], ['planner', 4096]]);
            const agentMessages = receivedCalls.slice(1, 3).map(({messages}) => messages[messages.length - 1].content);

            expect(agentMessages).toEqual([`Read it\n\n${image(1, 'one')}`, `Read it\n\n${image(2, 'two')}`]);
        });

        it('does a task with images itself when the subagents\' model can\'t read them', async () => {
            const plan = {tasks: [{content: 'Read it', files: ['one.png']}, {content: 'Say hello', files: []}]};
            const {receivedCalls} = mockFetchAIResponse([JSON.stringify(plan), 'first', 'hello', 'all'].map(success));
            const {result} = renderHook(() => useAIProcessor({}));

            LlmService.getInstance().fetchModelReadsImages = async () => ({success: true, readsImages: false});

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'Look.\n\n### Image 1 (file name "one.png") attached\n![one.png](data:image/png;base64,one)', prompt: undefined, message: undefined, format: undefined,
                    model: 'planner', maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true, subagent: {model: 'text-only'},
                });
            });

            expect(receivedCalls.map(({model}) => model)).toEqual(['planner', 'planner', 'text-only', 'planner']);
        });

        it('counts an image inside a text file as one the subagents\' model has to read', async () => {
            const notes = '### File name "notes.md"\n```markdown\n![d](data:image/png;base64,one)\n```';
            const {receivedCalls} = mockFetchAIResponse([JSON.stringify({tasks: [{content: 'Sum it up', files: ['notes.md']}]}), 'sum', 'all'].map(success));
            const {result} = renderHook(() => useAIProcessor({}));

            LlmService.getInstance().fetchModelReadsImages = async () => ({success: true, readsImages: false});

            await act(async () => {
                await result.current.processAIRequest({
                    payload: `Read.\n\n${notes}`, prompt: undefined, message: undefined, format: undefined, model: 'planner',
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true, subagent: {model: 'text-only-2'},
                });
            });

            expect(receivedCalls.map(({model}) => model)).toEqual(['planner', 'planner', 'planner']);
        });

        it('routes a string input through orchestration too', async () => {
            const {getCallCount} = mockFetchAIResponse([
                success(JSON.stringify({tasks: [{content: 'task 1'}]})),
                success('task 1 done'),
                success('Aggregated summary.'),
            ]);
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: 'a long string describing multiple jobs to do', prompt: 'p', message: undefined, model: 'm',
                    format: undefined, maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true,
                });
            });

            expect(getCallCount()).toBe(3);
        });

        it('falls back to the normal path when orchestrationMode is on but input is undefined', async () => {
            const {getCallCount} = mockFetchAIResponse([success('normal reply')]);
            const {result} = renderHook(() => useAIProcessor());
            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: undefined, prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true,
                });
            });

            // Only 1 call — the normal single-call path, not orchestration's 3-call shape.
            // A message-only node (no input at all) relies on this fallback.
            expect(getCallCount()).toBe(1);
            expect(returned).toBe('normal reply');
        });

        it('routes a plain object input through orchestration too, not just arrays/strings', async () => {
            const {getCallCount} = mockFetchAIResponse([
                success(JSON.stringify({tasks: [{content: 'task 1'}]})),
                success('task 1 done'),
                success('Aggregated summary.'),
            ]);
            const {result} = renderHook(() => useAIProcessor());
            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: {topic: 'multiple jobs'}, prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true,
                });
            });

            expect(getCallCount()).toBe(3);
            expect(returned).toBe('Aggregated summary.');
        });

        it('routes a bare primitive input (number/boolean) through orchestration too', async () => {
            const {getCallCount} = mockFetchAIResponse([
                success(JSON.stringify({tasks: [{content: 'task 1'}]})),
                success('task 1 done'),
                success('Aggregated summary.'),
            ]);
            const {result} = renderHook(() => useAIProcessor());
            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: 42, prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true,
                });
            });

            expect(getCallCount()).toBe(3);
            expect(returned).toBe('Aggregated summary.');
        });

        it('does not enter orchestration when orchestrationMode is off, even for array input', async () => {
            const {getCallCount, receivedCalls} = mockFetchAIResponse([success('normal reply')]);
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: ['url-1', 'url-2'], prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: false,
                });
            });

            expect(getCallCount()).toBe(1);
            // The array gets serialized as regular JSON input, not decomposed into tasks.
            expect(receivedCalls[0].messages[1].content).toContain('url-1');
        });

        it('reports the orchestration error when planning/agent/aggregation fails', async () => {
            mockFetchAIResponse([failure('planning model unreachable')]);

            const onError = vi.fn();
            const {result} = renderHook(() => useAIProcessor({onError}));
            let returned: any;

            await act(async () => {
                returned = await result.current.processAIRequest({
                    payload: ['url-1'], prompt: 'p', message: undefined, model: 'm', format: undefined,
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true,
                });
            });

            expect(returned).toBeNull();
            expect(onError).toHaveBeenCalledWith(expect.stringContaining('planning model unreachable'));
        });

        it('passes tools through to orchestration for per-task assignment', async () => {
            const tools = [{schema: {name: 'formInteraction', parameters: {}}, systemUserConfigValues: {requireToolUse: false}, handler: async () => ({success: true})}];
            const {receivedCalls} = mockFetchAIResponse([
                success(JSON.stringify({tasks: [{content: 'task 1', tools: ['formInteraction']}]})),
                success('task 1 done'),
                success('Done.'),
            ]);
            const {result} = renderHook(() => useAIProcessor());

            await act(async () => {
                await result.current.processAIRequest({
                    payload: ['url-1'], prompt: 'p', message: undefined, model: 'm', format: undefined, tools,
                    maxToolRetries: 3, conversationHistory: makeHistory(), orchestrationMode: true,
                });
            });

            // call 1 (index 1) is the agent call — it should have received the resolved tool.
            expect(receivedCalls[1].tools?.[0]?.schema.name).toBe('formInteraction');
        });
    });
});

describe('useAIProcessor cancelling', () => {
    beforeEach(() => {
        LlmService.reloadInstance();
    });

    /**
     * Each call stays pending until its signal aborts (then fails as aborted) or `release` resolves it. Like fetch, a
     * call made with a signal already aborted fails at once.
     */
    function mockPendingCalls () {
        const calls: {signal?: AbortSignal; release: (response: FetchAiResponse) => void}[] = [];

        LlmService.getInstance().fetchAIResponse = (params) => new Promise((resolve) => {
            calls.push({signal: params.signal, release: resolve});

            if (params.signal?.aborted) return resolve(failure('This operation was aborted'));

            params.signal?.addEventListener('abort', () => resolve(failure('This operation was aborted')));
        });

        return calls;
    }

    const request = {
        payload: 'hi', prompt: undefined, message: undefined, model: 'm', format: undefined, maxToolRetries: 3,
    };

    it('cancels the request in flight on unmount, and it ends quietly', async () => {
        const calls = mockPendingCalls();
        const onError = vi.fn();
        const onSuccess = vi.fn();
        const {result, unmount} = renderHook(() => useAIProcessor({onError, onSuccess}));

        const pending = result.current.processAIRequest({...request, conversationHistory: makeHistory()});

        await waitFor(() => expect(calls).toHaveLength(1));
        unmount();

        expect(await pending).toBeNull();
        expect(calls[0].signal?.aborted).toBe(true);
        expect(onError).not.toHaveBeenCalled();
        expect(onSuccess).not.toHaveBeenCalled();
    });

    it('does not send a request a newer one superseded before it went out', async () => {
        const calls = mockPendingCalls();
        const onError = vi.fn();
        const onSuccess = vi.fn();
        const {result} = renderHook(() => useAIProcessor({onError, onSuccess}));

        let first: Promise<unknown> | undefined;
        let second: Promise<unknown> | undefined;

        await act(async () => {
            first = result.current.processAIRequest({...request, conversationHistory: makeHistory()});
            second = result.current.processAIRequest({...request, conversationHistory: makeHistory()});
        });
        await waitFor(() => expect(calls).toHaveLength(1));
        expect(calls[0].signal?.aborted).toBe(false);

        await act(async () => {
            calls[0].release(success('fresh reply'));

            await Promise.all([first, second]);
        });

        expect(calls).toHaveLength(1);
        expect(await first).toBeNull();
        expect(await second).toBe('fresh reply');
        expect(onSuccess).toHaveBeenCalledTimes(1);
        expect(onError).not.toHaveBeenCalled();
    });

    it('lets a newer request supersede one still in flight', async () => {
        const calls = mockPendingCalls();
        const onError = vi.fn();
        const onSuccess = vi.fn();
        const {result} = renderHook(() => useAIProcessor({onError, onSuccess}));

        let first: Promise<unknown> | undefined;
        let second: Promise<unknown> | undefined;

        await act(async () => {
            first = result.current.processAIRequest({...request, conversationHistory: makeHistory()});
        });
        await waitFor(() => expect(calls).toHaveLength(1));
        await act(async () => {
            second = result.current.processAIRequest({...request, conversationHistory: makeHistory()});
        });
        await waitFor(() => expect(calls).toHaveLength(2));

        await act(async () => {
            calls[1].release(success('fresh reply'));

            await Promise.all([first, second]);
        });

        expect(calls[0].signal?.aborted).toBe(true);
        expect(await first).toBeNull();
        expect(await second).toBe('fresh reply');
        expect(onSuccess).toHaveBeenCalledTimes(1);
        expect(onSuccess).toHaveBeenCalledWith('fresh reply');
        expect(onError).not.toHaveBeenCalled();
    });
});

describe('a failure after the tools ran', () => {
    const NO_ANSWER = 'The model gave no answer (it may have stopped at its token limit).';
    const NAMED = ' Its tools had already run: formInteraction.';
    const formTool = (result: unknown = {success: true}) => [{schema: {name: 'formInteraction', parameters: {}}, systemUserConfigValues: {}, handler: async () => result}];
    // A model turn that runs the tools it was given, as the tool loop does, then gives `response`.
    const runsTools = (response: FetchAiResponse) => async (params: FetchParams) => {
        for (const tool of params.tools ?? []) await tool.handler({});

        return response;
    };

    /** The error the node reports for `request`. */
    async function reportedError (request: Partial<AIRequest>): Promise<unknown> {
        const onError = vi.fn();
        const {result} = renderHook(() => useAIProcessor({onError}));

        await act(async () => {
            await result.current.processAIRequest({
                payload: 'go', prompt: 'p', message: undefined, model: 'm', format: undefined,
                maxToolRetries: 3, conversationHistory: makeHistory(), ...request,
            });
        });

        return onError.mock.calls[0]?.[0];
    }

    beforeEach(() => {
        LlmService.reloadInstance();
    });

    it('names them when no answer comes after them, but not a tool that returned an error', async () => {
        mockFetchAIResponse([runsTools(failure(NO_ANSWER))]);
        expect(await reportedError({tools: formTool()})).toBe(`Failed to fetch AI response: ${NO_ANSWER}${NAMED}`);

        mockFetchAIResponse([runsTools(failure(NO_ANSWER))]);
        expect(await reportedError({tools: formTool({error: 'The submit button is disabled.'})})).toBe(`Failed to fetch AI response: ${NO_ANSWER}`);
    });

    it('names them when a schema\'s reformat fails or throws after them, or the reply matches the onError schema', async () => {
        const onSuccess = JSON.stringify({type: 'object', properties: {status: {type: 'string'}}});

        mockFetchAIResponse([runsTools(success('Sent the form.')), failure('connection refused')]);
        expect(await reportedError({tools: formTool(), format: {onSuccess}})).toBe(`Failed to fetch AI response (phase 2): connection refused.${NAMED}`);

        // The mock throws on the reformat: an unexpected error, named too.
        mockFetchAIResponse([runsTools(success('Sent the form.'))]);
        expect(await reportedError({tools: formTool(), format: {onSuccess}})).toBe(`Unexpected error: Mock ran out of responses at call #2.${NAMED}`);

        const onError = JSON.stringify({type: 'object', required: ['error'], properties: {error: {type: 'string'}}});

        const captcha = success(JSON.stringify({error: 'The page asked for a captcha.'}));

        // The tools' reply, then its reformat.
        mockFetchAIResponse([runsTools(captcha), captcha]);
        expect(await reportedError({tools: formTool(), format: {onSuccess, onError}})).toMatch(/onError schema[\s\S]*Its tools had already run: formInteraction\.$/);
    });

    it('names an agent\'s tools when a later step of orchestration fails', async () => {
        mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'fill in the form', tools: ['formInteraction']}]})), // planning
            runsTools(success('Form sent.')), // the agent
            failure('connection refused'), // aggregation
        ]);

        expect(await reportedError({payload: ['form'], tools: formTool(), orchestrationMode: true})).toBe(`Aggregation call failed: connection refused.${NAMED}`);
    });
});
