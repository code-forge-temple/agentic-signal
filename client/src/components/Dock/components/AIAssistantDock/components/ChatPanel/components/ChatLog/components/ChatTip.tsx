/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {memo} from 'react';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import {InfoCircle, Xmark} from 'iconoir-react';
import {AI_ASSISTANT_KEYWORDS} from '../../../../../../../../../constants';
import {useGlobalConfig} from '../../../../../../../../../stores/globalConfig';


// Whether the tip is closed, kept across restarts: "true" while closed, no entry while shown.
export const TIP_HIDDEN_KEY = "aiBuddyTipHidden";

const setTipHidden = (hidden: boolean) => useGlobalConfig.getState().setGlobalData(TIP_HIDDEN_KEY, hidden ? "true" : "", true);

export const ChatTip = memo(({minimumContext}: {minimumContext: number}) => {
    const hidden = useGlobalConfig(state => state.globalData[TIP_HIDDEN_KEY] === "true");

    // Keyed apart: both start with a div holding a Tooltip, and React would otherwise keep the one just clicked, open,
    // on the other state's button.
    if (hidden) {
        return (
            <div key="show" className="chat-tip-show">
                <Tooltip title="Show the tip" placement="bottom" arrow>
                    <IconButton size="small" aria-label="Show the tip" onClick={() => setTipHidden(false)}>
                        <InfoCircle />
                    </IconButton>
                </Tooltip>
            </div>
        );
    }

    return (
        <div key="tip" className="chat-panel-keyword-tip chat-log-tip-row">
            <Tooltip title="Close the tip" placement="left" arrow>
                <IconButton className="chat-tip-close" size="small" aria-label="Close the tip" onClick={() => setTipHidden(true)}>
                    <Xmark />
                </IconButton>
            </Tooltip>
            <div className="chat-panel-keyword-tip">
                <b>TIP</b> Use:
                <ul>
                    <li><code>{AI_ASSISTANT_KEYWORDS.PREPARE_WORKFLOW}</code> to ask the assistant to generate a workflow</li>
                    <li><code>{AI_ASSISTANT_KEYWORDS.CURRENT_WORKFLOW}</code> to reference your current workflow</li>
                    <li>
                        <code>{AI_ASSISTANT_KEYWORDS.ATTACHED_FILES}</code> to send the files you attached (with the paperclip, or pasted or dropped
                        here), to the assistant or to a command
                    </li>
                    <li><code>{"/<command>"}</code> to run a saved workflow on the assistant&apos;s own layer, e.g. <code>/research &lt;topic&gt;</code></li>
                    <li>
                        For minimal performance, try models with 31B parameters and up, e.g. <code>gemma4:31b</code>, and a context window of at
                        least {minimumContext / 1024}K tokens.
                    </li>
                </ul>
            </div>
        </div>
    );
});
