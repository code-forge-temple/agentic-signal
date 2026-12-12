/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {
    DeleteModelResponse,
    FetchAiParams,
    FetchAiResponse,
    FetchModelCallsToolsResponse,
    FetchModelContextLengthResponse,
    FetchModelReadsImagesResponse,
    FetchModelResponse,
    FetchModelsResponse,
    Message,
    StreamAiResponse,
    StreamChatOptions,
} from "./types";
import {errorMessage} from "@shared/utils";
import {LlmProvider, ModelManagement} from "./llmProvider";
import {extractImagesAndRemove} from "./messages";
import {OllamaProvider} from "./providers/ollama/ollamaProvider";
import {addStreamedPart, StreamedReply, tokenCounts, withInlineThinking} from "./streamedReply";
import {runToolLoop} from "./toolLoop";

/**
 * The app's way to the LLM server, for Settings, the AI Buddy chat, the LLM node and the model list. Every call goes
 * through a provider (llmProvider.ts; Ollama's today) and comes back in the app's own response shapes: a failure is
 * an answer with `success: false`, never thrown.
 */
export class LlmService {
    private static instance: LlmService | null = null;
    private provider: LlmProvider & ModelManagement = new OllamaProvider();

    constructor () {
        if (LlmService.instance) {
            return LlmService.instance;
        }

        LlmService.instance = this;
    }

    static getInstance (): LlmService {
        if (!LlmService.instance) {
            LlmService.instance = new LlmService();
        }

        return LlmService.instance;
    }

    static reloadInstance (): void {
        LlmService.instance = null;
        LlmService.instance = new LlmService();
    }

    fetchModels = async (): Promise<FetchModelsResponse> => {
        try {
            return {
                success: true,
                models: await this.provider.listModels()
            };
        } catch (error) {
            return {
                success: false,
                error: errorMessage(error)
            };
        }
    };

    /** The model's answer, after the tool calls it made and had to make: llm/toolLoop.ts. */
    fetchAIResponse = (params: FetchAiParams): Promise<FetchAiResponse> => runToolLoop(this.provider, params);

    async *streamAIResponse (
        messages: Message[],
        model: string,
        settings?: StreamChatOptions,
        signal?: AbortSignal
    ): AsyncGenerator<StreamAiResponse, void, unknown> {
        try {
            const updatedMessages = messages.map(message => ({...message, ...extractImagesAndRemove(message.content)}));
            const streamed: StreamedReply = {reply: "", thinking: ""};

            for await (const part of this.provider.streamChat({messages: updatedMessages, model, settings, signal})) {
                addStreamedPart(streamed, part);

                yield {success: true, final: false, ...withInlineThinking(streamed, false)};
            }

            yield {success: true, final: true, ...withInlineThinking(streamed, true), ...tokenCounts(streamed)};
        } catch (error) {
            yield {
                success: false,
                error: errorMessage(error)
            };
        }
    }

    /** The model's trained context length (the context-window slider's upper bound); null when it isn't known. */
    fetchModelContextLength = async (model: string): Promise<FetchModelContextLengthResponse> => {
        try {
            return {
                success: true,
                contextLength: await this.provider.contextLength(model)
            };
        } catch (error) {
            // Deliberately NOT `{success: true, contextLength: null}`: callers cache null
            // permanently, so a transient outage must not poison that cache.
            return {
                success: false,
                error: errorMessage(error)
            };
        }
    };

    /** Whether the model reads images; null when the server doesn't say. */
    fetchModelReadsImages = async (model: string): Promise<FetchModelReadsImagesResponse> => {
        try {
            return {success: true, readsImages: await this.provider.readsImages(model)};
        } catch (error) {
            return {success: false, error: errorMessage(error)};
        }
    };

    /** Whether the model calls tools; null when the server doesn't say. */
    fetchModelCallsTools = async (model: string): Promise<FetchModelCallsToolsResponse> => {
        try {
            return {success: true, callsTools: await this.provider.callsTools(model)};
        } catch (error) {
            return {success: false, error: errorMessage(error)};
        }
    };

    async *pullModel (
        model: string
    ): AsyncGenerator<FetchModelResponse, void, unknown> {
        try {
            let lastProgress = -1;

            for await (const part of this.provider.pullModel(model)) {
                if (part.total && part.completed !== undefined) {
                    const progress = Math.floor(100 * (part.completed / part.total));

                    // Only yield if progress increases or is 100
                    if (progress > lastProgress || progress === 100) {
                        yield {
                            success: true,
                            reply: progress
                        };
                        lastProgress = progress;
                    }

                    if (progress === 100) break; // Stop at 100%
                }
            }
        } catch (error) {
            yield {
                success: false,
                error: errorMessage(error)
            };
        }
    }

    deleteModel = async (model: string): Promise<DeleteModelResponse> => {
        try {
            await this.provider.deleteModel(model);

            return {
                success: true,
                reply: "Model deleted successfully"
            };
        } catch (error) {
            return {
                success: false,
                error: errorMessage(error)
            };
        }
    };
}
