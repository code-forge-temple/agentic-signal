/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 ************************************************************************/

// @vitest-environment jsdom

import {act, renderHook} from '@testing-library/react';
import {beforeEach, describe, expect, it} from 'vitest';
import {useLlmSettings} from './useLlmSettings';
import {useGlobalConfig} from '../../../../../stores/globalConfig';
import {LLM_SETTINGS_STORAGE_KEY} from '../utils/llmSettings';
import {MODEL_CONTEXT_STORAGE_KEY} from '../../../../../services/llm/contextWindow';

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

beforeEach(() => {
    localStorage.clear();
    seedStore();
});

describe('useLlmSettings', () => {
    it('starts empty and persists saved settings under the prefixed storage key', () => {
        const {result} = renderHook(() => useLlmSettings());

        expect(result.current.settingsMap).toEqual({});

        act(() => { result.current.saveModelSettings('qwen3:8b', {think: true, temperature: 1.2}); });

        expect(result.current.settingsMap).toEqual({'qwen3:8b': {think: true, temperature: 1.2}});
        expect(localStorage.getItem(`agentic-signal.globalData.${LLM_SETTINGS_STORAGE_KEY}`))
            .toBe('{"qwen3:8b":{"think":true,"temperature":1.2}}');
    });

    it('does not clobber another model when saving', () => {
        const {result} = renderHook(() => useLlmSettings());

        act(() => { result.current.saveModelSettings('a:1', {think: true}); });
        act(() => { result.current.saveModelSettings('b:2', {temperature: 0.4}); });

        expect(result.current.settingsMap).toEqual({'a:1': {think: true}, 'b:2': {temperature: 0.4}});
    });

    it('ignores a save for an empty model name, so no "" entry can be created', () => {
        const {result} = renderHook(() => useLlmSettings());

        act(() => { result.current.saveModelSettings('', {think: true}); });

        expect(result.current.settingsMap).toEqual({});
    });

    it('yields an empty map for a corrupt stored value instead of throwing', () => {
        seedStore({[LLM_SETTINGS_STORAGE_KEY]: 'not json', [MODEL_CONTEXT_STORAGE_KEY]: '[]'});

        const {result} = renderHook(() => useLlmSettings());

        expect(result.current.settingsMap).toEqual({});
        expect(result.current.contextMap).toEqual({});
    });

    it('gives the models\' context lengths beside the settings, from a storage key of their own', () => {
        seedStore({[MODEL_CONTEXT_STORAGE_KEY]: '{"a:1":4096}'});

        const {result} = renderHook(() => useLlmSettings());

        act(() => { result.current.saveModelSettings('a:1', {think: true}); });

        expect(result.current.settingsMap).toEqual({'a:1': {think: true}});
        expect(result.current.contextMap).toEqual({'a:1': 4096});
    });
});

describe('useLlmSettings across two tabs', () => {
    it('merges into what storage holds, not the stale in-memory snapshot', () => {
        /*
         * The lost update: this tab's mirror is from page load, while another tab has since
         * written `b:2`. Merging into the mirror would serialise a map without `b:2` and wipe
         * it. Reading storage at write time is what preserves it.
         */
        localStorage.setItem(`${PREFIX}${LLM_SETTINGS_STORAGE_KEY}`, '{"b:2":{"temperature":1.5}}');
        useGlobalConfig.setState({globalData: {[LLM_SETTINGS_STORAGE_KEY]: '{}'}});

        const {result} = renderHook(() => useLlmSettings());

        act(() => { result.current.saveModelSettings('a:1', {think: true}); });

        const persisted: unknown = JSON.parse(localStorage.getItem(`${PREFIX}${LLM_SETTINGS_STORAGE_KEY}`)!);

        expect(persisted).toEqual({'b:2': {temperature: 1.5}, 'a:1': {think: true}});
    });
});

describe('globalConfig storage listener', () => {
    it("picks up another tab's write", () => {
        const {result} = renderHook(() => useLlmSettings());

        act(() => {
            window.dispatchEvent(new StorageEvent('storage', {
                key: `${PREFIX}${LLM_SETTINGS_STORAGE_KEY}`,
                newValue: '{"a:1":{"think":true}}',
            }));
        });

        expect(result.current.settingsMap).toEqual({'a:1': {think: true}});
    });

    it('treats a null newValue as a removal', () => {
        seedStore({[LLM_SETTINGS_STORAGE_KEY]: '{"a:1":{"think":true}}'});

        const {result} = renderHook(() => useLlmSettings());

        expect(result.current.settingsMap).toEqual({'a:1': {think: true}});

        act(() => {
            window.dispatchEvent(new StorageEvent('storage', {
                key: `${PREFIX}${LLM_SETTINGS_STORAGE_KEY}`,
                newValue: null,
            }));
        });

        expect(result.current.settingsMap).toEqual({});
    });

    it('ignores keys outside the global-config namespace', () => {
        seedStore({[LLM_SETTINGS_STORAGE_KEY]: '{"a:1":{"think":true}}'});

        const {result} = renderHook(() => useLlmSettings());

        act(() => {
            window.dispatchEvent(new StorageEvent('storage', {key: 'ollamaHost', newValue: 'http://x'}));
        });

        expect(result.current.settingsMap).toEqual({'a:1': {think: true}});
    });
});
