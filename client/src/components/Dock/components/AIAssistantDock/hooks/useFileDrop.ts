/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {DragEvent, useCallback, useState} from 'react';


// Only files dragged in from outside; anything else dragged over the element is left alone.
const carriesFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes('Files');

/**
 * Files dropped on an element: spread `dropHandlers` on it. `isOver` is true while files are dragged over it.
 * The desktop app lets the page take drops (`dragDropEnabled: false` in tauri.conf.json).
 */
export function useFileDrop (onFiles: (files: File[]) => void) {
    const [isOver, setIsOver] = useState(false);

    const onDragOver = useCallback((event: DragEvent) => {
        if (!carriesFiles(event)) return;

        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setIsOver(true);
    }, []);

    const onDragLeave = useCallback((event: DragEvent) => {
        // Moving onto one of its children leaves the element too.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOver(false);
    }, []);

    const onDrop = useCallback((event: DragEvent) => {
        if (!carriesFiles(event)) return;

        event.preventDefault();
        event.stopPropagation();
        setIsOver(false);
        onFiles(Array.from(event.dataTransfer.files));
    }, [onFiles]);

    return {isOver, dropHandlers: {onDragOver, onDragLeave, onDrop}};
}
