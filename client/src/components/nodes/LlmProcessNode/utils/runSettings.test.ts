/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {beforeEach, describe, expect, it} from 'vitest';
import {requestSettings, runSettings} from './runSettings';
import {AgentSettings, defaultAgentSettings, defaultLlmProcessNodeData, LlmProcessNodeData} from '../types/workflow';
import {useOllamaModels} from '../../../../stores/ollamaModels';


const settings = (agent: Partial<AgentSettings> | null): AgentSettings | null => agent && {...defaultAgentSettings, ...agent};
const node = (agent: Partial<AgentSettings> | null, subagent: Partial<AgentSettings> | null = null): LlmProcessNodeData =>
    ({...defaultLlmProcessNodeData, agents: [settings(agent), settings(subagent)]});

beforeEach(() => {
    useOllamaModels.setState({modelDetails: []});
});

describe('requestSettings', () => {
    it('sends the temperature and the context window only while they are turned on', () => {
        const set = {model: 'qwen3:8b', temperature: 0.2, contextWindow: 8192};

        expect(requestSettings(node(set))).toMatchObject({model: 'qwen3:8b', temperature: undefined, contextWindow: undefined});
        expect(requestSettings(node({...set, temperatureEnabled: true, contextWindowEnabled: true}))).toMatchObject({temperature: 0.2, contextWindow: 8192});
    });

    it('sends no context window for a cloud model, nor for an agent that leaves its settings out', () => {
        expect(requestSettings(node({model: 'gpt-oss:120b-cloud', contextWindowEnabled: true})).contextWindow).toBeUndefined();
        expect(requestSettings({...defaultLlmProcessNodeData, agents: [{model: 'qwen3:8b'} as AgentSettings, null]})).toMatchObject({think: false, contextWindow: undefined});
    });

    it('is orchestrated with subagents only, each with settings of their own', () => {
        const planner = {model: 'qwen3:8b', think: true, contextWindow: 4096, contextWindowEnabled: true};

        expect(requestSettings(node(planner))).toMatchObject({orchestrationMode: false, subagent: undefined, eachElement: false});
        expect(requestSettings(node(planner, {model: 'ocr:1b', contextWindow: 8192, contextWindowEnabled: true}))).toMatchObject({
            orchestrationMode: true, model: 'qwen3:8b', think: true, contextWindow: 4096, subagent: {model: 'ocr:1b', think: false, contextWindow: 8192},
        });
    });

    it('goes to a subagent for each element, without orchestration, when the agent is off', () => {
        const sent = requestSettings(node(null, {model: 'ocr:1b', temperature: 0, temperatureEnabled: true}));

        expect(sent).toMatchObject({model: 'ocr:1b', temperature: 0, orchestrationMode: false, subagent: undefined, eachElement: true});
    });

    it('has no model think that can\'t, by Ollama\'s list', () => {
        useOllamaModels.setState({modelDetails: [
            {name: 'llama3.2:3b', capabilities: ['completion', 'tools']},
            {name: 'qwen3:8b', capabilities: ['completion', 'thinking']},
            {name: 'old:1b'},
        ]});

        expect(requestSettings(node({model: 'llama3.2:3b', think: true})).think).toBe(false);
        expect(requestSettings(node({model: 'qwen3:8b', think: true}, {model: 'llama3.2:3b', think: true}))).toMatchObject({think: true, subagent: {think: false}});
        expect([requestSettings(node({model: 'old:1b', think: true})).think, requestSettings(node({model: 'unlisted:1b', think: true})).think]).toEqual([true, true]);
    });
});

describe('runSettings', () => {
    it('gives what a node leaves out its default', () => {
        expect(runSettings({agents: [{model: 'm'}, null]} as unknown as LlmProcessNodeData)).toEqual({
            agent: {...defaultAgentSettings, model: 'm'}, subagent: null, maxFeedbackLoops: 0, maxToolRetries: 3,
        });
    });
});
