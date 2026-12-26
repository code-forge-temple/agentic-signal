/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {isCloudModel} from "../../../../services/llm/contextWindow";
import {defaultLlmProcessNodeData, LlmProcessNodeData} from "../types/workflow";


/** The node's run settings, each falling back to its default. */
export function runSettings (data: LlmProcessNodeData) {
    const defaults = defaultLlmProcessNodeData;

    return {
        maxFeedbackLoops: data.maxFeedbackLoops ?? defaults.maxFeedbackLoops,
        maxToolRetries: data.maxToolRetries ?? defaults.maxToolRetries,
        think: data.think ?? defaults.think,
        temperatureEnabled: data.temperatureEnabled ?? defaults.temperatureEnabled,
        temperature: data.temperature ?? defaults.temperature,
        contextWindowEnabled: data.contextWindowEnabled ?? defaults.contextWindowEnabled,
        contextWindow: data.contextWindow ?? defaults.contextWindow,
        orchestrationMode: data.orchestrationMode ?? defaults.orchestrationMode,
    };
}

/** The run settings an AI request takes: the temperature and the context window only while they're turned on. */
export function requestSettings (data: LlmProcessNodeData) {
    const {maxToolRetries, think, temperatureEnabled, temperature, contextWindowEnabled, contextWindow, orchestrationMode} = runSettings(data);

    return {
        maxToolRetries,
        think,
        orchestrationMode,
        temperature: temperatureEnabled ? temperature : undefined,
        // A cloud model always has its largest window.
        contextWindow: contextWindowEnabled && !isCloudModel(data.model) ? contextWindow : undefined,
    };
}
