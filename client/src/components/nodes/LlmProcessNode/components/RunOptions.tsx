/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {DebouncedTextField} from "../../../DebouncedTextField";
import {ChangeLlmProcessNodeData, LlmProcessNodeData} from "../types/workflow";
import {runSettings} from "../utils/runSettings";
import {saveCountWithin} from "../../../../utils/countWithin";


/** Feedback loops and tool retries, for the agent and its subagents alike. */
export function RunOptions ({data, change, currentLoop}: {data: LlmProcessNodeData; change: ChangeLlmProcessNodeData; currentLoop: number}) {
    const settings = runSettings(data);

    return (
        <>
            <DebouncedTextField
                label="Max Feedback Loops"
                type="number"
                fullWidth
                size="small"
                value={settings.maxFeedbackLoops}
                onChange={value => saveCountWithin(value, 0, 10, count => change({maxFeedbackLoops: count}))}
                sx={{mb: 2}}
                helperText={`Current loop: ${Math.min(currentLoop, settings.maxFeedbackLoops)}/${settings.maxFeedbackLoops}`}
            />
            <DebouncedTextField
                label="Max Tool Retries"
                type="number"
                fullWidth
                size="small"
                value={settings.maxToolRetries}
                onChange={value => saveCountWithin(value, 3, 10, count => change({maxToolRetries: count}))}
                sx={{mb: 2}}
                helperText="Maximum number of retry attempts for each required tool"
            />
        </>
    );
}
