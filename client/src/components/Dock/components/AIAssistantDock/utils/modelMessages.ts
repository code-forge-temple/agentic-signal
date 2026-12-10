/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {Message, MessageRole} from "../../../../../services/llm/types";
import {modelReadsImages} from "../../../../../stores/ollamaModels";
import {ChatEntry} from "../constants";
import {sendsImages} from "./chatAttachments";
import {commandRuns, filesSentToCommands, toModelMessages} from "./chatCommands";


/**
 * The chat as `model` is sent it, after the instructions. Ollama is asked whether the model reads images only when an
 * image would be sent (not one only named, as a /command message's are); when it can't, the images are left out (with a note), since Ollama
 * refuses a whole request that holds one. When Ollama doesn't say, they go: its answer then says what's wrong.
 */
export async function chatModelMessages (entries: ChatEntry[], systemPrompt: string, model: string): Promise<Message[]> {
    const runs = commandRuns(entries);
    const readsImages = sendsImages(entries, runs) ? await modelReadsImages(model) !== false : true;
    const sentToCommands = filesSentToCommands(entries, readsImages, runs);

    return [{role: MessageRole.SYSTEM, content: systemPrompt}, ...toModelMessages(entries, {readsImages, sentToCommands})];
}
