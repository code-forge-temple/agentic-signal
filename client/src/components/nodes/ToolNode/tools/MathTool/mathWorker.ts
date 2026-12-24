/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {MathResult} from "./compute";

// Counts the worker's start too, which loads the 7 MB engine.
export const TIME_LIMIT_MS = 15_000;

let worker: Worker | undefined;
let lastCalculation: Promise<unknown> = Promise.resolve();

/**
 * Computes the expression in a worker: a long calculation doesn't freeze the app, and one that never ends can be
 * stopped. One at a time, as stopping the worker would take any other calculation with it.
 */
export function computeInWorker (expression: string): Promise<MathResult> {
    const calculation = lastCalculation.then(() => runInWorker(expression));

    lastCalculation = calculation.catch(() => undefined);

    return calculation;
}

function runInWorker (expression: string): Promise<MathResult> {
    const current = worker ??= new Worker(new URL("./math.worker.ts", import.meta.url), {type: "module"});

    return new Promise((resolve) => {
        const stop = (error: string) => {
            clearTimeout(timer);
            current.terminate();
            worker = undefined;
            resolve({error});
        };
        const timer = setTimeout(() => stop(`The calculation took over ${TIME_LIMIT_MS / 1000} seconds and was stopped.`), TIME_LIMIT_MS);

        current.onmessage = ({data}: MessageEvent<MathResult>) => {
            clearTimeout(timer);
            resolve(data);
        };
        // An error with no message is the worker's script failing to load.
        current.onerror = ({message}) => stop(`The math tool stopped: ${message || "it couldn't be loaded"}`);
        current.postMessage(expression);
    });
}
