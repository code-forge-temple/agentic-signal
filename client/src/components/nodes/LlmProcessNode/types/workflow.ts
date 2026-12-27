/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

/* eslint-disable max-len */

import type {BaseNodeData} from "../../../../types/workflow";
import type {Node} from '@xyflow/react';
import type {NODE_TYPE} from "../constants";
import {z} from 'zod';
import {ROLE} from "../../../../constants";
import {CONTEXT_WINDOW_MIN, DEFAULT_CONTEXT_WINDOW} from "../../../../services/llm/contextWindow";


/** Which model does a job, and how it runs. */
export const AgentSettingsSchema = z.object({
    model: z.string().describe("LLM model name from Ollama"),
    think: z.boolean().optional().describe("Enable thinking mode for supported models (e.g. deepseek-r1)"),
    temperatureEnabled: z.boolean().optional().describe("Whether to override the default model temperature"),
    temperature: z.number().min(0).max(2).optional().default(0.8).describe("Sampling temperature (0 = deterministic, 2 = very random)"),
    contextWindowEnabled: z.boolean().optional().describe("Whether to set the context window; when off, Ollama picks it (4096 on most computers)"),
    contextWindow: z.number().int().min(CONTEXT_WINDOW_MIN).optional().default(DEFAULT_CONTEXT_WINDOW).describe("Context window in tokens: how much the model can read and write in one request, together. A larger one takes more memory. Cloud models always use their maximum"),
});

export type AgentSettings = z.infer<typeof AgentSettingsSchema>;

export const LlmProcessNodeDataSchema = z.object({
    agents: z.tuple([AgentSettingsSchema.nullable(), AgentSettingsSchema.nullable()])
        .refine(agents => agents.some(agent => agent !== null), "one of the two agents has to be on")
        .describe("Who does the work: the agent, then the subagents, null for the one that's off; one of the two is always on. Agent alone: it does it all. Both (AI orchestration): the agent splits the input into subtasks, a subagent does each of them, one after the other, and the agent writes the final answer from their results. With a RAG node, that needs an agent whose model calls tools; with any other, the node makes a single call. Subagents alone: each element of an array input goes to a subagent of its own, with the prompt, message, format and tools of the node, and the output is the array of their answers, in the same order; any other input is a single call. A JSONata expression that makes the array needs [...] around it, such as [pages.text]: without it, a result with one element comes out as that element, not as an array"),
    prompt: z.string().optional().describe("System prompt to guide the LLM behaviour"),
    format: z.object({
        onSuccess: z.string().optional().describe("JSON Schema string for Ollama structured output on success — constrains the LLM reply shape for successful responses"),
        onError: z.string().optional().describe("JSON Schema string for Ollama structured output on error — constrains the LLM reply shape when the node is handling an error"),
    }).optional().describe("Structured output schemas passed to Ollama to constrain LLM response format"),
    message: z.object({
        prefix: z.string().optional().describe("Text prepended to the user message before sending to the LLM"),
        suffix: z.string().optional().describe("Text appended to the user message before sending to the LLM"),
    }).optional().describe("Message wrapper applied around the incoming data"),
    maxFeedbackLoops: z.number().int().nonnegative().describe("Maximum number of feedback iterations before stopping"),
    maxToolRetries: z.number().int().nonnegative().describe("Maximum number of retries when a tool call fails"),
    conversationHistory: z.array(z.object({
        role: z.enum([ROLE.SYSTEM, ROLE.USER, ROLE.ASSISTANT]),
        content: z.string(),
    })).optional().describe("Retained conversation history for multi-turn interactions"),
});

export type LlmProcessNodeData = z.infer<typeof LlmProcessNodeDataSchema>;

/** Saves changes to the node's settings. */
export type ChangeLlmProcessNodeData = (data: Partial<LlmProcessNodeData>) => void;

export function assertIsLlmProcessNodeData (data: unknown): asserts data is LlmProcessNodeData {
    LlmProcessNodeDataSchema.parse(data);
}

export type LlmProcessNode = Node<BaseNodeData & LlmProcessNodeData> & { type: typeof NODE_TYPE };

export const defaultAgentSettings: AgentSettings = {
    model: "",
    think: false,
    temperatureEnabled: false,
    temperature: 0.8,
    contextWindowEnabled: false,
    contextWindow: DEFAULT_CONTEXT_WINDOW,
};

export const defaultLlmProcessNodeData: LlmProcessNodeData = {
    agents: [defaultAgentSettings, null],
    prompt: "",
    message: undefined,
    format: {},
    maxFeedbackLoops: 0,
    maxToolRetries: 3,
    conversationHistory: [],
}