/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {GLViewer} from "3dmol";
import {StructureSource} from "./structureData";
import {StructureFile} from "./structureFiles";
import {styleStructure} from "./structureStyle";


type ThreeDmol = typeof import("3dmol");

let loading: Promise<ThreeDmol> | undefined;

/**
 * 3Dmol.js, loaded the first time a structure is shown: it's about 0.6 MB, and only structure cards use it. Its
 * bundle is CommonJS, so it may come as the module's default export.
 */
export function load3Dmol (): Promise<ThreeDmol> {
    loading ??= import("3dmol").then(
        module => (module as ThreeDmol & {default?: ThreeDmol}).default ?? module,
        (error: unknown) => {
            // A chunk that failed to load is tried again by the next view that asks.
            loading = undefined;

            throw error;
        },
    );

    return loading;
}

/** How a view is left when it's freed: a still image of its last frame, and its angle and zoom. */
export type SuspendedView = {still: string; view: number[]};

export type StructureView = {
    zoom: (factor: number) => void;
    /** Its angle and zoom, as 3Dmol's setView takes them. */
    view: () => number[];
    /** Frees it, and says how it was left. */
    suspend: () => SuspendedView;
};

export type ViewOptions = {
    file: StructureFile;
    source: StructureSource;
    /** The angle and zoom to start from; without them, the whole structure, facing 3Dmol's way. */
    view?: number[];
};

/**
 * Frees a viewer. In Chrome and WebView2, 3Dmol draws every view through one WebGL context it shares, and losing it
 * would blank them all; a view with a context of its own (a browser without OffscreenCanvas) loses it here, rather
 * than holding it until garbage collection.
 */
function destroyViewer (viewer: GLViewer): void {
    const context = viewer.getRenderer().getContext();
    const ownsContext = (context as WebGLRenderingContext | null)?.canvas === viewer.getCanvas();

    viewer.destroy();

    if (ownsContext) context.getExtension("WEBGL_lose_context")?.loseContext();
}

// The card picture's colour (CardFrame.scss), opaque: the desktop app's webview drops a canvas's transparency when the
// dialog is maximized, and 3Dmol's clear colour then shows through, white.
const VIEW_BACKGROUND = "#0b2436";

function viewerIn (lib: ThreeDmol, container: HTMLElement, {format, text}: StructureFile): GLViewer {
    // Freed only by `suspend`: 3Dmol's own destroy, on a timer once the container leaves the page, could come first
    // and leave nothing to take the still image from.
    const viewer = lib.createViewer(container, {backgroundColor: VIEW_BACKGROUND, backgroundAlpha: 1, antialias: true, autoDestroy: false});

    if (viewer.addModel(text, format).selectedAtoms({}).length > 0) return viewer;

    destroyViewer(viewer);

    throw new Error("The file holds no atoms to draw.");
}

/** Draws `file` from `source` in `container`, its fixed style, and returns the live view. Throws when it can't draw it. */
export function createStructureView (lib: ThreeDmol, container: HTMLElement, {file, source, view}: ViewOptions): StructureView {
    const viewer = viewerIn(lib, container, file);

    styleStructure(viewer, source);

    if (view) viewer.setView(view);
    else viewer.zoomTo();

    viewer.render();

    return {
        zoom: factor => viewer.zoom(factor, 150),
        view: () => viewer.getView(),
        suspend: () => {
            const left = {still: viewer.pngURI(), view: viewer.getView()};

            destroyViewer(viewer);

            return left;
        },
    };
}
