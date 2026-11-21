/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import {Xmark, Expand, Collapse, Lock} from "iconoir-react";
import {AI_LAYER_READ_ONLY_DIALOG_HINT} from "../../context/LayersContextBase";

type DialogTitleBarProps = {
    /** The title text's element id, which the dialog is labelled by. */
    id: string;
    title: string;
    /** Shows a lock that says why nothing in the dialog can be changed. */
    readOnly: boolean;
    /** Shows the maximize/restore button. */
    maximizable: boolean;
    maximized: boolean;
    onToggleMaximized: () => void;
    onClose: () => void;
};

/** The dialog's title, which it's dragged by unless maximized, with its maximize and close buttons. */
export function DialogTitleBar ({id, title, readOnly, maximizable, maximized, onToggleMaximized, onClose}: DialogTitleBarProps) {
    return (
        <DialogTitle style={{cursor: maximized ? 'default' : 'move', display: 'flex', alignItems: 'center', userSelect: 'none'}}>
            {/* The dialog is named by the title alone, not by its buttons' labels too. */}
            <span id={id} style={{flex: 1}}>{title}</span>
            {readOnly && (
                <Tooltip title={AI_LAYER_READ_ONLY_DIALOG_HINT}>
                    <span role="img" aria-label={AI_LAYER_READ_ONLY_DIALOG_HINT} style={{display: 'inline-flex', marginRight: 12, opacity: 0.7}}>
                        <Lock width={20} height={20} />
                    </span>
                </Tooltip>
            )}
            {maximizable && (
                <Tooltip title={maximized ? "Restore" : "Maximize"}>
                    <IconButton size="medium" onClick={onToggleMaximized} sx={{mr: 0.5}}>
                        {maximized ? <Collapse width={24} height={24} /> : <Expand width={24} height={24} />}
                    </IconButton>
                </Tooltip>
            )}
            <Tooltip title="Close">
                <IconButton size="medium" onClick={onClose}>
                    <Xmark width={24} height={24} />
                </IconButton>
            </Tooltip>
        </DialogTitle>
    );
}
