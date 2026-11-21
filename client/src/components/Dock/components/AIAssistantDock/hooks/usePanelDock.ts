/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RefObject, useCallback, useLayoutEffect, useRef, useState} from 'react';
import {useGlobalConfig} from '../../../../../stores/globalConfig';
import {useDraggable} from '../../../../../hooks/useDraggable';
import {useWindowSize} from '../../../../../hooks/useWindowSize';
import {AI_BUDDY_COLUMN_VARIABLES} from '../../../../../constants';
import {
    canDock,
    dockedPosition,
    dockInsets,
    DockSide,
    dockSideAt,
    DOCK_SIDE_KEY,
    keepInWindow,
    OPENING_TOP_PX,
    parseDockSide,
    Position,
    UNDOCK_THRESHOLD_PX,
} from '../utils/panelDock';


type PanelDockOptions = {
    /** The AI Buddy's toolbar button: a floating panel opens under it. */
    anchorRef: RefObject<HTMLElement | null>;
    cancelSelector: string;
    onDock: () => void;
};

/** Emptied when floating, so the key leaves storage. */
const saveDockSide = (side: DockSide | null) => useGlobalConfig.getState().setGlobalData(DOCK_SIDE_KEY, side ?? '', true);

const windowSizeNow = () => ({width: window.innerWidth, height: window.innerHeight});

const openingPosition = (anchor: HTMLElement | null): Position => ({x: anchor?.getBoundingClientRect().left ?? 0, y: OPENING_TOP_PX});

/** Gives the rest of the app the room a docked panel takes, as CSS variables on the page, for as long as it's open. */
function useColumnInsets (side: DockSide | null) {
    useLayoutEffect(() => {
        const {style} = document.documentElement;
        const insets = dockInsets(side);

        style.setProperty(AI_BUDDY_COLUMN_VARIABLES.LEFT, `${insets.left}px`);
        style.setProperty(AI_BUDDY_COLUMN_VARIABLES.RIGHT, `${insets.right}px`);

        return () => {
            style.removeProperty(AI_BUDDY_COLUMN_VARIABLES.LEFT);
            style.removeProperty(AI_BUDDY_COLUMN_VARIABLES.RIGHT);
        };
    }, [side]);
}

/**
 * Drags the AI Buddy panel and docks it in a full-height column at the window edge it's dropped at. The side is kept
 * across restarts; in a window too narrow to dock, the panel floats until the window is wide enough.
 */
export function usePanelDock ({anchorRef, cancelSelector, onDock}: PanelDockOptions) {
    const savedSide = useGlobalConfig(state => parseDockSide(state.globalData[DOCK_SIDE_KEY]));
    const windowSize = useWindowSize();
    const dockedSide = canDock(windowSize.width) ? savedSide : null;
    const [previewSide, setPreviewSide] = useState<DockSide | null>(null);
    // Where the panel floats; kept while it's docked, for when it floats again.
    const floatingRef = useRef<Position | null>(null);

    // The first move of a docked panel's drag pulls it off its edge.
    const onDragMove = useCallback((pointer: Position) => {
        if (dockedSide) saveDockSide(null);

        setPreviewSide(dockSideAt(pointer.x, window.innerWidth));
    }, [dockedSide]);

    const onDragEnd = useCallback((pointer: Position, position: Position): Position => {
        const size = windowSizeNow();
        const side = dockSideAt(pointer.x, size.width);

        setPreviewSide(null);

        if (side) {
            saveDockSide(side);
            onDock();

            return dockedPosition(side, size.width);
        }

        floatingRef.current = keepInWindow(position, size);

        return floatingRef.current;
    }, [onDock]);

    const {ref, position, onMouseDown, moveTo, isDragging} = useDraggable({
        initialPosition: {x: 0, y: OPENING_TOP_PX},
        cancelSelector,
        threshold: dockedSide ? UNDOCK_THRESHOLD_PX : 0,
        onDragMove,
        onDragEnd,
    });

    // Also on a resize, which moves a right-docked column. Not while a drag holds the panel, as when it has just been
    // pulled off its edge.
    useLayoutEffect(() => {
        if (isDragging()) return;

        if (dockedSide) {
            moveTo(dockedPosition(dockedSide, windowSize.width));

            return;
        }

        floatingRef.current = keepInWindow(floatingRef.current ?? openingPosition(anchorRef.current), windowSize);
        moveTo(floatingRef.current);
    }, [dockedSide, windowSize, anchorRef, isDragging, moveTo]);

    useColumnInsets(dockedSide);

    return {ref, position, onMouseDown, dockedSide, previewSide};
}
