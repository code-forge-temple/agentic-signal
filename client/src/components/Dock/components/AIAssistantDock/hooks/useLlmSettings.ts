/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useCallback, useMemo} from 'react';
import {getPersistedValue, useGlobalConfig} from '../../../../../stores/globalConfig';
import {
    LLM_SETTINGS_STORAGE_KEY,
    LlmSettings,
    readLlmSettingsMap,
    withModelSettings
} from '../utils/llmSettings';
import {useModelContextMap} from '../../../../../hooks/useModelContextLength';
import {writeJsonRecord} from '../../../../../utils/jsonRecord';


/**
 * Owner of the per-model settings kept in the global config store: the storage key, the
 * `string | undefined | "" | corrupt` handling, and the writes all live here so the chat panel,
 * header and settings dialog can each just read what they need, the models' context lengths with them.
 */
export const useLlmSettings = () => {
    // Selector subscriptions rather than a bare `useGlobalConfig()`: these re-render only when
    // their own key changes, and — because the selected value is a stable string — they keep
    // the memos below honest.
    const rawSettings = useGlobalConfig(state => state.globalData[LLM_SETTINGS_STORAGE_KEY]);
    const {contextMap} = useModelContextMap();
    const setGlobalData = useGlobalConfig(state => state.setGlobalData);

    /*
     * Load-bearing, not an optimisation: the settings dialog seeds its draft from an effect
     * keyed on `settingsMap`. If this re-parsed into a fresh object every render, that effect
     * would reseed continuously and snap the sliders back mid-drag.
     */
    const settingsMap = useMemo(() => readLlmSettingsMap(rawSettings), [rawSettings]);

    const saveModelSettings = useCallback((model: string, settings: LlmSettings) => {
        if (!model) return;

        /*
         * Read from storage, not from `settingsMap` and not from the store's mirror. Closing
         * over the rendered map would make this callback unstable; the mirror is a snapshot
         * from page load, so merging into it would drop another tab's writes.
         */
        const current = readLlmSettingsMap(getPersistedValue(LLM_SETTINGS_STORAGE_KEY));

        setGlobalData(LLM_SETTINGS_STORAGE_KEY, writeJsonRecord(withModelSettings(current, model, settings)), true);
    }, [setGlobalData]);

    return {settingsMap, contextMap, saveModelSettings};
};
