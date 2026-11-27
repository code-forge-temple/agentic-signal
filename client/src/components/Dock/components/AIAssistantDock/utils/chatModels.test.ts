/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {chatModelsPrompt} from './chatModels';


describe('chatModelsPrompt', () => {
    it('lists each model with its size and capabilities, marks a cloud one, and asks for a local one', () => {
        const prompt = chatModelsPrompt([
            {name: 'llama3.1:8b', parameterSize: '8.0B', capabilities: ['completion', 'tools']},
            {name: 'gpt-oss:20b-cloud', parameterSize: '20.9B', capabilities: ['completion', 'tools', 'thinking']},
            {name: 'old:latest'},
        ]);

        expect(prompt).toContain('- llama3.1:8b (8.0B; completion, tools)\n');
        expect(prompt).toContain('- gpt-oss:20b-cloud (20.9B; completion, tools, thinking; cloud)\n');
        expect(prompt).toContain('- old:latest\n');
        expect(prompt).toContain('a local model rather than a cloud one');
    });

    it('adds nothing when no model is known', () => {
        expect(chatModelsPrompt([])).toBe('');
    });
});
