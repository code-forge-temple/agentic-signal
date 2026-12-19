/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it, vi} from 'vitest';
import {claimLiveView, MAX_LIVE_VIEWS, releaseLiveView} from './liveViews';


const cards = (count: number) => Array.from({length: count}, () => ({}));

describe('live views', () => {
    it('lets 8 cards draw live at once; the next ones wait, and get a place in turn as one frees up', () => {
        const live = cards(MAX_LIVE_VIEWS);
        const [ninth, tenth] = cards(2);
        const granted = {ninth: vi.fn(), tenth: vi.fn()};

        expect(live.map(card => claimLiveView(card, vi.fn()))).toEqual(Array(MAX_LIVE_VIEWS).fill(true));
        expect(claimLiveView(ninth, granted.ninth)).toBe(false);
        expect(claimLiveView(tenth, granted.tenth)).toBe(false);

        releaseLiveView(live[3]);
        expect(granted.ninth).toHaveBeenCalledOnce();
        expect(granted.tenth).not.toHaveBeenCalled();
        expect(claimLiveView(ninth, granted.ninth)).toBe(true);

        // One that stops waiting (scrolled away) is passed over.
        releaseLiveView(tenth);
        releaseLiveView(live[0]);
        expect(granted.tenth).not.toHaveBeenCalled();
        expect(claimLiveView(tenth, granted.tenth)).toBe(true);

        [...live, ninth, tenth].forEach(releaseLiveView);
    });

    it('frees nothing for a card that never had a place', () => {
        const live = cards(MAX_LIVE_VIEWS);
        const waiting = {};
        const granted = vi.fn();

        live.forEach(card => claimLiveView(card, vi.fn()));
        claimLiveView(waiting, granted);
        releaseLiveView({});

        expect(granted).not.toHaveBeenCalled();

        [...live, waiting].forEach(releaseLiveView);
    });
});
