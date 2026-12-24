/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {TIME_LIMIT_MS} from './mathWorker';


class FakeWorker {
    static started: FakeWorker[] = [];
    onmessage?: (event: {data: unknown}) => void;
    onerror?: (event: {message?: string}) => void;
    postMessage = vi.fn();
    terminate = vi.fn();

    constructor () {
        FakeWorker.started.push(this);
    }
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe('computeInWorker', () => {
    let computeInWorker: typeof import('./mathWorker').computeInWorker;

    beforeEach(async () => {
        vi.useFakeTimers();
        vi.stubGlobal('Worker', FakeWorker);
        vi.resetModules();
        FakeWorker.started = [];
        ({computeInWorker} = await import('./mathWorker'));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('runs one calculation at a time, in the same worker', async () => {
        const first = computeInWorker('1 + 1');
        const second = computeInWorker('2 + 2');

        await flush();

        const [worker] = FakeWorker.started;

        expect(worker.postMessage.mock.calls).toEqual([['1 + 1']]);

        worker.onmessage!({data: {result: '2', latex: '2'}});
        await expect(first).resolves.toEqual({result: '2', latex: '2'});
        await flush();
        expect(worker.postMessage).toHaveBeenLastCalledWith('2 + 2');

        worker.onmessage!({data: {result: '4', latex: '4'}});
        await expect(second).resolves.toEqual({result: '4', latex: '4'});
        expect(FakeWorker.started).toHaveLength(1);
    });

    it('stops a calculation that takes too long, and runs the next one in a new worker', async () => {
        const endless = computeInWorker('while true { 1 }');
        const next = computeInWorker('1 + 1');

        await vi.advanceTimersByTimeAsync(TIME_LIMIT_MS);
        await expect(endless).resolves.toEqual({error: 'The calculation took over 15 seconds and was stopped.'});
        expect(FakeWorker.started[0].terminate).toHaveBeenCalled();

        await flush();
        FakeWorker.started[1].onmessage!({data: {result: '2', latex: '2'}});
        await expect(next).resolves.toEqual({result: '2', latex: '2'});
    });

    it('leaves the worker running once it has answered', async () => {
        const calculation = computeInWorker('1 + 1');

        await flush();
        FakeWorker.started[0].onmessage!({data: {result: '2', latex: '2'}});
        await calculation;
        await vi.advanceTimersByTimeAsync(TIME_LIMIT_MS);

        expect(FakeWorker.started[0].terminate).not.toHaveBeenCalled();
    });

    it.each([
        ['out of memory', 'The math tool stopped: out of memory'],
        [undefined, "The math tool stopped: it couldn't be loaded"],
    ])('reports a worker that fails (%s), and starts a new one next time', async (message, error) => {
        const failed = computeInWorker('1 + 1');

        await flush();
        FakeWorker.started[0].onerror!({message});
        await expect(failed).resolves.toEqual({error});

        void computeInWorker('2 + 2');
        await flush();
        expect(FakeWorker.started).toHaveLength(2);
    });
});
