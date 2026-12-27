/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import Ajv from 'ajv';
import {Message, MessageRole} from '../../../../services/llm/types';
import {isToolError} from '../../../../types/tool.types';
import {NodeEnvelope} from '../../../../types/workflow';
import {formatErrorMessage} from '../../../../utils/utils';
import {modelCallsTools} from '../../../../stores/ollamaModels';
import {errorMessage, extractQueryFromMarkdown, withoutFileBlocks} from '@shared/utils';
import {LlmProcessNodeData} from '../types/workflow';
import {AgentCall, JSON_SCHEMA_PROMPT_PREFIX, OrchestrationParams, RunSingleCallParams, runOrchestration, runSingleCall} from './aiOrchestration';
import {inputFiles} from './aiOrchestration/taskFiles';
import {ragSearchTool} from './connections';
import {assertIsSerializedInput, getExpectedOutputType, llmResponseJsonParse, parseFormat, serializeInput} from './formatUtils';


/** One run of the LLM node: its settings, its input, and the conversation so far. */
export type AIRequest = Pick<LlmProcessNodeData, 'prompt' | 'message' | 'format'> & AgentCall & {
    payload?: NodeEnvelope['payload'];
    tools?: RunSingleCallParams['tools'];
    feedback?: string;
    maxToolRetries: number;
    ragHandler?: (input: string) => Promise<string>;
    conversationHistory: {
        value: Message[];
        onChange: (history: Message[]) => void;
    };
    orchestrationMode?: boolean;
    /** Who does the tasks in orchestration, if not the request's own model. */
    subagent?: AgentCall;
    /** Each element of a list is a request of its own, and the output is the list of the answers. */
    eachElement?: boolean;
    /** The tools for one element of a list, in a session of their own; without it, all elements share `tools`. */
    elementTools?: () => {tools: AIRequest['tools']; cleanup: () => Promise<unknown>};
};

/** A failure the node reports as it is, unlike an unexpected error. */
export class RequestFailure extends Error {}

// Only null and undefined are no input: 0, false and "" reach the model like any other value.
const hasInput = (request: AIRequest) => request.payload != undefined;

// With a RAG node, an input without a question has only files to store and nothing to plan, so it takes the single
// call. The question is the text before the first attachment, as the RAG node reads it.
const onlyStores = (request: AIRequest) => Boolean(request.ragHandler) && extractQueryFromMarkdown(inputText(request)) === "";

// Any input can be split into tasks (an array, a string, an object, even a number). Without input, the node's own
// prompt and message go the normal way: orchestration has no notion of `message`.
const mayOrchestrate = (request: AIRequest) => Boolean(request.orchestrationMode) && hasInput(request) && !onlyStores(request);

/**
 * Whether the request is orchestrated. With a RAG node, only for a model that calls tools: the agents read the documents
 * through its search tool alone, so any other model takes the single call, which reads what the RAG node found. Unsure is
 * no: tools offered to a model without them fail its call. A subagent's model without them leaves those tasks to this one
 * (subagentFor).
 */
async function isOrchestrated (request: AIRequest): Promise<boolean> {
    if (!mayOrchestrate(request)) return false;

    return !request.ragHandler || await modelCallsTools(request.model) === true;
}

/** Why the request can't be sent at all; null when it can. */
export function invalidRequest (request: AIRequest): string | null {
    if (!request.model) return "Please select a model first.";

    if (request.subagent?.model === "") return "Please select a model for the subagents first.";

    if (!request.prompt && !request.message && !hasInput(request)) return "Please provide a prompt, message, or input data.";

    return null;
}

// After a cancel, the next step throws; the caller then sees the aborted signal and ends quietly.
const stopIfCancelled = (signal: AbortSignal) => {
    if (signal.aborted) throw new Error("Cancelled");
};

const message = (role: Message['role'], content: string): Message => ({role, content});

type RequestFormat = {
    schema: object | undefined;
    onErrorValidator: ((data: unknown) => boolean) | undefined;
    /** The node's prompt, followed by the schema when there is one. */
    systemPrompt: string | undefined;
    /**
     * Tools and a schema together: some models don't call tools when asked for structured output, so a first call
     * runs the tools with the plain prompt, and a second one reformats its reply to the schema.
     */
    twoPhase: boolean;
};

const schemaPrompt = (schema: object | undefined) => `${JSON_SCHEMA_PROMPT_PREFIX}\n${JSON.stringify(schema, null, 4)}`;

function requestFormat (request: AIRequest): RequestFormat {
    let parsed;

    try {
        parsed = parseFormat(request.format);
    } catch (error) {
        throw new RequestFailure(`Invalid format JSON: ${errorMessage(error)}`);
    }

    const schema = parsed.parsedFormat;

    return {
        schema,
        onErrorValidator: parsed.onErrorValidator,
        systemPrompt: schema ? `${request.prompt ? `${request.prompt}\n\n` : ""}${schemaPrompt(schema)}` : request.prompt,
        twoPhase: Boolean(schema && request.tools?.length),
    };
}

// The input as text ("" for none).
function inputText (request: AIRequest): string {
    const input = hasInput(request) ? serializeInput(request.payload) : "";

    assertIsSerializedInput(input);

    return input;
}

// The text between the node's prefix and suffix.
const withMessage = (request: AIRequest, text: string) => (request.message ? `${request.message.prefix || ''}${text}${request.message.suffix || ''}` : text);

// The input as the user message, between the node's prefix and suffix; null with neither input nor message.
function userContent (request: AIRequest): string | null {
    if (!hasInput(request) && !request.message) return null;

    return withMessage(request, inputText(request));
}

// What the RAG node finds for `content`, which it gets whole: it ingests the text files and queries with the rest.
async function ragContext (content: string, ragHandler: (input: string) => Promise<string>, signal: AbortSignal): Promise<string> {
    try {
        const context = await ragHandler(content);

        stopIfCancelled(signal);

        return context;
    } catch (error) {
        stopIfCancelled(signal);

        throw new RequestFailure(`RAG retrieval failed: ${errorMessage(error)}`);
    }
}

// What the LLM reads with a RAG node: `text` without its text files (the RAG node took them; whole, they'd fill its
// context window), after what the RAG node found in them.
const withRagFindings = (context: string, text: string) => (context ? `## CONTEXT\n${context}\n\n${text}` : text);

// eslint-disable-next-line max-len
const feedbackRequest = (feedback: string) => `The previous response caused an error in downstream processing. Here's the feedback: ${feedback}\n\nPlease provide a corrected response that addresses this issue.`;

// A new input without feedback starts the conversation over from its system message.
function restartedConversation (history: Message[], content: string | null): Message[] {
    const system = history.find(entry => entry.role === MessageRole.SYSTEM);

    return [...(system ? [system] : []), ...(content === null ? [] : [message(MessageRole.USER, content)])];
}

const firstMessages = (systemPrompt: string | undefined, content: string | null): Message[] => [
    ...(systemPrompt ? [message(MessageRole.SYSTEM, systemPrompt)] : []),
    ...(content === null ? [] : [message(MessageRole.USER, content)]),
];

/** The messages to send: a first run's system prompt and input (with the RAG context); feedback continues the conversation. */
async function conversation (request: AIRequest, systemPrompt: string | undefined, signal: AbortSignal): Promise<Message[]> {
    const history = request.conversationHistory.value;

    if (history.length > 0 && request.feedback) return [...history, message(MessageRole.USER, feedbackRequest(request.feedback))];

    const content = userContent(request);

    if (history.length > 0) return restartedConversation(history, content);

    if (content === null || !request.ragHandler) return firstMessages(systemPrompt, content);

    const context = await ragContext(content, request.ragHandler, signal);

    // The files go from the input; the prefix and suffix stay as they are.
    return firstMessages(systemPrompt, withRagFindings(context, withMessage(request, withoutFileBlocks(inputText(request)))));
}

const callSettings = (request: AIRequest, signal: AbortSignal) => ({
    model: request.model,
    maxToolRetries: request.maxToolRetries,
    think: request.think,
    temperature: request.temperature,
    contextWindow: request.contextWindow,
    signal,
});

async function reply (params: RunSingleCallParams & {signal: AbortSignal}, failure: string): Promise<string> {
    const response = await runSingleCall(params);

    stopIfCancelled(params.signal);

    if (!response.success) throw new RequestFailure(`${failure}: ${response.error}`);

    return response.reply;
}

function matchesSchema (text: string, schema: object): boolean {
    try {
        return Boolean(new Ajv().compile(schema)(llmResponseJsonParse(text)));
    } catch {
        return false;
    }
}

const reformatMessages = (text: string, format: RequestFormat): Message[] => [
    message(MessageRole.SYSTEM, format.systemPrompt ?? schemaPrompt(format.schema)),
    message(MessageRole.USER, `Here is the response to reformat:\n\n${text}\n\nPlease reformat it to strictly match the required JSON schema.`),
];

// The first reply is kept when it already matches the schema.
async function twoPhaseReply (messages: Message[], request: AIRequest, format: RequestFormat, signal: AbortSignal): Promise<string> {
    const first = await reply({...callSettings(request, signal), messages, tools: request.tools}, "Failed to fetch AI response (phase 1)");

    if (format.schema && matchesSchema(first, format.schema)) return first;

    return reply({...callSettings(request, signal), messages: reformatMessages(first, format), format: format.schema}, "Failed to fetch AI response (phase 2)");
}

async function singleReply (messages: Message[], request: AIRequest, format: RequestFormat, signal: AbortSignal): Promise<string> {
    const schema = format.schema ? {format: format.schema} : {};

    return reply({...callSettings(request, signal), messages, ...schema, tools: request.tools}, "Failed to fetch AI response");
}

// The reply as the node's output, parsed when the schema expects an object or an array. A reply matching the onError
// schema fails the request.
function parseResult (text: string, format: RequestFormat): unknown {
    try {
        const expected = getExpectedOutputType(format.schema);

        if (expected !== "object" && expected !== "array") return text;

        const result = llmResponseJsonParse(text);

        if (expected === "object" && format.onErrorValidator?.(result)) {
            throw new RequestFailure(formatErrorMessage("LLM returned an error response matching onError schema", result));
        }

        return result;
    } catch (error) {
        if (error instanceof RequestFailure) throw error;

        throw new RequestFailure(`Failed to parse AI response: ${errorMessage(error)}`);
    }
}

type OrchestrationInput = Pick<OrchestrationParams, "input" | "files" | "tools" | "plannerTools">;

/**
 * The orchestration's input and tools: as they came; with a RAG node, the input without its text files after what the
 * RAG node found in them, as in a single call, and the RAG node's search as a tool for the planner and for the tasks it
 * gives it (the model calls tools: isOrchestrated).
 */
async function orchestrationInput (request: AIRequest, signal: AbortSignal): Promise<OrchestrationInput> {
    const {ragHandler, tools} = request;

    if (!ragHandler) return {input: request.payload, tools};

    const text = inputText(request);
    const input = withRagFindings(await ragContext(text, ragHandler, signal), withoutFileBlocks(text));

    // The text files are the RAG node's. The images come from the payload: a list is JSON text by now, with none to find.
    const files = inputFiles(request.payload).filter(({image}) => image !== undefined);

    // Required for the agents of the tasks given it. Not for the planner: nudged to search after it wrote the plan, a
    // model then answers the question instead, and the plan is lost.
    return {input, files, tools: [...(tools ?? []), ragSearchTool(ragHandler, true)], plannerTools: [ragSearchTool(ragHandler, false)]};
}

async function orchestrate (request: AIRequest, format: RequestFormat, signal: AbortSignal): Promise<unknown> {
    const result = await runOrchestration({
        ...await orchestrationInput(request, signal),
        prompt: request.prompt,
        model: request.model,
        format: {parsedFormat: format.schema, onErrorValidator: format.onErrorValidator},
        maxToolRetries: request.maxToolRetries,
        think: request.think,
        temperature: request.temperature,
        contextWindow: request.contextWindow,
        subagent: request.subagent,
        signal,
    });

    stopIfCancelled(signal);

    if (!result.success) throw new RequestFailure(result.error);

    return result.result;
}

/** The request's tools, each noting in `toolsRun` a run without an error (a result with no `error`). */
function trackedTools (tools: AIRequest['tools'], toolsRun: Set<string>): AIRequest['tools'] {
    return tools?.map(tool => ({
        ...tool,
        handler: async (params: unknown) => {
            const result: unknown = await tool.handler(params);

            if (!isToolError(result)) toolsRun.add(tool.schema.name);

            return result;
        },
    }));
}

/** A message as a sentence of its own, which it may not be ("…for: formInteraction"). */
const asSentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

/**
 * A failure, naming the tools that had already run: what they did (a form sent) stands, so the user can check it before
 * running the workflow again. A RequestFailure stays one, to be reported as it is.
 */
function withToolsRun (error: unknown, toolsRun: Set<string>): unknown {
    if (toolsRun.size === 0) return error;

    const named = `${asSentence(errorMessage(error))} Its tools had already run: ${[...toolsRun].join(", ")}.`;

    return error instanceof RequestFailure ? new RequestFailure(named) : new Error(named);
}

/**
 * Sends a valid request (see invalidRequest) and resolves with the node's output. Throws a RequestFailure for a failure
 * to report as it is, anything else for an unexpected error; after a cancel it throws too, so check the signal first.
 * A failure after some of the tools ran names them, whichever step failed.
 */
export async function runAIRequest (request: AIRequest, signal: AbortSignal): Promise<unknown> {
    const toolsRun = new Set<string>();
    const elementTools = request.elementTools && (() => {
        const session = request.elementTools!();

        return {...session, tools: trackedTools(session.tools, toolsRun)};
    });

    try {
        return await requestOutput({...request, tools: trackedTools(request.tools, toolsRun), elementTools}, signal);
    } catch (error) {
        // A cancel's error passes as it is: the node ends quietly on it.
        throw signal.aborted ? error : withToolsRun(error, toolsRun);
    }
}

const singlePrompt = (request: AIRequest, format: RequestFormat) => (format.twoPhase ? request.prompt : format.systemPrompt);

function answerText (messages: Message[], request: AIRequest, format: RequestFormat, signal: AbortSignal): Promise<string> {
    // A newer run, or an unmount, may have cancelled this one while its messages were put together: nothing is sent.
    stopIfCancelled(signal);

    return format.twoPhase ? twoPhaseReply(messages, request, format, signal) : singleReply(messages, request, format, signal);
}

/** Whether a list's element has nothing to ask about: it's missing, or blank without a message around it. */
const isEmptyElement = (request: AIRequest) => !hasInput(request) || withMessage(request, inputText(request)).trim() === "";

/**
 * The answers to the elements of a list, in the same order: each element is a run of its own, with the node's prompt,
 * message, format and tools. The first that fails ends the run, as an answer less would go unnoticed further on. After
 * feedback all of them run again, each told of it, since it doesn't say which answer it's about.
 */
async function eachElementOutput (request: AIRequest, elements: unknown[], format: RequestFormat, signal: AbortSignal): Promise<unknown[]> {
    const answers: unknown[] = [];

    for (const [i, payload] of elements.entries()) {
        const elementRequest = {...request, payload};

        try {
            // An empty one keeps its place.
            answers.push(isEmptyElement(elementRequest) ? null : await inToolSession(elementRequest, element => elementAnswer(element, format, signal)));
            // It may have been cancelled while the element's tools closed.
            stopIfCancelled(signal);
        } catch (error) {
            throw signal.aborted ? error : elementFailure(error, `Element ${i + 1} of ${elements.length}`);
        }
    }

    // None is kept, and the feedback is dealt with.
    request.conversationHistory.onChange([]);

    return answers;
}

function elementFailure (error: unknown, element: string): Error {
    const named = `${element}: ${errorMessage(error)}`;

    return error instanceof RequestFailure ? new RequestFailure(named) : new Error(named);
}

async function inToolSession (request: AIRequest, answer: (request: AIRequest) => Promise<unknown>): Promise<unknown> {
    const session = request.elementTools?.();

    if (!session) return answer(request);

    try {
        return await answer({...request, tools: session.tools});
    } finally {
        await session.cleanup();
    }
}

async function elementAnswer (request: AIRequest, format: RequestFormat, signal: AbortSignal): Promise<unknown> {
    const messages = await conversation({...request, conversationHistory: {...request.conversationHistory, value: []}}, singlePrompt(request, format), signal);
    const told = request.feedback ? [...messages, message(MessageRole.USER, feedbackRequest(request.feedback))] : messages;

    return parseResult(await answerText(told, request, format, signal), format);
}

/** runAIRequest's work: the node's output, by a single call (or two, with tools and a schema), one for each element, or by orchestration. */
async function requestOutput (request: AIRequest, signal: AbortSignal): Promise<unknown> {
    // Read first, for every path: a broken format fails the run before any call (and in orchestration, before the
    // agents and their tools, which can act on the world, have all run for nothing).
    const format = requestFormat(request);

    if (request.eachElement && Array.isArray(request.payload)) return eachElementOutput(request, request.payload, format, signal);

    if (await isOrchestrated(request)) return orchestrate(request, format, signal);

    const messages = await conversation(request, singlePrompt(request, format), signal);
    const text = await answerText(messages, request, format, signal);

    request.conversationHistory.onChange([...messages, message(MessageRole.ASSISTANT, text)]);

    return parseResult(text, format);
}
