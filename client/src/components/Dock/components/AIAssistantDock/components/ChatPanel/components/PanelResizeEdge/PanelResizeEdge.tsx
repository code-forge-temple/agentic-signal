/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RefObject} from 'react';
import {usePanelResize} from '../../../../hooks/usePanelResize';
import {DockSide} from '../../../../utils/panelDock';


type PanelResizeEdgeProps = {
    panelRef: RefObject<HTMLElement | null>;
    dockedSide: DockSide | null;
};

/** The strip along the panel's free edge that resizes it. Styled in ChatPanel.scss, with the room the log leaves it. */
export const PanelResizeEdge = ({panelRef, dockedSide}: PanelResizeEdgeProps) => {
    const {edge, onMouseDown, onDoubleClick} = usePanelResize({panelRef, dockedSide});

    return (
        <div
            className={`chat-panel-resize ${edge}`}
            role="separator"
            aria-orientation="vertical"
            title="Drag to resize. Double-click for the default width."
            onMouseDown={onMouseDown}
            onDoubleClick={onDoubleClick}
        />
    );
};
