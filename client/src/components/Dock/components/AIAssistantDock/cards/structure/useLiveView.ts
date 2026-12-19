/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RefObject, useEffect, useState} from "react";
import {claimLiveView, releaseLiveView} from "./liveViews";


// How far past the chat's visible part a view wakes, so it's live by the time it scrolls in.
const WAKE_MARGIN = "200px 0px";

/** Whether `ref`'s element is on screen, or about to scroll onto it, in the chat's log (elsewhere, in the window). */
function useOnScreen (ref: RefObject<HTMLElement | null>): boolean {
    const [onScreen, setOnScreen] = useState(false);

    useEffect(() => {
        const element = ref.current;

        if (!element) return;

        if (typeof IntersectionObserver === "undefined") {
            setOnScreen(true);

            return;
        }

        // The log is what scrolls: a margin on the window wouldn't wake a card about to scroll into it.
        const root = element.closest<HTMLElement>(".chat-log");
        const observer = new IntersectionObserver(entries => setOnScreen(entries[entries.length - 1].isIntersecting), {root, rootMargin: WAKE_MARGIN});

        observer.observe(element);

        return () => observer.disconnect();
    }, [ref]);

    return onScreen;
}

/**
 * Whether the view in `ref`'s element is live: on screen, or about to be, with one of the places for live views. A
 * card scrolled away, or in a chat minimised or closed (its log unmounts), gives its place up.
 */
export function useLiveView (ref: RefObject<HTMLElement | null>): boolean {
    const onScreen = useOnScreen(ref);
    const [live, setLive] = useState(false);

    useEffect(() => {
        if (!onScreen) return;

        const card = {};

        if (claimLiveView(card, () => setLive(true))) setLive(true);

        return () => {
            releaseLiveView(card);
            setLive(false);
        };
    }, [onScreen]);

    return live;
}
