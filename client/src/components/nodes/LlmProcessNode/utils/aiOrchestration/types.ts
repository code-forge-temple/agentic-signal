/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {Message} from "../../../../../services/llm/types";
import {SystemUserConfigValues, ToolSchema} from "../../../../../types/tool.types";
import type {ParsedFormat} from "../formatUtils";
import type {AttachedSection} from "@shared/utils";

export type AgentTask = {
    /** The content/request the individual agent should process. */
    content: string;
    /** Optional per-task system prompt override decided by the orchestrator. */
    systemPrompt?: string;
    /** Tool names (exact) the orchestrator decided this task needs.
     *  Only tools in this list are passed to the agent call.
     *  The original requireToolUse flag on each tool is preserved. */
    tools?: string[];
    /** Names of the attached files the orchestrator gave this task (see assignFiles for those its agent gets). */
    files?: string[];
    /** Zero-based indices of earlier tasks whose output this task depends on.
     *  Only backward references (index < this task's index) are valid.
     *  The referenced tasks' outputs are injected as context into this agent's prompt. */
    dependsOn?: number[];
};

export type AgentTaskResult = {
    task: AgentTask;
    /** Names of the files its agent got. The task's text may not say which they were. */
    files?: string[];
    response: string;
};

/** The model a request goes to, and how it runs. */
export type AgentCall = {
    model: string;
    think?: boolean;
    temperature?: number;
    contextWindow?: number;
};

export type RunSingleCallParams = {
    messages: Message[];
    model: string;
    format?: object;
    tools?: {
        schema: ToolSchema;
        systemUserConfigValues: SystemUserConfigValues;
        handler: (params: any) => Promise<any>;
    }[];
    maxToolRetries: number;
    think?: boolean;
    temperature?: number;
    contextWindow?: number;
    signal?: AbortSignal;
};

type OrchestrationTools = {
    schema: ToolSchema;
    systemUserConfigValues: SystemUserConfigValues;
    handler: (params: any) => Promise<any>;
}[];

export type OrchestrationParams = {
    /** Accepts any value; orchestration mode is only entered when the caller (see the
     *  `isOrchestrated` in utils/aiRequest.ts) confirms it isn't null/undefined. */
    input: unknown;
    /** The files the tasks share out, when they aren't the ones attached to `input`. */
    files?: AttachedSection[];
    prompt?: string;
    /** Plans the tasks and writes the final answer, and does the tasks when there's no `subagent`. */
    model: string;
    /** Does the tasks, instead of `model` with its settings below. */
    subagent?: AgentCall;
    /** The node's format, already parsed (see requestFormat in aiRequest.ts): it shapes the aggregation's output. */
    format?: ParsedFormat;
    tools?: OrchestrationTools;
    /**
     * Tools the planner may use while it plans (the RAG node's search, say). The plan is then asked for in the system
     * prompt, as a call with tools can't have a format, and asked for again without them when that call fails or gives
     * no task.
     */
    plannerTools?: OrchestrationTools;
    maxToolRetries: number;
    think?: boolean;
    temperature?: number;
    contextWindow?: number;
    /** Cancels every call of the orchestration (planning, agents, aggregation). */
    signal?: AbortSignal;
};

export type OrchestrationResult =
    | { success: true; result: unknown }
    | { success: false; error: string };
