/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

/** How many structure cards draw live at once; the others on screen show their still image until one is freed. */
export const MAX_LIVE_VIEWS = 8;

const live = new Set<object>();
// Cards on screen without a place, in the order they asked, each with how to tell it it has one.
const waiting = new Map<object, () => void>();

/** Asks for a live view's place for `card`: true when it has one; otherwise `granted` is called once a place frees up. */
export function claimLiveView (card: object, granted: () => void): boolean {
    if (live.has(card)) return true;

    if (live.size >= MAX_LIVE_VIEWS) {
        waiting.set(card, granted);

        return false;
    }

    waiting.delete(card);
    live.add(card);

    return true;
}

/** Gives up `card`'s place, or its wait for one: the card that has waited longest gets the place. */
export function releaseLiveView (card: object): void {
    waiting.delete(card);

    if (!live.delete(card)) return;

    const [next] = waiting.entries();

    if (!next) return;

    const [nextCard, granted] = next;

    waiting.delete(nextCard);
    live.add(nextCard);
    granted();
}
