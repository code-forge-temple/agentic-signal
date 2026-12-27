/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {migrate} from './migrate';


describe('migrate', () => {
    const saved = (data: Record<string, unknown>) => migrate({type: 'llm-process', data}).data;

    it('moves the model and its settings of a node saved before it had agents into one', () => {
        expect(saved({title: 'AI', model: 'qwen3:8b', prompt: 'p', maxToolRetries: 3, think: true, temperatureEnabled: true, temperature: 0.2, orchestrationMode: false})).toEqual({
            title: 'AI', prompt: 'p', maxToolRetries: 3, agents: [{model: 'qwen3:8b', think: true, temperatureEnabled: true, temperature: 0.2}, null],
        });
    });

    it('gives an orchestrated one subagents that run as its own model did', () => {
        expect(saved({model: 'qwen3:8b', think: true, orchestrationMode: true}).agents).toEqual([{model: 'qwen3:8b', think: true}, {model: 'qwen3:8b', think: true}]);
    });

    it('adds the subagents\' place when a node written by a model leaves it out', () => {
        expect(saved({agents: [{model: 'qwen3:8b'}], prompt: 'p'})).toEqual({agents: [{model: 'qwen3:8b'}, null], prompt: 'p'});
    });

    it('leaves a node with both places as it is', () => {
        const node = {type: 'llm-process', data: {agents: [null, {model: 'qwen3:8b'}], prompt: 'p'}};

        expect(migrate(node)).toBe(node);
    });
});
