/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 ************************************************************************/

import {beforeEach, describe, expect, it} from 'vitest';
import {runOrchestration} from './runOrchestration';
import {parseFormat} from '../formatUtils';
import {LlmService} from '../../../../../services/llm/llmService';
import {FetchAiResponse} from '../../../../../services/llm/types';
import {OrchestrationParams} from './types';

/** Mocks the public `fetchAIResponse` directly — isolates runOrchestration's own
 * planning/dependency/aggregation logic from the tool-calling loop, which has its
 * own dedicated coverage in services/llm/llmService.test.ts. */
function mockFetchAIResponse (responses: FetchAiResponse[]) {
    LlmService.reloadInstance();

    const service = LlmService.getInstance();
    let callIndex = 0;
    const receivedCalls: Parameters<LlmService['fetchAIResponse']>[0][] = [];

    service.fetchAIResponse = async (params) => {
        receivedCalls.push(params);

        const next = responses[callIndex++];

        if (!next) throw new Error(`Mock ran out of responses at call #${callIndex}`);

        return next;
    };

    return {receivedCalls, getCallCount: () => callIndex};
}

const success = (reply: string): FetchAiResponse => ({success: true, final: true, reply});
const failure = (error: string): FetchAiResponse => ({success: false, error});

function baseParams (overrides: Partial<OrchestrationParams> = {}): OrchestrationParams {
    return {
        input: ['url-1', 'url-2'],
        model: 'm',
        maxToolRetries: 3,
        ...overrides,
    };
}

describe('runOrchestration', () => {
    beforeEach(() => {
        LlmService.reloadInstance();
    });

    it('runs planning -> one agent call per task -> aggregation, and returns the raw aggregation reply', async () => {
        mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'do the thing'}]})),
            success('the thing is done'),
            success('Final summary: the thing is done.'),
        ]);

        const result = await runOrchestration(baseParams({input: ['one task']}));

        expect(result).toEqual({success: true, result: 'Final summary: the thing is done.'});
    });

    it('builds a planning system prompt from just the schema when no node-level prompt is configured', async () => {
        const {receivedCalls} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'x'}]})),
            success('response'),
            success('Done.'),
        ]);

        await runOrchestration(baseParams({prompt: undefined}));

        const planningSystemMessage = receivedCalls[0].messages.find(m => m.role === 'system');

        expect(planningSystemMessage?.content.startsWith('Your response must be valid JSON')).toBe(true);
    });

    it('builds an aggregation system prompt from just the format schema when no node-level prompt is configured', async () => {
        const {receivedCalls} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'x'}]})),
            success('response'),
            success(JSON.stringify({status: 'ok'})),
        ]);

        await runOrchestration(baseParams({
            prompt: undefined,
            format: parseFormat({onSuccess: JSON.stringify({type: 'object', properties: {status: {type: 'string'}}})}),
        }));

        const aggregationSystemMessage = receivedCalls[2].messages.find(m => m.role === 'system');

        expect(aggregationSystemMessage?.content.startsWith('Your response must be valid JSON')).toBe(true);
    });

    it('runs one agent call per planned task, in order', async () => {
        const {receivedCalls} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'task A'}, {content: 'task B'}]})),
            success('A done'),
            success('B done'),
            success('Both done.'),
        ]);

        const result = await runOrchestration(baseParams());

        expect(result).toEqual({success: true, result: 'Both done.'});
        // call 0 = planning, call 1 = agent for task A, call 2 = agent for task B, call 3 = aggregation
        expect(receivedCalls[1].messages.slice(-1)[0].content).toContain('task A');
        expect(receivedCalls[2].messages.slice(-1)[0].content).toContain('task B');
    });

    it('injects a prior task\'s output as context for a task that depends on it', async () => {
        const {receivedCalls} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [
                {content: 'produce a value'},
                {content: 'use the prior value', dependsOn: [0]},
            ]})),
            success('the produced value is 42'),
            success('used 42 successfully'),
            success('Done.'),
        ]);

        await runOrchestration(baseParams());

        const secondAgentMessage = receivedCalls[2].messages.slice(-1)[0].content;

        expect(secondAgentMessage).toContain('the produced value is 42');
        expect(secondAgentMessage).toContain('use the prior value');
    });

    it('uses a task-specific systemPrompt override instead of the node-level prompt for that task', async () => {
        const {receivedCalls} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'x', systemPrompt: 'You are a specialist.'}]})),
            success('specialist response'),
            success('Done.'),
        ]);

        await runOrchestration(baseParams({prompt: 'Generic node prompt'}));

        const agentSystemMessage = receivedCalls[1].messages.find(m => m.role === 'system');

        expect(agentSystemMessage?.content).toBe('You are a specialist.');
    });

    it('falls back to the node-level prompt for a task with no systemPrompt override', async () => {
        const {receivedCalls} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'x'}]})),
            success('response'),
            success('Done.'),
        ]);

        await runOrchestration(baseParams({prompt: 'Generic node prompt'}));

        const agentSystemMessage = receivedCalls[1].messages.find(m => m.role === 'system');

        expect(agentSystemMessage?.content).toBe('Generic node prompt');
    });

    it('resolves and passes only the tools a task was assigned', async () => {
        const handlerLog: string[] = [];
        const tools = [
            {
                schema: {name: 'toolA', description: '', parameters: {}},
                systemUserConfigValues: {requireToolUse: false},
                handler: async () => {
                    handlerLog.push('toolA');

                    return {success: true};
                },
            },
            {
                schema: {name: 'toolB', description: '', parameters: {}},
                systemUserConfigValues: {requireToolUse: false},
                handler: async () => {
                    handlerLog.push('toolB');

                    return {success: true};
                },
            },
        ];
        const {receivedCalls} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'x', tools: ['toolA']}]})),
            success('used toolA'),
            success('Done.'),
        ]);

        await runOrchestration(baseParams({tools}));

        const agentToolNames = receivedCalls[1].tools?.map(t => t.schema.name);

        expect(agentToolNames).toEqual(['toolA']);
    });

    it('passes no tools to the planning call (format-constrained output and tool_calls are mutually exclusive)', async () => {
        const tools = [{
            schema: {name: 'toolA', description: '', parameters: {}},
            systemUserConfigValues: {requireToolUse: false},
            handler: async () => ({success: true}),
        }];
        const {receivedCalls} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'x'}]})),
            success('response'),
            success('Done.'),
        ]);

        await runOrchestration(baseParams({tools}));

        expect(receivedCalls[0].tools).toBeUndefined();
    });

    it('fails with a clear error when the planning call itself fails', async () => {
        mockFetchAIResponse([failure('model unreachable')]);

        const result = await runOrchestration(baseParams());

        expect(result).toEqual({success: false, error: 'Orchestrator planning failed: model unreachable'});
    });

    it('fails when the planning reply is not valid JSON', async () => {
        mockFetchAIResponse([success('not json at all')]);

        const result = await runOrchestration(baseParams());

        expect(result.success).toBe(false);
        expect((result as any).error).toMatch(/Failed to parse orchestrator plan/);
    });

    it('answers from the input when the plan has no tasks: no agents, the aggregation continues the planning conversation', async () => {
        const {receivedCalls} = mockFetchAIResponse([success(JSON.stringify({tasks: []})), success('The files are stored.')]);

        const result = await runOrchestration(baseParams({prompt: 'NODE PROMPT', input: 'only files'}));

        expect(result).toEqual({success: true, result: 'The files are stored.'});
        expect(receivedCalls).toHaveLength(2);
        expect(receivedCalls[1].messages.map(m => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
        expect(receivedCalls[1].messages[1].content).toContain('Input:\nonly files');
        expect(receivedCalls[1].messages[3].content).toBe('The plan has no tasks, so there are no results. Give the final response to the input.');
    });

    it('reads a plan the model wrote more text after', async () => {
        const reply = '```json\n{"tasks": [{"content": "x"}]}\n```\nThe files are stored.';
        const {receivedCalls} = mockFetchAIResponse([success(reply), success('r'), success('Done.')]);

        const result = await runOrchestration(baseParams());

        expect(result).toEqual({success: true, result: 'Done.'});
        expect(receivedCalls[1].messages.slice(-1)[0].content).toBe('x');
    });

    it('drops tasks with empty/missing content but proceeds with the valid ones', async () => {
        mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: ''}, {content: '   '}, {content: 'real task'}]})),
            success('real task done'),
            success('Done.'),
        ]);

        const result = await runOrchestration(baseParams());

        expect(result).toEqual({success: true, result: 'Done.'});
    });

    it('fails when every task in the plan has empty content', async () => {
        mockFetchAIResponse([success(JSON.stringify({tasks: [{content: ''}, {content: '  '}]}))]);

        const result = await runOrchestration(baseParams());

        expect(result).toEqual({success: false, error: 'Orchestrator returned no task with content.'});
    });

    it('fails and stops immediately when an agent call fails partway through the task list', async () => {
        const {getCallCount} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'task A'}, {content: 'task B'}]})),
            failure('agent crashed'),
        ]);

        const result = await runOrchestration(baseParams());

        expect(result.success).toBe(false);
        expect((result as any).error).toMatch(/Agent call failed for task "task A/);
        expect((result as any).error).toContain('agent crashed');
        // Never attempted task B or aggregation after task A's agent call failed.
        expect(getCallCount()).toBe(2);
    });

    it('fails with a clear error when the aggregation call fails', async () => {
        mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'x'}]})),
            success('agent response'),
            failure('aggregation model down'),
        ]);

        const result = await runOrchestration(baseParams());

        expect(result).toEqual({success: false, error: 'Aggregation call failed: aggregation model down'});
    });

    it('parses the aggregation reply as an object when the format schema expects one', async () => {
        mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'x'}]})),
            success('agent response'),
            success(JSON.stringify({status: 'ok', count: 2})),
        ]);

        const result = await runOrchestration(baseParams({
            format: parseFormat({onSuccess: JSON.stringify({type: 'object', properties: {status: {type: 'string'}}})}),
        }));

        expect(result).toEqual({success: true, result: {status: 'ok', count: 2}});
    });

    it('fails when the aggregation reply cannot be parsed as the object the format schema expects', async () => {
        mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'x'}]})),
            success('agent response'),
            success('][}{'), // genuinely unparseable, even through the dirty-json sanitizer fallback
        ]);

        const result = await runOrchestration(baseParams({
            format: parseFormat({onSuccess: JSON.stringify({type: 'object'})}),
        }));

        expect(result.success).toBe(false);
        expect((result as any).error).toMatch(/Failed to parse aggregation response/);
    });

    it('fails when the aggregation result matches the onError schema', async () => {
        mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'x'}]})),
            success('agent response'),
            success(JSON.stringify({error: 'could not complete'})),
        ]);

        const result = await runOrchestration(baseParams({
            format: parseFormat({
                onSuccess: JSON.stringify({type: 'object', properties: {status: {type: 'string'}}}),
                onError: JSON.stringify({type: 'object', required: ['error'], properties: {error: {type: 'string'}}}),
            }),
        }));

        expect(result.success).toBe(false);
        expect((result as any).error).toContain('onError schema');
    });

    it('keeps each dependsOn pointing at the same task when empty tasks are dropped from the plan', async () => {
        const {receivedCalls} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [
                {content: 'a'},
                {content: ''},
                {content: 'c'},
                {content: 'd', dependsOn: [2]},
                {content: 'e', dependsOn: [1]},
            ]})),
            success('a done'),
            success('c done'),
            success('d done'),
            success('e done'),
            success('Done.'),
        ]);

        const result = await runOrchestration(baseParams());
        const userMessage = (call: number) => receivedCalls[call].messages[receivedCalls[call].messages.length - 1].content;

        expect(result).toEqual({success: true, result: 'Done.'});
        // "d" depended on "c", which is now task 2 (it was 3 with the empty one counted).
        expect(userMessage(3)).toBe('[CONTEXT FROM PRIOR TASKS]\n### Output of Task 2\nc done\n\n[YOUR TASK]\nd');
        // "e" depended on the empty task, which had nothing to pass on.
        expect(userMessage(4)).toBe('e');
    });

    it('ignores a dependsOn that is no task index, such as 0.5, instead of failing the run', async () => {
        const {receivedCalls} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'a'}, {content: 'b', dependsOn: [0.5]}]})),
            success('a done'),
            success('b done'),
            success('Done.'),
        ]);

        const result = await runOrchestration(baseParams());

        expect(result).toEqual({success: true, result: 'Done.'});
        expect(receivedCalls[2].messages[receivedCalls[2].messages.length - 1].content).toBe('b');
    });

    it('says plainly that a plan has no task list, instead of a JavaScript error', async () => {
        for (const plan of [{tasks: 'oops'}, {tasks: {content: 'x'}}, {steps: []}, null]) {
            mockFetchAIResponse([success(JSON.stringify(plan))]);

            expect(await runOrchestration(baseParams())).toEqual({success: false, error: 'Failed to parse orchestrator plan: it has no "tasks" list.'});
        }
    });

    it('drops a task that is no object, like an empty one, and goes on with the rest', async () => {
        mockFetchAIResponse([
            success(JSON.stringify({tasks: [null, 'text', {content: 'real task'}]})),
            success('real task done'),
            success('Done.'),
        ]);

        expect(await runOrchestration(baseParams())).toEqual({success: true, result: 'Done.'});
    });

    it('runs a task whose other fields have the wrong type as if they were left out, instead of failing the run', async () => {
        const {receivedCalls} = mockFetchAIResponse([
            success(JSON.stringify({tasks: [
                {content: 'a'},
                {content: ''},
                {content: 'b', dependsOn: 1, tools: 'search', systemPrompt: 5},
                {content: 'c', dependsOn: '0'},
            ]})),
            success('a done'),
            success('b done'),
            success('c done'),
            success('Done.'),
        ]);

        const result = await runOrchestration(baseParams());
        const call = (index: number) => receivedCalls[index];

        expect(result).toEqual({success: true, result: 'Done.'});
        // No system prompt from a number, no tools from a string, no context from a dependsOn that isn't a list.
        expect(call(2).messages).toEqual([{role: 'user', content: 'b'}]);
        expect(call(2).tools).toBeUndefined();
        expect(call(3).messages).toEqual([{role: 'user', content: 'c'}]);
    });

    it('leaves the aggregation reply as a plain string when no format is configured', async () => {
        mockFetchAIResponse([
            success(JSON.stringify({tasks: [{content: 'x'}]})),
            success('agent response'),
            success('  plain text summary  '),
        ]);

        const result = await runOrchestration(baseParams());

        expect(result).toEqual({success: true, result: '  plain text summary  '});
    });

    it('continues the planning conversation in the aggregation, under the node\'s prompt: the input, the plan, then the results', async () => {
        const plan = JSON.stringify({tasks: [{content: 'refund rules'}]});
        const {receivedCalls} = mockFetchAIResponse([success(plan), success('Full refund until 27 Feb.'), success('No.')]);

        await runOrchestration(baseParams({prompt: 'NODE PROMPT', input: 'If I cancel on 5 March, do I get my money back?'}));

        const aggregation = receivedCalls[2].messages;

        expect(aggregation.map(m => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
        expect(aggregation[0].content).toBe('NODE PROMPT');
        expect(aggregation[1]).toEqual(receivedCalls[0].messages[1]);
        expect(aggregation[1].content).toContain('If I cancel on 5 March, do I get my money back?');
        expect(aggregation[2].content).toBe(plan);
        expect(aggregation[3].content).toContain('**Request:** refund rules\n**Response:** Full refund until 27 Feb.');
    });

    it('keeps the tool list out of the planning request the aggregation reads: it has no tools to call', async () => {
        const tool = {schema: {name: 'lookupThing', description: 'Looks things up.', parameters: {}}, systemUserConfigValues: {requireToolUse: false}, handler: async () => 'r'};
        const {receivedCalls} = mockFetchAIResponse([success(JSON.stringify({tasks: [{content: 'x'}]})), success('r'), success('Done.')]);

        await runOrchestration(baseParams({input: 'THE INPUT', tools: [tool]}));

        const planningRequest = receivedCalls[0].messages[1].content;
        const keptRequest = receivedCalls[2].messages[0].content;

        expect(planningRequest).toContain('lookupThing');
        expect(keptRequest).not.toContain('lookupThing');
        expect(keptRequest).toContain('Input:\nTHE INPUT');
    });
});

describe('runOrchestration with tools for the planner', () => {
    beforeEach(() => {
        LlmService.reloadInstance();
    });

    const plannerTool = {
        schema: {name: 'searchDocuments', description: 'Searches the documents.', parameters: {}},
        systemUserConfigValues: {requireToolUse: true},
        handler: async () => 'passages',
    };
    const PLAN = JSON.stringify({tasks: [{content: 'x'}]});

    it('plans with the tools, asked for the plan; a reply that isn\'t a plan is planned again without them, not reshaped', async () => {
        const {receivedCalls} = mockFetchAIResponse([
            success('The answer is x (notes.md).'),
            success(PLAN),
            success('r'),
            success('Done.'),
        ]);

        const result = await runOrchestration(baseParams({prompt: 'NODE PROMPT', plannerTools: [plannerTool]}));

        expect(result).toEqual({success: true, result: 'Done.'});
        expect(receivedCalls[0].tools?.map(t => t.schema.name)).toEqual(['searchDocuments']);
        expect(receivedCalls[0].format).toBeUndefined();
        expect(receivedCalls[0].messages[0].content.startsWith('NODE PROMPT\n\nYour response must be valid JSON')).toBe(true);
        // The planning request again, held to the plan's schema: the answer the first call gave isn't in it.
        expect(receivedCalls[1].tools).toBeUndefined();
        expect(receivedCalls[1].format).toBeDefined();
        expect(receivedCalls[1].messages).toEqual(receivedCalls[0].messages);
    });

    it('continues the aggregation from the plan in the plan\'s shape, after the request with the input', async () => {
        const {receivedCalls} = mockFetchAIResponse([success('Task 1: look up x.'), success(PLAN), success('r'), success('Done.')]);

        await runOrchestration(baseParams({plannerTools: [plannerTool]}));

        const aggregation = receivedCalls[3].messages;

        expect(aggregation.map(m => m.role)).toEqual(['user', 'assistant', 'user']);
        expect(aggregation[0]).toEqual(receivedCalls[0].messages[1]);
        expect(aggregation[1].content).toBe(PLAN);
    });

    it('keeps the first planning reply when it already has the plan\'s shape', async () => {
        const {getCallCount} = mockFetchAIResponse([success(PLAN), success('r'), success('Done.')]);

        const result = await runOrchestration(baseParams({plannerTools: [plannerTool]}));

        expect(result).toEqual({success: true, result: 'Done.'});
        expect(getCallCount()).toBe(3);
    });

    it('keeps a first reply whose tasks the agents can use, though it isn\'t exactly the plan\'s shape', async () => {
        const offShape = JSON.stringify({tasks: [{content: 'x'}, {tools: ['searchDocuments']}]});
        const {receivedCalls, getCallCount} = mockFetchAIResponse([success(offShape), success('r'), success('Done.')]);

        const result = await runOrchestration(baseParams({plannerTools: [plannerTool]}));

        expect(result).toEqual({success: true, result: 'Done.'});
        expect(getCallCount()).toBe(3);
        expect(receivedCalls[1].messages.slice(-1)[0].content).toBe('x');
    });

    it('keeps an empty plan from the call with the tools: it isn\'t planned again', async () => {
        const {getCallCount} = mockFetchAIResponse([success(JSON.stringify({tasks: []})), success('The files are stored.')]);

        const result = await runOrchestration(baseParams({plannerTools: [plannerTool]}));

        expect(result).toEqual({success: true, result: 'The files are stored.'});
        expect(getCallCount()).toBe(2);
    });

    it('plans again without the tools when the call with them fails', async () => {
        const {receivedCalls} = mockFetchAIResponse([failure('The model gave no answer.'), success(PLAN), success('r'), success('Done.')]);

        const result = await runOrchestration(baseParams({plannerTools: [plannerTool]}));

        expect(result).toEqual({success: true, result: 'Done.'});
        expect(receivedCalls[1].tools).toBeUndefined();
        expect(receivedCalls[1].format).toBeDefined();
    });

    it('fails planning with the second call\'s error when planning without the tools fails too', async () => {
        const {getCallCount} = mockFetchAIResponse([failure('RAG retrieval failed: Weaviate down'), failure('model down')]);

        const result = await runOrchestration(baseParams({plannerTools: [plannerTool]}));

        expect(result).toEqual({success: false, error: 'Orchestrator planning failed: model down'});
        expect(getCallCount()).toBe(2);
    });

    it('doesn\'t plan again once the run is cancelled', async () => {
        const controller = new AbortController();

        controller.abort();

        const {getCallCount} = mockFetchAIResponse([failure('Cancelled')]);

        const result = await runOrchestration(baseParams({plannerTools: [plannerTool], signal: controller.signal}));

        expect(result).toEqual({success: false, error: 'Orchestrator planning failed: Cancelled'});
        expect(getCallCount()).toBe(1);
    });

    it('gives the agents only the tools their tasks were given, not the planner\'s', async () => {
        const {receivedCalls} = mockFetchAIResponse([success(PLAN), success('r'), success('Done.')]);

        await runOrchestration(baseParams({plannerTools: [plannerTool]}));

        expect(receivedCalls[1].tools).toBeUndefined();
    });
});

