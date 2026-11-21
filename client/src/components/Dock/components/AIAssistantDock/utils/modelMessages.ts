/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {LlmService} from "../../../../../services/llm/llmService";
import {Message, MessageRole} from "../../../../../services/llm/types";
import {savedOllamaHost} from "../../../../../context/settingsStorage";
import {ChatEntry} from "../constants";
import {sendsImages} from "./chatAttachments";
import {toModelMessages} from "./chatCommands";


// Known answers, per host and model; a failed or unanswered question is asked again next time.
const readsImagesByModel = new Map<string, boolean>();

/** Whether `model` reads images, asked once per host and model; null when Ollama doesn't say or can't be asked. */
export async function modelReadsImages (model: string): Promise<boolean | null> {
    const key = `${savedOllamaHost()}\n${model}`;
    const known = readsImagesByModel.get(key);

    if (known !== undefined) return known;

    const response = await LlmService.getInstance().fetchModelReadsImages(model);

    if (!response.success || response.readsImages === null) return null;

    readsImagesByModel.set(key, response.readsImages);

    return response.readsImages;
}

/**
 * The chat as `model` is sent it, after the instructions. Ollama is asked whether the model reads images only when an
 * image is in the chat; when it can't, the images are left out (with a note), since Ollama refuses a whole request
 * that holds one. When Ollama doesn't say, they go: its answer then says what's wrong.
 */
export async function chatModelMessages (entries: ChatEntry[], systemPrompt: string, model: string): Promise<Message[]> {
    const readsImages = sendsImages(entries) ? await modelReadsImages(model) !== false : true;

    return [{role: MessageRole.SYSTEM, content: systemPrompt}, ...toModelMessages(entries, {readsImages})];
}
