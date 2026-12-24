/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RefObject, useEffect, useState} from "react";
import {EarthquakeData} from "./earthquakeData";
import {PLAY_MS} from "./earthquakeView";


/** Waiting to be seen, with no quakes shown yet; playing; or over, the map as it stays. */
type PlayStage = "waiting" | "playing" | "over";

// A minimized chat unmounts its messages, but keeps their cards' data: the same object comes back.
const played = new WeakSet<EarthquakeData>();

const VISIBLE_SHARE = 0.5;
const THRESHOLDS = [0.1, 0.2, 0.3, 0.4, VISIBLE_SHARE];

// typeof: tests' browser has no matchMedia.
const prefersReducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function firstStage (data: EarthquakeData, replay: boolean): PlayStage {
    if (data.quakes.length === 0 || prefersReducedMotion()) return "over";

    return replay || !played.has(data) ? "waiting" : "over";
}

/** Half of the map is on screen, or it fills half of the chat, where a wide chat's map is taller than the chat. */
const isWellVisible = ({intersectionRatio, intersectionRect, rootBounds}: IntersectionObserverEntry) =>
    intersectionRatio >= VISIBLE_SHARE || (rootBounds !== null && intersectionRect.height >= rootBounds.height * VISIBLE_SHARE);

/** Calls `onSeen` when `element` is well visible, at once where nothing can tell; returns how to stop watching. */
function watchUntilSeen (element: Element, onSeen: () => void): (() => void) | undefined {
    if (typeof IntersectionObserver === "undefined") {
        onSeen();

        return undefined;
    }

    const observer = new IntersectionObserver((entries) => {
        if (isWellVisible(entries[entries.length - 1])) onSeen();
    }, {root: element.closest(".chat-log"), threshold: THRESHOLDS});

    observer.observe(element);

    return () => observer.disconnect();
}

/**
 * Where the quakes' animation on `ref`'s map is. It plays once for each card's data, the first time its map is seen;
 * with `replay` (a map opened large), each time the map is drawn. Never when the user prefers reduced motion.
 */
export function useQuakePlay (ref: RefObject<Element | null>, data: EarthquakeData, replay: boolean): PlayStage {
    const [play, setPlay] = useState(() => ({data, stage: firstStage(data, replay)}));

    // Deleting a message above hands this card the next one's data: that one starts from its own first stage.
    if (play.data !== data) setPlay({data, stage: firstStage(data, replay)});

    const {stage} = play;

    useEffect(() => {
        if (stage !== "waiting" || !ref.current) return;

        return watchUntilSeen(ref.current, () => {
            played.add(data);
            setPlay({data, stage: "playing"});
        });
    }, [ref, data, stage]);

    useEffect(() => {
        if (stage !== "playing") return;

        const timer = setTimeout(() => setPlay({data, stage: "over"}), PLAY_MS);

        return () => clearTimeout(timer);
    }, [data, stage]);

    return stage;
}
