/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RefObject, useCallback, useEffect, useRef, useState} from "react";

export function useAutoScroll () {
    const [autoScroll, setAutoScroll] = useState(true);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingRef = useRef<Element | null>(null);
    const delay = 200;

    const performScroll = (chatDiv: Element | null) => {
        if (chatDiv) {
            chatDiv.scrollTop = chatDiv.scrollHeight;
        }
    };

    const updateScroll = useCallback(
        (chatDiv: Element | null) => {
            if (!chatDiv || !autoScroll) {
                return;
            }

            pendingRef.current = chatDiv;

            if (timerRef.current === null) {
                performScroll(chatDiv);

                timerRef.current = setTimeout(() => {
                    timerRef.current = null;

                    if (pendingRef.current) {
                        performScroll(pendingRef.current);

                        pendingRef.current = null;
                    }
                }, delay);
            }
        },
        [autoScroll]
    );

    const userInterruptAutoScroll = useCallback(
        (event: Event) => {
            const target = event.target as HTMLElement;
            const atBottom = Math.abs(target.scrollHeight - (target.scrollTop + target.clientHeight)) < 5;

            if (!atBottom) {
                setAutoScroll(false);
            }
        },
        []);

    return {updateScroll, setAutoScroll, userInterruptAutoScroll};
}

/** How many pixels a part of a log grew, sent with the event `useScrollOnEvent` follows. */
export type ScrollGrowth = {grew: number};

// How far from its end a log still counts as at its end.
const AT_END = 2;

/**
 * Follows the log's end also when `eventName` bubbles up from inside it, as a card sends it when it grows after it's
 * drawn: no message changes then. Only when the log was at its end before that growth: one that grew elsewhere first,
 * as an opened fold does, sends nothing, and the log stays where it is. `updateScroll` scrolls only while the log keeps
 * to its end.
 */
export function useScrollOnEvent (logRef: RefObject<HTMLElement | null>, eventName: string, updateScroll: (chatDiv: Element | null) => void) {
    useEffect(() => {
        const log = logRef.current;

        if (!log) return;

        // Parts that grew in the same frame (two cards sharing a download) are told apart, but the log grew by all of them.
        let grewThisFrame = 0;
        let frame = 0;

        const follow = (event: Event) => {
            grewThisFrame += Math.max((event as CustomEvent<Partial<ScrollGrowth>>).detail?.grew ?? 0, 0);
            frame ||= requestAnimationFrame(() => {
                grewThisFrame = 0;
                frame = 0;
            });

            if (log.scrollHeight - log.scrollTop - log.clientHeight <= grewThisFrame + AT_END) updateScroll(log);
        };

        log.addEventListener(eventName, follow);

        return () => {
            log.removeEventListener(eventName, follow);
            cancelAnimationFrame(frame);
        };
    }, [logRef, eventName, updateScroll]);
}
