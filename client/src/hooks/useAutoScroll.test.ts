/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {ScrollGrowth, useAutoScroll, useScrollOnEvent} from './useAutoScroll';


const GREW = 'test:card-grew';

/** A log 200 px tall showing the end of its `height` px of content, with one row holding one card. */
function log (height: number) {
    const element = document.createElement('div');
    const card = document.createElement('section');

    element.append(card);
    Object.defineProperty(element, 'clientHeight', {get: () => 200});
    contentOf(element, height);
    element.scrollTop = height - 200;

    return {element, card};
}

const contentOf = (element: HTMLElement, height: number) => Object.defineProperty(element, 'scrollHeight', {get: () => height, configurable: true});

const cardGrew = (card: HTMLElement, grew: number) => act(() => {
    card.dispatchEvent(new CustomEvent<ScrollGrowth>(GREW, {bubbles: true, detail: {grew}}));
});

function follow (element: HTMLElement) {
    return renderHook(() => {
        const scroll = useAutoScroll();

        useScrollOnEvent({current: element}, GREW, scroll.updateScroll);

        return scroll;
    });
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('useScrollOnEvent', () => {
    it('keeps the log at its end when a card in it grows there, as a structure card does once its file comes', () => {
        const {element, card} = log(500);

        follow(element);
        contentOf(element, 600);
        cardGrew(card, 100);

        expect(element.scrollTop).toBe(600);
    });

    it('keeps the log at its end when two cards grow at once, as two sharing a download do', () => {
        const {element, card} = log(500);
        const other = document.createElement('section');

        element.append(other);
        follow(element);
        contentOf(element, 620);
        cardGrew(card, 60);
        cardGrew(other, 60);

        expect(element.scrollTop).toBe(620);
    });

    it('leaves the log where it is when something else grew first, as a fold opened does', () => {
        const {element, card} = log(500);

        follow(element);
        // A fold opened: 300 px more, the log where it was.
        contentOf(element, 800);
        contentOf(element, 900);
        cardGrew(card, 100);

        expect(element.scrollTop).toBe(300);
    });

    it('leaves the log where it is once the user has scrolled up', () => {
        const {element, card} = log(500);
        const {result} = follow(element);

        element.scrollTop = 100;
        act(() => result.current.userInterruptAutoScroll({target: element} as unknown as Event));
        contentOf(element, 600);
        cardGrew(card, 100);

        expect(element.scrollTop).toBe(100);
    });
});
