/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {StreamPart} from "./types";
import {splitInlineThinking} from "./inlineThinking";

/** A streamed reply so far: its text, its thinking, and the token counts once the last part brought them. */
export type StreamedReply = {reply: string; thinking: string; promptEvalCount?: number; evalCount?: number};

/**
 * Adds a streamed part to the reply so far. Only the terminating part carries the token counts, and the
 * stream's loop consumes it, so they're latched here for the final chunk.
 */
export function addStreamedPart (streamed: StreamedReply, part: StreamPart): void {
    if (part.thinking) {
        streamed.thinking += part.thinking;
    }

    streamed.reply += part.content;

    if (typeof part.promptEvalCount === "number") {
        streamed.promptEvalCount = part.promptEvalCount;
    }

    if (typeof part.evalCount === "number") {
        streamed.evalCount = part.evalCount;
    }
}

/**
 * The reply and the thinking to show so far: thinking a model wrote into its reply (MedGemma's <unused94>, a
 * <think> block) moved out of the reply, after any the server sent as thinking.
 */
export function withInlineThinking ({reply, thinking}: StreamedReply, final: boolean): {reply: string; thinking?: string} {
    const inline = splitInlineThinking(reply, final);
    // A blank line between the two, so one's last sentence doesn't run into the other's first.
    const parts = [thinking, inline.thinking].filter(Boolean);

    return {reply: inline.reply, thinking: parts.join("\n\n") || undefined};
}

/** The token counts the server reported, leaving out any it didn't. */
export function tokenCounts ({promptEvalCount, evalCount}: StreamedReply) {
    return {
        ...(promptEvalCount !== undefined ? {promptEvalCount} : {}),
        ...(evalCount !== undefined ? {evalCount} : {})
    };
}
