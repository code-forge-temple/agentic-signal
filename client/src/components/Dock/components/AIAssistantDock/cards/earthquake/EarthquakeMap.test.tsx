/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {StrictMode} from 'react';
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {EarthquakeCard} from './EarthquakeCard';
import {EarthquakeData} from './earthquakeData';
import {PLAY_MS} from './earthquakeView';
import {DAY, NEAR_TOKYO, quake, WORLDWIDE} from './earthquake.test-utils';


vi.mock('../../../../../WorldMap/useLandOutline', () => ({useLandOutline: () => undefined}));

// What's on screen, as a test scrolls it.
const watched = new Map<Element, (entries: Partial<IntersectionObserverEntry>[]) => void>();

class FakeIntersectionObserver {
    private readonly report: (entries: Partial<IntersectionObserverEntry>[]) => void;

    constructor (report: (entries: Partial<IntersectionObserverEntry>[]) => void) {
        this.report = report;
    }

    observe (element: Element) {
        watched.set(element, this.report);
    }

    disconnect () {
        for (const [element, report] of watched) if (report === this.report) watched.delete(element);
    }
}

const rect = (height: number) => ({height}) as DOMRectReadOnly;

/** Scrolls until `share` of each watched map, `mapHeight` px tall, shows in a chat 600 px tall. */
const scrollTo = (share: number, mapHeight = 300) => act(() => {
    [...watched.values()].forEach(report => report([{intersectionRatio: share, intersectionRect: rect(share * mapHeight), rootBounds: rect(600)}]));
});

const pass = (ms: number) => act(() => {
    vi.advanceTimersByTime(ms);
});

const finish = () => pass(PLAY_MS);

const stageOf = (scope: ParentNode = document) => ['waiting', 'playing', 'over'].find(stage => scope.querySelector(`.earthquake-marks.${stage}`));
const marks = () => [...document.querySelectorAll<SVGCircleElement>('.earthquake-mark')];
const waves = () => document.querySelectorAll('.earthquake-wave-glow').length;

// Data of its own for each test: a card's data plays once in a session.
const fresh = (data: EarthquakeData): EarthquakeData => ({...data});

const preferReducedMotion = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({matches}));

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    preferReducedMotion(false);
});

// vitest runs without `globals`, so testing-library's automatic cleanup is never registered.
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('the quakes\' animation', () => {
    it('waits until half of the map is on screen, plays, and leaves the map plain', () => {
        render(<EarthquakeCard data={fresh(NEAR_TOKYO)} />);

        expect(stageOf()).toBe('waiting');
        scrollTo(0.4);
        expect(stageOf()).toBe('waiting');

        scrollTo(0.5);
        expect(stageOf()).toBe('playing');
        // The strongest is drawn first: the oldest here, before the nearest and the latest.
        expect(marks().map(mark => mark.style.animationDelay)).toEqual(['0ms', '110ms', '220ms']);
        expect(waves()).toBe(3);

        finish();
        expect(stageOf()).toBe('over');
        expect(marks().map(mark => mark.style.animationDelay)).toEqual(['', '', '']);
        expect(document.querySelector('.earthquake-waves')).toBeNull();
        expect(watched.size).toBe(0);
    });

    it('starts where a map taller than the chat fills half of it', () => {
        render(<EarthquakeCard data={fresh(NEAR_TOKYO)} />);
        scrollTo(0.2, 1400);
        expect(stageOf()).toBe('waiting');
        scrollTo(0.3, 1400);
        expect(stageOf()).toBe('playing');
    });

    it('plays once: not when the chat comes back from being minimized, nor when it scrolls away and back', () => {
        const data = fresh(NEAR_TOKYO);
        const {unmount} = render(<EarthquakeCard data={data} />);

        scrollTo(1);
        finish();
        scrollTo(0);
        scrollTo(1);
        expect(stageOf()).toBe('over');

        unmount();
        render(<EarthquakeCard data={data} />);
        expect(stageOf()).toBe('over');
    });

    it('still waits after the chat was minimized before the map was seen', () => {
        const data = fresh(NEAR_TOKYO);

        render(<EarthquakeCard data={data} />).unmount();
        render(<EarthquakeCard data={data} />);
        expect(stageOf()).toBe('waiting');
        scrollTo(1);
        expect(stageOf()).toBe('playing');
    });

    it('plays the new data of a card handed another one\'s, as when a message above it is deleted, and not the old again', () => {
        const [first, second] = [fresh(NEAR_TOKYO), fresh(WORLDWIDE)];
        const {rerender} = render(<EarthquakeCard data={first} />);

        scrollTo(1);
        rerender(<EarthquakeCard data={second} />);
        expect(stageOf()).toBe('waiting');
        scrollTo(1);
        expect(stageOf()).toBe('playing');

        rerender(<EarthquakeCard data={first} />);
        expect(stageOf()).toBe('over');
    });

    it('plays each time the map is opened large, with gradients of its own, and leaves the card\'s map as it is', () => {
        render(<EarthquakeCard data={fresh(NEAR_TOKYO)} />);
        scrollTo(1);

        const card = screen.getByRole('region', {name: 'Earthquakes near Tokyo'});

        for (let opened = 0; opened < 2; opened++) {
            fireEvent.click(screen.getByRole('button', {name: 'Open large'}));

            const dialog = screen.getByRole('dialog');

            scrollTo(1);
            expect(stageOf(dialog)).toBe('playing');

            const ids = [...document.querySelectorAll('radialGradient')].map(gradient => gradient.id);

            expect(new Set(ids).size).toBe(ids.length);
            finish();
            expect(stageOf(dialog)).toBe('over');
            expect(stageOf(card)).toBe('over');
            fireEvent.click(screen.getAllByRole('button', {name: 'Close'})[0]);
            // The dialog fades out before it goes.
            pass(1000);
            expect(screen.queryByRole('dialog')).toBeNull();
        }
    });

    it('sends waves worldwide only from the strong quakes, and names none of them a quake', () => {
        render(<EarthquakeCard data={{...WORLDWIDE, quakes: [...WORLDWIDE.quakes, quake('six', 6, DAY)]}} />);
        scrollTo(1);

        expect(waves()).toBe(2);
        expect(marks()).toHaveLength(3);
        expect(document.querySelectorAll('.earthquake-waves title')).toHaveLength(0);
    });

    it('shows every quake at once, with no waves, to a user who prefers reduced motion', () => {
        preferReducedMotion(true);
        render(<EarthquakeCard data={fresh(NEAR_TOKYO)} />);

        expect(stageOf()).toBe('over');
        expect(marks()).toHaveLength(3);
        expect(waves()).toBe(0);

        fireEvent.click(screen.getByRole('button', {name: 'Open large'}));
        expect(stageOf(screen.getByRole('dialog'))).toBe('over');
    });

    it('has nothing to wait for without quakes', () => {
        render(<EarthquakeCard data={{...NEAR_TOKYO, quakes: []}} />);
        expect(stageOf()).toBe('over');
        expect(watched.size).toBe(0);
    });

    it('plays at once where nothing tells what is on screen', () => {
        vi.stubGlobal('IntersectionObserver', undefined);
        render(<EarthquakeCard data={fresh(NEAR_TOKYO)} />);
        expect(stageOf()).toBe('playing');
    });

    it('plays to its end in StrictMode, which runs every effect twice', () => {
        render(<StrictMode><EarthquakeCard data={fresh(NEAR_TOKYO)} /></StrictMode>);
        scrollTo(1);
        expect(stageOf()).toBe('playing');
        finish();
        expect(stageOf()).toBe('over');
    });
});
