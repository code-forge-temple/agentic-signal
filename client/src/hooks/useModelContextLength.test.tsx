/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {act, cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {useModelContextLength, useModelContextMap} from './useModelContextLength';
import {LlmService} from '../services/llm/llmService';
import {MODEL_CONTEXT_STORAGE_KEY} from '../services/llm/contextWindow';
import {useGlobalConfig} from '../stores/globalConfig';


const PREFIX = 'agentic-signal.globalData.';

/*
 * Seeds BOTH sides: the writers read localStorage (so a merge can see another tab's work) while
 * the hook renders from the store's in-memory mirror. The store is a module singleton shared by
 * every test file in the same worker, so it is reset in beforeEach too.
 */
const seedStore = (globalData: Record<string, string | undefined> = {}) => {
    useGlobalConfig.setState({globalData});

    for (const [key, value] of Object.entries(globalData)) {
        if (value !== undefined) localStorage.setItem(`${PREFIX}${key}`, value);
    }
};

// A hook still mounted would ask again for the next test.
afterEach(cleanup);

beforeEach(() => {
    localStorage.clear();
    seedStore();
});

describe('useModelContextMap', () => {
    it('records a null context length as a present key — the invariant the dialog effect relies on', () => {
        const {result} = renderHook(() => useModelContextMap());

        act(() => { result.current.rememberModelContextLength('a:1', null); });

        expect('a:1' in result.current.contextMap).toBe(true);
        expect(result.current.contextMap['a:1']).toBeNull();
    });

    it('refuses to overwrite an already-cached context length', () => {
        const {result} = renderHook(() => useModelContextMap());

        act(() => { result.current.rememberModelContextLength('a:1', 4096); });
        act(() => { result.current.rememberModelContextLength('a:1', 8192); });

        expect(result.current.contextMap['a:1']).toBe(4096);
    });

    it('does not resurrect a context length another tab removed', () => {
        localStorage.setItem(`${PREFIX}${MODEL_CONTEXT_STORAGE_KEY}`, '{}');
        useGlobalConfig.setState({globalData: {[MODEL_CONTEXT_STORAGE_KEY]: '{"a:1":4096}'}});

        const {result} = renderHook(() => useModelContextMap());

        // The stale mirror still lists a:1, but storage does not — so this must write, not skip.
        act(() => { result.current.rememberModelContextLength('a:1', 8192); });

        const persisted: unknown = JSON.parse(localStorage.getItem(`${PREFIX}${MODEL_CONTEXT_STORAGE_KEY}`)!);

        expect(persisted).toEqual({'a:1': 8192});
    });
});

describe('useModelContextLength', () => {
    const ask = vi.fn();

    beforeEach(() => {
        ask.mockReset();
        LlmService.getInstance().fetchModelContextLength = ask;
    });

    it('asks once and remembers, also that Ollama doesn\'t say', async () => {
        ask.mockResolvedValue({success: true, contextLength: null});

        const {result, rerender} = renderHook(({model}) => useModelContextLength(model, true), {initialProps: {model: 'a:1'}});

        await waitFor(() => expect(result.current).toBeNull());
        rerender({model: 'a:1'});
        expect(ask).toHaveBeenCalledTimes(1);

        ask.mockResolvedValue({success: true, contextLength: 262144});
        rerender({model: 'b:2'});
        await waitFor(() => expect(result.current).toBe(262144));
        expect(ask).toHaveBeenCalledTimes(2);
    });

    it('remembers nothing when Ollama can\'t be reached, and asks nothing without a model or while it isn\'t needed', async () => {
        ask.mockResolvedValue({success: false, error: 'host unreachable'});

        const {result} = renderHook(() => useModelContextLength('a:1', true));

        await act(async () => { await Promise.resolve(); });
        expect(result.current).toBeUndefined();
        expect(localStorage.getItem(`${PREFIX}${MODEL_CONTEXT_STORAGE_KEY}`)).toBeNull();

        ask.mockClear();
        renderHook(() => useModelContextLength('', true));
        renderHook(() => useModelContextLength('a:1', false));
        expect(ask).not.toHaveBeenCalled();
    });
});
