/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {act, cleanup, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {CardFrame} from './CardFrame';
import {CARD_RESIZED_EVENT} from './useCardResizeNotice';


// The card a stand-in observer watches, and how to say it changed size.
let resized: () => void = () => {};
let watched: Element | undefined;

class FakeResizeObserver {
    constructor (report: () => void) {
        resized = report;
    }

    observe (element: Element) {
        watched = element;
    }

    disconnect () {
        watched = undefined;
    }
}

beforeEach(() => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
});

// vitest runs without `globals`, so testing-library's automatic cleanup is never registered.
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe('a card frame', () => {
    it('tells the chat, up the page, how much it grew each time its height changes, so the chat can keep to its end', () => {
        const grew: number[] = [];
        const hear = (event: Event) => grew.push((event as CustomEvent<{grew: number}>).detail.grew);
        let height = 120;

        document.addEventListener(CARD_RESIZED_EVENT, hear);
        render(<CardFrame label="3D structure">Insulin</CardFrame>);

        const card = screen.getByRole('region', {name: '3D structure'});

        Object.defineProperty(card, 'offsetHeight', {get: () => height});
        expect(watched).toBe(card);
        act(() => resized());
        height = 160;
        act(() => resized());
        expect(grew).toEqual([120, 40]);

        document.removeEventListener(CARD_RESIZED_EVENT, hear);
    });

    it('stops telling it once it is gone', () => {
        const {unmount} = render(<CardFrame label="3D structure">Insulin</CardFrame>);

        unmount();

        expect(watched).toBeUndefined();
    });
});
