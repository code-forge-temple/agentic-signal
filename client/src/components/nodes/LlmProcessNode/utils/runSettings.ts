/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {isCloudModel} from "../../../../services/llm/contextWindow";
import {canThink} from "../../../../stores/ollamaModels";
import {AgentSettings, defaultAgentSettings, defaultLlmProcessNodeData, LlmProcessNodeData} from "../types/workflow";
import {AgentCall} from "./aiOrchestration";


/** An agent's settings, each falling back to its default. */
const agentSettings = (agent: AgentSettings): AgentSettings => ({
    model: agent.model,
    think: agent.think ?? defaultAgentSettings.think,
    temperatureEnabled: agent.temperatureEnabled ?? defaultAgentSettings.temperatureEnabled,
    temperature: agent.temperature ?? defaultAgentSettings.temperature,
    contextWindowEnabled: agent.contextWindowEnabled ?? defaultAgentSettings.contextWindowEnabled,
    contextWindow: agent.contextWindow ?? defaultAgentSettings.contextWindow,
});

/** The node's run settings, each falling back to its default; null for an agent or subagents that are off. */
export function runSettings ({agents: [agent, subagent], maxFeedbackLoops, maxToolRetries}: LlmProcessNodeData) {
    return {
        agent: agent && agentSettings(agent),
        subagent: subagent && agentSettings(subagent),
        maxFeedbackLoops: maxFeedbackLoops ?? defaultLlmProcessNodeData.maxFeedbackLoops,
        maxToolRetries: maxToolRetries ?? defaultLlmProcessNodeData.maxToolRetries,
    };
}

/**
 * What a request with an agent's settings sends: the temperature and the context window only while they're turned on. A
 * cloud model always has its largest window, and Ollama refuses to have a model think that can't.
 */
function agentCall ({model, think, temperatureEnabled, temperature, contextWindowEnabled, contextWindow}: AgentSettings): AgentCall {
    return {
        model,
        think: think && canThink(model),
        temperature: temperatureEnabled ? temperature : undefined,
        contextWindow: contextWindowEnabled && !isCloudModel(model) ? contextWindow : undefined,
    };
}

/**
 * The run settings an AI request takes: who the request goes to, and how the work is shared out. With the agent off, the
 * request goes to a subagent for each element of a list.
 */
export function requestSettings (data: LlmProcessNodeData) {
    const {agent, subagent, maxToolRetries} = runSettings(data);

    if (!agent) return {...agentCall(subagent!), maxToolRetries, orchestrationMode: false, subagent: undefined, eachElement: true};

    return {
        ...agentCall(agent),
        maxToolRetries,
        orchestrationMode: Boolean(subagent),
        subagent: subagent ? agentCall(subagent) : undefined,
        eachElement: false,
    };
}
