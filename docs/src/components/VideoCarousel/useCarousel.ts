/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useCallback, useEffect, useRef, useState} from "react";
import {placeCards, wirePath, type PlacedCard} from "./scene";

/** The list is there three times, so there's always a video on both sides. Once a scroll ends, it moves to the middle copy. */
export const COPIES = 3;

const SETTLED_AFTER_MS = 160;

type CarouselOptions = {
    videoCount: number;
    firstVideo: number;
};

const cardsOf = (track: HTMLElement) => Array.from(track.querySelectorAll<HTMLElement>("[data-card]"));

/** The width of a card's place in the scroller, which is less than the card's own: that's how far one video scrolls. */
const slotWidth = (track: HTMLElement) => track.firstElementChild?.getBoundingClientRect().width ?? 1;

/** Kept within the cards: a strong swipe on an iPhone scrolls past the ends for a moment. */
const positionOf = (track: HTMLElement) => Math.max(0, Math.min(track.childElementCount - 1, track.scrollLeft / slotWidth(track)));

function drawCards (track: HTMLElement, cards: HTMLElement[], placed: PlacedCard[]) {
    const slot = slotWidth(track);
    const position = positionOf(track);
    const top = cards[0].offsetTop;
    const shown = new Map(placed.map(card => [card.index, card]));

    cards.forEach((element, index) => {
        const card = shown.get(index);

        element.style.visibility = card ? "visible" : "hidden";

        if (!card) return;

        const x = card.x - track.clientWidth / 2 - (index - position) * slot;

        element.style.transform = `translate(-50%, -50%) translate(${x}px, ${card.y - top}px) scale(${card.scale})`;
        element.style.opacity = String(card.opacity);
        element.style.setProperty("--shade", String(card.shade));
        element.parentElement?.style.setProperty("z-index", String(100 - Math.round(Math.abs(index - position) * 10)));
    });
}

function drawWires (wires: SVGSVGElement, placed: PlacedCard[], front: number) {
    wires.querySelectorAll("path").forEach((path, i) => {
        const from = placed.at(i);
        const to = placed.at(i + 1);

        path.setAttribute("d", from && to ? wirePath(from, to) : "");
        path.toggleAttribute("data-running", from?.index === front);
        path.style.opacity = String(Math.min(from?.opacity ?? 0, to?.opacity ?? 0));
    });
}

export function useCarousel ({videoCount, firstVideo}: CarouselOptions) {
    const trackRef = useRef<HTMLDivElement>(null);
    const wiresRef = useRef<SVGSVGElement>(null);
    const targetRef = useRef(videoCount + firstVideo);
    const [front, setFront] = useState(videoCount + firstVideo);

    useEffect(() => {
        const track = trackRef.current;

        if (!track) return;

        const cards = cardsOf(track);
        let settling = 0;

        const draw = () => {
            const position = positionOf(track);
            const nearest = Math.round(position);
            const placed = placeCards({
                videoCount,
                cardCount: cards.length,
                position,
                frontWidth: cards[0].offsetWidth,
                centerX: track.clientWidth / 2,
                centerY: cards[0].offsetTop,
            });

            drawCards(track, cards, placed);

            if (wiresRef.current) drawWires(wiresRef.current, placed, nearest);

            setFront(nearest);
        };

        const settle = () => {
            const index = Math.round(positionOf(track));
            const middle = videoCount + index % videoCount;
            const hasFocus = track.contains(document.activeElement);

            targetRef.current = middle;

            if (index !== middle) {
                track.scrollLeft += (middle - index) * slotWidth(track);
                draw();
            }

            if (hasFocus) cards[middle].focus({preventScroll: true});
        };

        const onScroll = () => {
            requestAnimationFrame(draw);
            window.clearTimeout(settling);
            settling = window.setTimeout(settle, SETTLED_AFTER_MS);
        };

        const resized = new ResizeObserver(() => {
            track.scrollLeft = targetRef.current * slotWidth(track);
            draw();
            track.dataset.ready = "true";
        });

        resized.observe(track);
        track.addEventListener("scroll", onScroll, {passive: true});

        return () => {
            resized.disconnect();
            track.removeEventListener("scroll", onScroll);
            window.clearTimeout(settling);
        };
    }, [videoCount]);

    const show = useCallback((index: number) => {
        const track = trackRef.current;

        if (!track) return;

        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        targetRef.current = Math.max(0, Math.min(COPIES * videoCount - 1, index));
        track.scrollTo({left: targetRef.current * slotWidth(track), behavior: still ? "auto" : "smooth"});
    }, [videoCount]);

    /** Counts from where the scroll is heading, so quick clicks add up. */
    const move = useCallback((by: number) => show(targetRef.current + by), [show]);

    return {trackRef, wiresRef, front, show, move};
}
