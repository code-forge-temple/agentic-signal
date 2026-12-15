/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import {ShareAndroid, Trash, Undo} from 'iconoir-react';


type MessageActionsProps = {
    onDelete: () => void;
    deleteTooltip: string;
    onShare: () => void;
    /** Share's tooltip opens away from the message: below, it would cover Rewind & resend and take its clicks. */
    tooltipSide: 'left' | 'right';
    onResend?: () => void;
    resendDisabled?: boolean;
};

export const MessageActions = ({onDelete, deleteTooltip, onShare, tooltipSide, onResend, resendDisabled = false}: MessageActionsProps) => (
    <div className="chat-message-actions">
        <Tooltip title={deleteTooltip} placement="top" arrow>
            <IconButton size="small" className="chat-message-action-btn" onClick={onDelete}>
                <Trash width={13} height={13} />
            </IconButton>
        </Tooltip>
        <Tooltip title="Share message history" placement={tooltipSide} arrow>
            <IconButton size="small" className="chat-message-action-btn share" onClick={onShare}>
                <ShareAndroid width={13} height={13} />
            </IconButton>
        </Tooltip>
        {onResend && (
            <Tooltip title="Rewind & resend message" placement="bottom" arrow>
                {/* A disabled button gets no mouse events, so the tooltip listens on the span around it. */}
                <span>
                    <IconButton
                        size="small"
                        className="chat-message-action-btn resend"
                        aria-label="Rewind & resend message"
                        onClick={onResend}
                        disabled={resendDisabled}
                    >
                        <Undo width={13} height={13} />
                    </IconButton>
                </span>
            </Tooltip>
        )}
    </div>
);
