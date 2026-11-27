/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState} from "react";

/** Sub-pixel slack, so fractional layout widths do not report a permanent 1px-worth of hidden content. */
const SCROLL_EPSILON = 1;
/** Absorbs the rounding error in a fractional stride, which would otherwise drop an item that does fit. */
const FIT_EPSILON = 0.01;

type ScrollState = {
    canScrollLeft: boolean;
    canScrollRight: boolean;
};

const INITIAL_SCROLL_STATE: ScrollState = {canScrollLeft: false, canScrollRight: false};

type Fit = {stride: number; visibleCount: number};

/**
 * Trims the viewport to the whole items that fit, and returns the items' stride and how many fit; null when there's
 * nothing to measure yet.
 */
function fitToWholeItems (viewport: HTMLElement): Fit | null {
    const row = viewport.firstElementChild as HTMLElement | null;
    const items = row?.children;

    if (!row || !items?.length) {
        return null;
    }

    /* Rects rather than offsetWidth/offsetLeft: those round to whole pixels, which stops
     * matching real layout as soon as a dock dimension is set in anything but px. */
    const first = items[0].getBoundingClientRect();
    const itemWidth = first.width;
    /* Measured rather than assumed, so the gap stays a style decision. */
    const stride = items.length > 1 ? items[1].getBoundingClientRect().left - first.left : itemWidth;

    if (stride <= 0) {
        return null;
    }

    const gap = stride - itemWidth;

    /* Drop the width we imposed last time, so the flex layout reports the room actually
     * on offer, then take back only a whole number of items of it. */
    viewport.style.width = "";

    const available = viewport.getBoundingClientRect().width;
    const visibleCount = Math.max(1, Math.floor((available + gap) / stride + FIT_EPSILON));
    const width = Math.min(row.getBoundingClientRect().width, visibleCount * stride - gap);

    viewport.style.width = `${width}px`;

    return {stride, visibleCount};
}

/** The element whose width bounds the strip, found from its viewport. */
type BoundsOf<T extends HTMLElement> = (viewport: T) => Element | null;

/**
 * Keeps the scroll state and the fit up to date: on scroll, on window resize, when the items change size, and when the
 * element that bounds the strip does.
 */
function useScrollerListeners<T extends HTMLElement> (
    viewportRef: RefObject<T | null>,
    frameRef: RefObject<number | null>,
    {scheduleFit, syncScrollState, boundsOf}: {scheduleFit: () => void; syncScrollState: () => void; boundsOf?: BoundsOf<T>}
) {
    useEffect(() => {
        const viewport = viewportRef.current;
        const row = viewport?.firstElementChild;

        if (!viewport || !row) {
            return;
        }

        viewport.addEventListener("scroll", syncScrollState, {passive: true});
        window.addEventListener("resize", scheduleFit);

        /* The row is sized to its own content, so this reports a change in the items
         * themselves - never an echo of the width this hook just set on the viewport. */
        const observer = new ResizeObserver(scheduleFit);
        /* The room on offer can change with no window resize: a side panel taking a column of the page, say. */
        const bounds = boundsOf?.(viewport);

        observer.observe(row);

        if (bounds) {
            observer.observe(bounds);
        }

        return () => {
            viewport.removeEventListener("scroll", syncScrollState);
            window.removeEventListener("resize", scheduleFit);
            observer.disconnect();

            if (frameRef.current !== null) {
                cancelAnimationFrame(frameRef.current);

                frameRef.current = null;
            }
        };
    }, [viewportRef, frameRef, scheduleFit, syncScrollState, boundsOf]);
}

/**
 * Horizontal scroller for a strip of equally sized items that never shows a partial one:
 * the viewport is trimmed to a whole number of items, and it pages by that same number.
 *
 * Because the trimmed width and the content width both end on an item boundary, the
 * clamped scroll position at the far end lands on one too - no half item at either edge.
 *
 * The scrolled element must hold a single child row sized to its content (`width: max-content`),
 * whose children are the items.
 *
 * @param boundsOf finds the element whose width bounds the strip, when that width can change with no window resize; it
 * is watched as well. Pass a function that keeps its identity, or the listeners are set up again on every render.
 */
export function useWholeItemScroller<T extends HTMLElement> (boundsOf?: BoundsOf<T>) {
    const viewportRef = useRef<T | null>(null);
    const strideRef = useRef(0);
    const visibleCountRef = useRef(1);
    const frameRef = useRef<number | null>(null);
    const [{canScrollLeft, canScrollRight}, setScrollState] = useState<ScrollState>(INITIAL_SCROLL_STATE);

    const isScrollable = canScrollLeft || canScrollRight;

    const syncScrollState = useCallback(() => {
        const viewport = viewportRef.current;

        if (!viewport) {
            return;
        }

        const maxScrollLeft = viewport.scrollWidth - viewport.clientWidth;
        const next: ScrollState = {
            canScrollLeft: viewport.scrollLeft > SCROLL_EPSILON,
            canScrollRight: viewport.scrollLeft < maxScrollLeft - SCROLL_EPSILON,
        };

        setScrollState((prev) => prev.canScrollLeft === next.canScrollLeft && prev.canScrollRight === next.canScrollRight ? prev : next);
    }, []);

    const fitWholeItems = useCallback(() => {
        const viewport = viewportRef.current;
        const fit = viewport && fitToWholeItems(viewport);

        if (!fit) {
            return;
        }

        strideRef.current = fit.stride;
        visibleCountRef.current = fit.visibleCount;

        syncScrollState();
    }, [syncScrollState]);

    const scheduleFit = useCallback(() => {
        if (frameRef.current !== null) {
            return;
        }

        frameRef.current = requestAnimationFrame(() => {
            frameRef.current = null;

            fitWholeItems();
        });
    }, [fitWholeItems]);

    useScrollerListeners(viewportRef, frameRef, {scheduleFit, syncScrollState, boundsOf});

    /* Re-fit once the pagers come or go: they take room from the same row, so the count
     * of items that fit changes with them. Settles in one extra pass - dropping the pagers
     * only ever frees space, and "everything fits" is where that ends. */
    useLayoutEffect(() => {
        fitWholeItems();
    }, [fitWholeItems, isScrollable]);

    const scrollByPage = useCallback((direction: -1 | 1) => {
        const viewport = viewportRef.current;

        if (!viewport) {
            return;
        }

        viewport.scrollBy({left: direction * visibleCountRef.current * strideRef.current, behavior: "smooth"});
    }, []);

    return {
        viewportRef,
        canScrollLeft,
        canScrollRight,
        isScrollable,
        scrollByPage,
    };
}
