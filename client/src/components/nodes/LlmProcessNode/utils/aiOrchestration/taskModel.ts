/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {modelCallsTools, modelReadsImages} from "../../../../../stores/ollamaModels";
import {AgentCall, OrchestrationParams} from "./types";


/**
 * The model and settings for a task: the subagents', or the agent's own when the task has tools or images the subagents'
 * model can't use, which Ollama would refuse. Undefined for the agent's own. When Ollama doesn't say, the subagents' it is.
 */
export async function subagentFor (params: OrchestrationParams, needs: {tools: boolean; images: boolean}): Promise<AgentCall | undefined> {
    const {model, subagent} = params;

    if (!subagent || subagent.model === model) return subagent;

    const lacksTools = needs.tools && await modelCallsTools(subagent.model) === false;
    const lacksImages = needs.images && await modelReadsImages(subagent.model) === false;

    if (!lacksTools && !lacksImages) return subagent;

    console.warn(`[AI Orchestration] "${subagent.model}" can't ${lacksTools ? "call tools" : "read images"}: "${model}" does this task.`);

    return undefined;
}
