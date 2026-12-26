/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useCallback, useEffect, useMemo} from "react";
import {LlmService} from "../services/llm/llmService";
import {MODEL_CONTEXT_STORAGE_KEY, readModelContextMap, withModelContext} from "../services/llm/contextWindow";
import {getPersistedValue, useGlobalConfig} from "../stores/globalConfig";
import {writeJsonRecord} from "../utils/jsonRecord";


/** The largest context window of each model asked about so far, and how to add one. */
export function useModelContextMap () {
    const rawContext = useGlobalConfig(state => state.globalData[MODEL_CONTEXT_STORAGE_KEY]);
    const setGlobalData = useGlobalConfig(state => state.setGlobalData);
    const contextMap = useMemo(() => readModelContextMap(rawContext), [rawContext]);

    const rememberModelContextLength = useCallback((model: string, contextLength: number | null) => {
        if (!model) return;

        // From storage, not from the store's mirror: that one lacks what another tab wrote.
        const current = readModelContextMap(getPersistedValue(MODEL_CONTEXT_STORAGE_KEY));

        // Never overwrite: a cached answer (null included) is what stops the effect below from asking forever.
        if (model in current) return;

        setGlobalData(MODEL_CONTEXT_STORAGE_KEY, writeJsonRecord(withModelContext(current, model, contextLength)), true);
    }, [setGlobalData]);

    return {contextMap, rememberModelContextLength};
}

/** The model's largest context window: null when Ollama doesn't say, undefined until it's known. Asks only while `isNeeded`. */
export function useModelContextLength (model: string, isNeeded: boolean): number | null | undefined {
    const {contextMap, rememberModelContextLength} = useModelContextMap();

    /*
     * contextMap is both read and written here, but a cached value (null included)
     * short-circuits before the request, so the re-run terminates.
     */
    useEffect(() => {
        if (!isNeeded || !model) return;

        if (model in contextMap) return;

        let cancelled = false;

        LlmService.getInstance().fetchModelContextLength(model)
            .then(response => {
                // Nothing is recorded on failure: null is cached permanently, so a transient
                // outage must not be mistaken for "this model reports no length".
                if (cancelled || !response.success) return;

                rememberModelContextLength(model, response.contextLength);
            })
            .catch(() => { /* host unreachable — the slider keeps its fallback ceiling */ });

        return () => { cancelled = true; };
    }, [isNeeded, model, contextMap, rememberModelContextLength]);

    return contextMap[model];
}
