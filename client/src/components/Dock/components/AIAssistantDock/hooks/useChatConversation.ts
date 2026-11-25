/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useCallback, useEffect, useRef, useState} from 'react';
import {LlmService} from '../../../../../services/llm/llmService';
import {FetchAiResponseSuccess, StreamAiResponse} from '../../../../../services/llm/types';
import {ROLE} from '../../../../../constants';
import {useStreamThrottle} from '../../../../../hooks/useStreamThrottle';
import {ChatEntry, ChatMessage, ContextUsage, EMPTY_CONTEXT_USAGE} from '../constants';
import {LlmSettingsMap} from '../utils/llmSettings';
import {streamOptionsFor} from '../utils/modelContext';
import {chatModelMessages} from '../utils/modelMessages';
import {contextUsageOf, withReplyReplaced, withReplyText} from '../utils/chatEntries';
import {errorMessage} from '@shared/utils';


/**
 * The chat's entries, with the AI Buddy's reply streaming into them: one reply at a time, which can be stopped on its
 * own (an LLM node running in some layer is left alone). Unmounting stops it.
 */
export function useChatConversation ({model, settingsMap}: {model: string; settingsMap: LlmSettingsMap}) {
    const [messages, setMessages] = useState<ChatEntry[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [contextUsage, setContextUsage] = useState<ContextUsage>(EMPTY_CONTEXT_USAGE);
    const currentStreamRequestId = useRef<symbol | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);

    useEffect(() => () => abortControllerRef.current?.abort(), []);

    const {push, flush, cancel} = useStreamThrottle<Pick<FetchAiResponseSuccess, 'reply' | 'thinking'>>({
        delay: 500,
        onFlush: text => setMessages(prev => withReplyText(prev, text)),
    });

    const replaceReply = useCallback((content: string) => setMessages(prev => withReplyReplaced(prev, content)), []);

    // One chunk of the reply: its text goes to the screen (throttled), the last one measures the context used, and an
    // error takes the reply's place. False once the reply ended with an error.
    const takeChunk = useCallback((chunk: StreamAiResponse): boolean => {
        if (!chunk.success) {
            // Drop the buffered partial first: otherwise the flush() after the stream repaints it over the error.
            cancel();

            if (!chunk.error?.toLowerCase().includes('aborted')) replaceReply(`Error: ${chunk.error}`);

            return false;
        }

        push({reply: chunk.reply, thinking: chunk.thinking});

        if (chunk.final) setContextUsage(contextUsageOf(model, chunk));

        return true;
    }, [cancel, push, replaceReply, model]);

    // A reply that failed rather than being stopped: the error takes its place, with nothing buffered to paint over it.
    const failReply = useCallback((error: unknown) => {
        cancel();
        replaceReply(`Error: ${errorMessage(error)}`);
    }, [cancel, replaceReply]);

    /** Streams the AI Buddy's reply to `conversation` (already on screen) into `reply`, added after it. */
    const streamReply = useCallback(async (conversation: ChatEntry[], systemPrompt: string, reply: ChatMessage = {role: ROLE.ASSISTANT, content: ''}) => {
        const requestId = Symbol('stream-request');
        const controller = new AbortController();
        const isCurrent = () => currentStreamRequestId.current === requestId;
        // Neither stopped nor taken over by a newer reply.
        const isWanted = () => isCurrent() && !controller.signal.aborted;
        // Done with this reply. A newer one that took over keeps its loading state.
        const settle = () => {
            const newest = isCurrent() || abortControllerRef.current === controller;

            if (isCurrent()) currentStreamRequestId.current = null;

            if (abortControllerRef.current === controller) abortControllerRef.current = null;

            if (newest) setIsLoading(false);
        };

        currentStreamRequestId.current = requestId;
        abortControllerRef.current = controller;
        // Nothing buffered from a previous stream may survive into this one.
        cancel();
        setIsLoading(true);

        setMessages(prev => [...prev, reply]);

        try {
            const ollamaMessages = await chatModelMessages([...conversation, reply], systemPrompt, model);

            // Stopped, or taken over, while Ollama was asked whether the model reads images.
            if (!isWanted()) return;

            for await (const chunk of LlmService.getInstance().streamAIResponse(ollamaMessages, model, streamOptionsFor(settingsMap, model), controller.signal)) {
                // Stopped: what it buffered is dropped. Taken over (a reply sent right after a stop): the buffer is the
                // newer reply's now, so this one neither drops it nor flushes it.
                if (!isCurrent()) {
                    if (currentStreamRequestId.current === null) cancel();

                    return;
                }

                if (!takeChunk(chunk)) break;
            }

            flush();
        } catch (error) {
            // A stop aborts the request; anything else (an attached file that can't be read) takes the reply's place.
            if (isWanted()) failReply(error);
        } finally {
            settle();
        }
    }, [model, settingsMap, cancel, flush, takeChunk, failReply]);

    /**
     * Stops the reply in flight, and its loading with it, at once. It's no longer the newest, so when it ends late
     * (waiting on Ollama's model details) it leaves the loading state alone: a command started meanwhile keeps its own.
     */
    const stopReply = useCallback(() => {
        abortControllerRef.current?.abort();
        abortControllerRef.current = null;
        currentStreamRequestId.current = null;
        setIsLoading(false);
    }, []);

    return {messages, setMessages, isLoading, setIsLoading, contextUsage, setContextUsage, streamReply, replaceReply, stopReply, dropBuffered: cancel};
}

export type ChatConversation = ReturnType<typeof useChatConversation>;
