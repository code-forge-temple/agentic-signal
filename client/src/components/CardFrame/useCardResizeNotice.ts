/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RefObject, useEffect} from "react";
import {ScrollGrowth} from "../../hooks/useAutoScroll";


/**
 * Sent up the page by a card each time its height changes, as a 3D card's does once its file comes, with how much it
 * grew (`ScrollGrowth`): the AI Buddy's chat follows it.
 */
export const CARD_RESIZED_EVENT = "agentic-signal:card-resized";

/** Sends `CARD_RESIZED_EVENT` up the page from `ref`'s card each time its height changes (from none, when it's drawn). */
export function useCardResizeNotice (ref: RefObject<HTMLElement | null>): void {
    useEffect(() => {
        const card = ref.current;

        if (!card || typeof ResizeObserver === "undefined") return;

        let height = 0;
        const observer = new ResizeObserver(() => {
            const grew = card.offsetHeight - height;

            height = card.offsetHeight;
            card.dispatchEvent(new CustomEvent<ScrollGrowth>(CARD_RESIZED_EVENT, {bubbles: true, detail: {grew}}));
        });

        observer.observe(card);

        return () => observer.disconnect();
    }, [ref]);
}
