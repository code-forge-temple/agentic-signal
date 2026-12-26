/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {requestSettings} from './runSettings';
import {defaultLlmProcessNodeData} from '../types/workflow';


describe('requestSettings', () => {
    const data = {...defaultLlmProcessNodeData, model: 'qwen3:8b', temperature: 0.2, contextWindow: 8192};

    it('sends the temperature and the context window only while they are turned on', () => {
        expect(requestSettings(data)).toMatchObject({temperature: undefined, contextWindow: undefined});
        expect(requestSettings({...data, temperatureEnabled: true, contextWindowEnabled: true})).toMatchObject({temperature: 0.2, contextWindow: 8192});
    });

    it('sends no context window for a cloud model, nor for a node saved before there was the setting', () => {
        expect(requestSettings({...data, model: 'gpt-oss:120b-cloud', contextWindowEnabled: true}).contextWindow).toBeUndefined();
        expect(requestSettings({model: 'qwen3:8b', maxFeedbackLoops: 0, maxToolRetries: 3} as typeof data).contextWindow).toBeUndefined();
    });
});
