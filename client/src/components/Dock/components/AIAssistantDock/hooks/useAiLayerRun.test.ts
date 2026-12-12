/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {useAiLayerRun} from './useAiLayerRun';
import {AI_LAYER, WorkflowLayerApi} from '../../../../../context/LayersContextBase';
import {CommandRequest} from '../../../../../services/commandRouter';
import {NodeEnvelope} from '../../../../../types/workflow';


const mocks = vi.hoisted(() => ({
    clear: vi.fn<() => void>(),
    replaceWorkflow: vi.fn<(json: string) => void>(),
    getLayerApi: vi.fn<(id: string) => Partial<WorkflowLayerApi> | undefined>(),
    request: vi.fn<(request: CommandRequest) => Promise<NodeEnvelope>>(),
}));

vi.mock('../../../../../hooks/useLayers', () => ({useLayers: () => ({getLayerApi: mocks.getLayerApi})}));

vi.mock('../../../../../services/commandRouter', async importOriginal => ({
    ...await importOriginal<typeof import('../../../../../services/commandRouter')>(),
    CommandRouter: {getInstance: () => ({request: mocks.request})},
}));

const INPUT: NodeEnvelope = {payload: "What is new?"};

describe('useAiLayerRun', () => {
    beforeEach(() => {
        mocks.getLayerApi.mockImplementation(id => (id === AI_LAYER.id ? {clear: mocks.clear, replaceWorkflow: mocks.replaceWorkflow} : undefined));
        mocks.request.mockReturnValue(new Promise<NodeEnvelope>(() => {}));
    });

    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
    });

    it('resets the AI Buddy layer when the chat closes, with no run going', () => {
        const {unmount} = renderHook(() => useAiLayerRun());

        mocks.clear.mockClear();
        unmount();

        expect(mocks.clear).toHaveBeenCalledTimes(1);
    });

    it('cancels the run going and resets the AI Buddy layer when the chat closes', () => {
        const {result, unmount} = renderHook(() => useAiLayerRun());

        void result.current.run('research', {nodes: [], edges: []}, INPUT);

        const signal = mocks.request.mock.calls[0]?.[0].signal;

        mocks.clear.mockClear();
        unmount();

        expect(signal?.aborted).toBe(true);
        expect(mocks.clear).toHaveBeenCalledTimes(1);
    });
});
