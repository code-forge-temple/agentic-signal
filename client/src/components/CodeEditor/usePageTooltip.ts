/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useCallback, useEffect, useRef} from "react";
import {require as aceRequire} from "ace-builds";
import type {Ace} from "ace-builds";

type TooltipModule = typeof import("ace-builds-internal/tooltip");

/**
 * For the editor's `onLoad`: its tooltips (such as "Editing is disabled" on a read-only editor) go on the page, where
 * Ace keeps them inside the window, rather than inside the editor, where a dialog clips them and scrolls sideways.
 */
export function usePageTooltip (): (editor: Ace.Editor) => void {
    const editorRef = useRef<Ace.Editor | null>(null);

    // Ace doesn't take a tooltip off the page when the editor goes; clearing it does.
    useEffect(() => () => {
        if (editorRef.current) editorRef.current.hoverTooltip = undefined;
    }, []);

    return useCallback((editor: Ace.Editor) => {
        const {HoverTooltip} = aceRequire("ace/tooltip") as TooltipModule;

        editor.hoverTooltip = new HoverTooltip(document.body);
        editorRef.current = editor;
    }, []);
}
