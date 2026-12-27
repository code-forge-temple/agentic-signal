/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {extractBalancedJsonObject} from "../../../../../services/llm/leakedToolCalls";
import {extractImagesAndRemove} from "../../../../../services/llm/messages";
import {FetchAiResponse, Message, MessageRole} from "../../../../../services/llm/types";
import {getExpectedOutputType, llmResponseJsonParse, ParsedFormat} from "../formatUtils";
import {AgentTask, AgentTaskResult, OrchestrationParams, OrchestrationResult} from "./types";
import {buildAggregationMessage, buildDependencyContext, validDependencies} from "./messageBuilders";
import {runSingleCall} from "./runSingleCall";
import {resolveTaskTools} from "./toolResolution";
import {planningRequest, PlanningRequest} from "./planRequest";
import {assignFiles, inputFiles} from "./taskFiles";
import {subagentFor} from "./taskModel";
import {formatErrorMessage, isRecord} from "../../../../../utils/utils";
import {AttachedSection, errorMessage} from "@shared/utils";

export const JSON_SCHEMA_PROMPT_PREFIX = 'Your response must be valid JSON matching the following schema exactly:';

type Failure = {success: false; error: string};

const failure = (error: string): Failure => ({success: false, error});

const isFailure = (value: unknown): value is Failure => typeof value === "object" && value !== null && (value as Failure).success === false;

/** What every call of the run sends besides its messages, tools and format. */
const callSettings = ({model, maxToolRetries, think, temperature, contextWindow, signal}: OrchestrationParams) =>
    ({model, maxToolRetries, think, temperature, contextWindow, signal});

/** `prompt`, when there is one, followed by the instruction to answer as JSON matching `schema`. */
const withSchema = (prompt: string | undefined, schema: object) =>
    `${prompt ? `${prompt}\n\n` : ""}${JSON_SCHEMA_PROMPT_PREFIX}\n${JSON.stringify(schema, null, 4)}`;

/** A system message when there's a system prompt, the conversation so far, then the user's message. */
const promptMessages = (systemPrompt: string | undefined, userContent: string, history: Message[] = []): Message[] => [
    ...(systemPrompt ? [{role: MessageRole.SYSTEM, content: systemPrompt}] : []),
    ...history,
    {role: MessageRole.USER, content: userContent},
];

/** The plan's tasks, and the planning conversation that made it: the request with the input, then the plan. */
type Plan = {tasks: AgentTask[]; history: Message[]};

type PlannedTask = Record<string, unknown> & {content: string};

const hasContent = (task: unknown): task is PlannedTask => isRecord(task) && typeof task.content === "string" && task.content.trim() !== "";

const textsOf = (list: unknown[]) => list.filter((entry): entry is string => typeof entry === "string");

/**
 * A planned task as the agents can use it: its content, and its other fields only where they have a task's types, so
 * a model's malformed JSON (a `dependsOn` of 1, `tools` as one string) can't break the steps that read them.
 */
function asAgentTask (task: PlannedTask): AgentTask {
    return {
        content: task.content,
        ...(typeof task.systemPrompt === "string" ? {systemPrompt: task.systemPrompt} : {}),
        ...(Array.isArray(task.tools) ? {tools: textsOf(task.tools)} : {}),
        ...(Array.isArray(task.files) ? {files: textsOf(task.files)} : {}),
        // Its entries are left as they are: buildDependencyContext warns about and ignores those that are no task index.
        ...(Array.isArray(task.dependsOn) ? {dependsOn: task.dependsOn as number[]} : {}),
    };
}

const isPlanIndex = (index: unknown, taskCount: number) => Number.isInteger(index) && (index as number) >= 0 && (index as number) < taskCount;

/**
 * `dependsOn` pointed at the tasks that are left: a kept task's index becomes its new one, a dropped task's goes (it had
 * nothing to pass on), and anything else the planner wrote stays for buildDependencyContext to turn down.
 */
function renumbered (task: AgentTask, taskIndex: number, {newIndexOf, taskCount}: {newIndexOf: Map<number, number>; taskCount: number}): AgentTask {
    if (!task.dependsOn) return task;

    const dependsOn = task.dependsOn.flatMap((index) => {
        const newIndex = newIndexOf.get(index);

        if (newIndex !== undefined) return [newIndex];

        if (!isPlanIndex(index, taskCount)) return [index];

        console.warn(`[AI Orchestration] Task ${taskIndex + 1} depended on task ${index + 1} of the plan, which had no content and was dropped; that dependency is ignored.`);

        return [];
    });

    return {...task, dependsOn};
}

/** The tasks that have content, as agent tasks, each dependsOn still pointing at the same tasks as before. */
function withoutEmptyTasks (tasks: unknown[]): AgentTask[] {
    const newIndexOf = new Map<number, number>();
    const kept: AgentTask[] = [];

    tasks.forEach((task, index) => {
        if (!hasContent(task)) return;

        newIndexOf.set(index, kept.length);
        kept.push(asAgentTask(task));
    });

    if (kept.length === tasks.length) return kept;

    return kept.map((task, index) => renumbered(task, index, {newIndexOf, taskCount: tasks.length}));
}

/** The plan's JSON: the reply's, or the first object in it when the model wrote more around it (a plan, then a line). */
function planJson (reply: string): unknown {
    try {
        return llmResponseJsonParse(reply);
    } catch (error) {
        const embedded = extractBalancedJsonObject(reply);

        if (embedded === null) throw error;

        return llmResponseJsonParse(embedded);
    }
}

/**
 * The plan's tasks, empty ones dropped; none when the planner planned none, as for an input with nothing to do (the
 * aggregation then answers from the input). A failure when the reply isn't a plan, or none of its tasks has content.
 */
function parsePlan (reply: string): AgentTask[] | Failure {
    let plan: unknown;

    try {
        plan = planJson(reply);
    } catch (e) {
        console.error("Failed to parse plan:", reply);

        return failure(`Failed to parse orchestrator plan: ${errorMessage(e)}`);
    }

    const tasks = isRecord(plan) ? plan.tasks : undefined;

    if (!Array.isArray(tasks)) {
        console.error("Failed to parse plan:", reply);

        return failure("Failed to parse orchestrator plan: it has no \"tasks\" list.");
    }

    const kept = withoutEmptyTasks(tasks);

    if (kept.length < tasks.length) {
        console.warn(`[AI Orchestration] Dropped ${tasks.length - kept.length} task(s) without content from plan.`);
    }

    if (kept.length === 0 && tasks.length > 0) {
        console.error("Orchestrator returned no task with content.");

        return failure("Orchestrator returned no task with content.");
    }

    return kept;
}

/** A planning call's plan, with the conversation that made it. A failure when the call failed, or gave no task. */
function planOf (response: FetchAiResponse, request: PlanningRequest): Plan | Failure {
    if (!response.success) {
        console.error("Planning failed:", response.error);

        return failure(`Orchestrator planning failed: ${response.error}`);
    }

    const tasks = parsePlan(response.reply);

    if (isFailure(tasks)) return tasks;

    return {tasks, history: [{role: MessageRole.USER, content: request.kept}, {role: MessageRole.ASSISTANT, content: response.reply}]};
}

/** The plan as one call gives it, held to the plan's schema; with no tools, which can't share a call with a format. */
const planInShape = async (params: OrchestrationParams, request: PlanningRequest): Promise<Plan | Failure> => planOf(await runSingleCall({
    // Tool availability is described in the prompt.
    messages: promptMessages(withSchema(params.prompt, request.schema), request.sent),
    ...callSettings(params),
    format: request.schema,
}), request);

/**
 * Planning with the tools the planner may use, which a format can't share a call with: the plan is asked for in the
 * system prompt instead. When that call fails, or its reply gives no task, the plan is asked for again, as without the
 * tools. Such a reply isn't reshaped into a plan: a model that has searched may have answered the question, and a plan
 * made from an answer follows the answer.
 */
async function planWithTools (params: OrchestrationParams, request: PlanningRequest): Promise<Plan | Failure> {
    const systemPrompt = withSchema(params.prompt, request.schema);
    const messages = promptMessages(systemPrompt, request.sent);
    const first = planOf(await runSingleCall({messages, ...callSettings(params), tools: params.plannerTools}), request);

    if (!isFailure(first) || params.signal?.aborted) return first;

    console.warn("[AI Orchestration] Planning with tools gave no plan; planning again without them:", first.error);

    return planInShape(params, request);
}

/**
 * 1. Planning: the orchestrator, with the node's system prompt, splits the input into tasks for separate agents; first
 * with tools, when it has some of its own (planWithTools).
 */
async function planTasks (params: OrchestrationParams, files: AttachedSection[]): Promise<Plan | Failure> {
    /* #if LOGS */
    console.group("[AI Orchestration] Planning");
    console.log("Input:", params.input);
    /* #endif */

    try {
        const request = planningRequest(params, files);
        const plan = params.plannerTools?.length ? await planWithTools(params, request) : await planInShape(params, request);

        /* #if LOGS */
        if (!isFailure(plan)) console.log(`Plan: ${plan.tasks.length} task(s)`, plan.tasks);
        /* #endif */

        return plan;
    } finally {
        /* #if LOGS */
        console.groupEnd();
        /* #endif */
    }
}

/* #if LOGS */
function logDependencies (task: AgentTask, i: number, taskResults: AgentTaskResult[]) {
    console.log(
        "Depends on task(s):",
        validDependencies(task, i)
            .map(idx => `#${idx + 1} "${taskResults[idx].task.content.substring(0, 60)}${taskResults[idx].task.content.length > 60 ? "…" : ""}"`)
    );
}

function logTools (taskTools: ReturnType<typeof resolveTaskTools>) {
    if (taskTools && taskTools.length > 0) {
        console.log(
            "Tools assigned:",
            taskTools.map(t => `${t.schema.name}${t.systemUserConfigValues.requireToolUse ? " (required)" : " (optional)"}`)
        );
    }
}
/* #endif */

/** What one agent works on: the plan's task number `i`, with the files it gets. */
type Assignment = {task: AgentTask; i: number; files: AttachedSection[]};

/** One agent: its task, its files, the outputs of the tasks it depends on, and only the tools the orchestrator gave it. */
async function runAgentTask (params: OrchestrationParams, {task, i, files}: Assignment, taskResults: AgentTaskResult[]): Promise<string | Failure> {
    /* #if LOGS */
    console.group(`[AI Orchestration] Agent ${i + 1}`);
    console.log("Task:", task.content);

    if (files.length > 0) console.log("Files:", files.map(({name}) => name));

    if (task.systemPrompt) {
        console.log("Custom system prompt:", task.systemPrompt);
    }
    /* #endif */

    try {
        const dependencyContext = buildDependencyContext(task, i, taskResults);

        /* #if LOGS */
        if (dependencyContext) logDependencies(task, i, taskResults);
        /* #endif */

        // Only pass the tools the orchestrator decided this task needs.
        // requireToolUse on each tool is preserved from the original user config.
        const taskTools = resolveTaskTools(task, params.tools);

        /* #if LOGS */
        logTools(taskTools);
        /* #endif */

        const content = [`${dependencyContext}${task.content}`, ...files.map(({markdown}) => markdown)].join("\n\n");
        // Images are taken out of any text, also from inside a Markdown file.
        const subagent = await subagentFor(params, {tools: Boolean(taskTools), images: extractImagesAndRemove(content).images.length > 0});
        const agentResponse = await runSingleCall({
            messages: promptMessages(task.systemPrompt || params.prompt, content),
            ...callSettings(params),
            ...subagent,
            // No format on individual calls — raw text output keeps things flexible
            tools: taskTools,
        });

        if (!agentResponse.success) {
            console.error("Agent failed:", agentResponse.error);

            return failure(`Agent call failed for task "${task.content.substring(0, 60)}...": ${agentResponse.error}`);
        }

        /* #if LOGS */
        console.log("Response:", agentResponse.reply);
        /* #endif */

        return agentResponse.reply;
    } finally {
        /* #if LOGS */
        console.groupEnd();
        /* #endif */
    }
}

/** 2. The agents, one task after the other; the first that fails ends the run. */
async function runAgentTasks (params: OrchestrationParams, tasks: AgentTask[], files: AttachedSection[]): Promise<AgentTaskResult[] | Failure> {
    const taskFiles = assignFiles(tasks, files);
    const taskResults: AgentTaskResult[] = [];

    for (const [i, task] of tasks.entries()) {
        const response = await runAgentTask(params, {task, i, files: taskFiles[i]}, taskResults);

        if (isFailure(response)) return response;

        taskResults.push({task, files: taskFiles[i].map(({name}) => name), response});
    }

    return taskResults;
}

const NO_FORMAT: ParsedFormat = {parsedFormat: undefined, onErrorValidator: undefined};

// No tasks, no results: the aggregation answers from the input, in the planning conversation before it.
const NO_TASKS_REQUEST = "The plan has no tasks, so there are no results. Give the final response to the input.";

/**
 * The aggregation's result: its JSON when the format expects an object or an array, its text otherwise. A failure when
 * that JSON doesn't parse, or matches the format's onError schema.
 */
function readAggregation (reply: string, {parsedFormat, onErrorValidator}: ParsedFormat): OrchestrationResult {
    let result: unknown = reply;

    try {
        const expectedOutputType = getExpectedOutputType(parsedFormat);

        if (expectedOutputType === "object" || expectedOutputType === "array") {
            result = llmResponseJsonParse(reply);

            if (expectedOutputType === "object" && onErrorValidator?.(result)) {
                return failure(formatErrorMessage("Aggregation LLM returned an error response matching onError schema", result));
            }
        }
    } catch (e) {
        console.error("Failed to parse aggregation response:", reply);

        return failure(`Failed to parse aggregation response: ${errorMessage(e)}`);
    }

    /* #if LOGS */
    console.log("Final result:", result);
    /* #endif */

    return {success: true, result};
}

/**
 * 3. Aggregation: the planning conversation continued, so the input the tasks were planned for is in context, with every
 * task's result. Under the node's system prompt, not the planning one, which asks for a plan; shaped by the node's
 * format when it has one.
 */
async function aggregate (params: OrchestrationParams, history: Message[], taskResults: AgentTaskResult[]): Promise<OrchestrationResult> {
    /* #if LOGS */
    console.group("[AI Orchestration] Aggregation");
    console.log("Aggregating", taskResults.length, "result(s):", taskResults.map(r => ({task: r.task.content, response: r.response})));
    /* #endif */

    try {
        const format = params.format ?? NO_FORMAT;
        const {parsedFormat} = format;
        const systemPrompt = parsedFormat ? withSchema(params.prompt, parsedFormat) : params.prompt;
        const results = taskResults.length > 0 ? buildAggregationMessage(taskResults) : NO_TASKS_REQUEST;
        // Aggregation has all task results in-context — no tools needed.
        const aggregationResponse = await runSingleCall({
            messages: promptMessages(systemPrompt, results, history),
            ...callSettings(params),
            ...(parsedFormat ? {format: parsedFormat} : {}),
        });

        if (!aggregationResponse.success) {
            console.error("Aggregation call failed:", aggregationResponse.error);

            return failure(`Aggregation call failed: ${aggregationResponse.error}`);
        }

        return readAggregation(aggregationResponse.reply, format);
    } finally {
        /* #if LOGS */
        console.groupEnd();
        /* #endif */
    }
}

/**
 * Runs the orchestration pipeline against any input (array, string, object, or a bare
 * primitive) the caller has confirmed is present — see `isOrchestrated` in
 * utils/aiRequest.ts, the only place that decides whether this function gets called:
 *  1. Planning call  — orchestrator (using the node's system prompt) decomposes
 *                      the input into a structured list of agent tasks, each with the
 *                      attached files it needs.
 *  2. Sequential agent calls — one per task, independent, raw text output, by the
 *                      `subagent` when there is one (subagentFor).
 *  3. Aggregation call — continues the planning conversation: synthesises all task
 *                        results into the final output, applying the node's `format`
 *                        schema if provided.
 *
 * The task count is entirely planner-decided — an array's length is not a guarantee
 * of the number of tasks produced. A plan with no tasks goes straight to the aggregation.
 */
export async function runOrchestration (params: OrchestrationParams): Promise<OrchestrationResult> {
    const files = params.files ?? inputFiles(params.input);
    const plan = await planTasks(params, files);

    if (isFailure(plan)) return plan;

    const taskResults = await runAgentTasks(params, plan.tasks, files);

    if (isFailure(taskResults)) return taskResults;

    return aggregate(params, plan.history, taskResults);
}
