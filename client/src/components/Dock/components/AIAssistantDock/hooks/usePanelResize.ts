/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RefObject, useCallback, useEffect, useRef} from 'react';
import {useGlobalConfig} from '../../../../../stores/globalConfig';
import {showColumnInsets} from './usePanelDock';
import {DOCK_SIDE, dockInsets, DockSide, maxPanelWidth, MIN_PANEL_WIDTH_PX, PANEL_WIDTH_KEY, resizedWidth, resizeEdge} from '../utils/panelDock';


type PanelResizeOptions = {
    panelRef: RefObject<HTMLElement | null>;
    dockedSide: DockSide | null;
};

type Resize = {
    edge: DockSide;
    dockedSide: DockSide | null;
    startX: number;
    startRect: DOMRect;
    maxWidth: number;
    /** Null until the pointer moves: a click, or the first half of a double-click, saves nothing. */
    width: number | null;
};

/** On the page while the edge is dragged, so the pointer keeps the resize cursor wherever it goes. */
const RESIZING_CLASS = 'ai-buddy-resizing';

/** Emptied for the default width, so the key leaves storage. */
const saveWidth = (width: number | null) => useGlobalConfig.getState().setGlobalData(PANEL_WIDTH_KEY, width === null ? '' : String(width), true);

/** The dragged edge stays in the window, unless the window is narrower than the narrowest panel. */
const widestFrom = (rect: DOMRect, edge: DockSide) =>
    Math.max(MIN_PANEL_WIDTH_PX, Math.min(maxPanelWidth(window.innerWidth), edge === DOCK_SIDE.RIGHT ? window.innerWidth - rect.left : rect.right));

/** The width while the edge moves, written straight to the DOM: the panel's, from its edge that stays put, and a docked column's. */
function showWidth (panel: HTMLElement, width: number, {edge, dockedSide, startRect}: Resize) {
    panel.style.width = `${width}px`;

    if (edge === DOCK_SIDE.LEFT) panel.style.left = `${startRect.right - width}px`;

    if (dockedSide) showColumnInsets(dockInsets(dockedSide, width));
}

/**
 * Resizes the AI Buddy panel by its free edge (`resizeEdge`): the canvas beside a docked panel follows as the edge
 * moves, and the width is saved on the drop, for restarts too. A double-click on the edge goes back to the default.
 */
export function usePanelResize ({panelRef, dockedSide}: PanelResizeOptions) {
    const edge = resizeEdge(dockedSide);
    const stopRef = useRef<(() => void) | null>(null);

    const onMouseDown = useCallback((e: React.MouseEvent) => {
        const panel = panelRef.current;

        if (e.button !== 0 || !panel) return;

        // Not on to the panel, whose own drag would move it.
        e.stopPropagation();
        e.preventDefault();

        const startRect = panel.getBoundingClientRect();
        const resize: Resize = {edge, dockedSide, startX: e.clientX, startRect, maxWidth: widestFrom(startRect, edge), width: null};

        const onMove = (move: MouseEvent) => {
            resize.width = resizedWidth(startRect.width, move.clientX - resize.startX, edge, resize.maxWidth);
            showWidth(panel, resize.width, resize);
        };

        const stop = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            document.documentElement.classList.remove(RESIZING_CLASS);
            stopRef.current = null;
        };

        const onUp = () => {
            stop();

            if (resize.width !== null) saveWidth(resize.width);
        };

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        document.documentElement.classList.add(RESIZING_CLASS);
        stopRef.current = stop;
    }, [panelRef, edge, dockedSide]);

    // A panel closed mid-drag leaves no listeners behind.
    useEffect(() => () => stopRef.current?.(), []);

    const onDoubleClick = useCallback(() => saveWidth(null), []);

    return {edge, onMouseDown, onDoubleClick};
}
