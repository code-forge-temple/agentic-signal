/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {vi} from "vitest";
import type {AtomSpec} from "3dmol";


/**
 * A stand-in for 3Dmol.js, which needs WebGL: each viewer it creates puts a canvas in its container, with a wheel
 * listener where 3Dmol zooms, and records what it was asked. Its context is shared, as in Chrome, unless `ownsContext`;
 * its model has `atoms` atoms, and `bound` the atoms of its bound molecules.
 */
export function fake3Dmol ({ownsContext = false, atoms = 3, bound = [] as AtomSpec[]} = {}) {
    const viewers: ReturnType<typeof fakeViewer>[] = [];
    let made = 0;

    function fakeViewer (container: HTMLElement, config: unknown) {
        const canvas = document.createElement("canvas");
        const wheel = vi.fn();
        const loseContext = vi.fn();
        const number = made++;
        let view = [0, 0, 0, 0, 0, 0, 0, 1];

        canvas.addEventListener("wheel", wheel);
        container.append(canvas);

        const viewer = {
            container, config, canvas, wheel, loseContext,
            addModel: vi.fn(() => ({selectedAtoms: () => Array.from({length: atoms})})),
            setStyle: vi.fn(),
            addStyle: vi.fn(),
            selectedAtoms: vi.fn(() => bound),
            zoomTo: vi.fn(),
            render: vi.fn(),
            zoom: vi.fn(),
            setView: vi.fn((next: number[]) => {
                view = next;
            }),
            getView: vi.fn(() => view),
            pngURI: vi.fn(() => `data:image/png;base64,still-${number}`),
            getCanvas: () => canvas,
            getRenderer: () => ({getContext: () => ({canvas: ownsContext ? canvas : {}, getExtension: () => ({loseContext})})}),
            destroy: vi.fn(() => canvas.remove()),
        };

        return viewer;
    }

    const createViewer = vi.fn((container: HTMLElement, config: unknown) => {
        const viewer = fakeViewer(container, config);

        viewers.push(viewer);

        return viewer;
    });

    return {lib: {createViewer}, viewers};
}
