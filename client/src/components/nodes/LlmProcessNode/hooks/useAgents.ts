/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useState} from "react";
import {AgentSettings, ChangeLlmProcessNodeData, LlmProcessNodeData} from "../types/workflow";
import {runSettings} from "../utils/runSettings";


/**
 * The settings of the node's agent and of its subagents, how to change them, and how to turn each of the two on and off.
 * What's turned off is taken out of the node: it's kept here, and shown, for when it's turned on again. One of the two is
 * always on: turning off the last one turns on the other.
 */
export function useAgents (data: LlmProcessNodeData, change: ChangeLlmProcessNodeData) {
    const {agent: currentAgent, subagent: currentSubagent} = runSettings(data);
    const [former, setFormer] = useState<{agent?: AgentSettings; subagent?: AgentSettings}>({});
    // The one that was never on starts out as a copy of the other.
    const agent = currentAgent ?? former.agent ?? currentSubagent!;
    const subagent = currentSubagent ?? former.subagent ?? agent;

    const save = (first: AgentSettings | null, second: AgentSettings | null) => change({agents: [first, second]});

    return {
        agent,
        subagent,
        hasAgent: currentAgent !== null,
        hasSubagents: currentSubagent !== null,
        changeAgent: (changes: Partial<AgentSettings>) => save({...agent, ...changes}, currentSubagent),
        changeSubagent: (changes: Partial<AgentSettings>) => save(currentAgent, {...subagent, ...changes}),
        toggleAgent: (isOn: boolean) => {
            if (isOn) return save(agent, currentSubagent);

            setFormer({...former, agent});
            save(null, subagent);
        },
        toggleSubagents: (isOn: boolean) => {
            if (isOn) return save(currentAgent, subagent);

            setFormer({...former, subagent});
            save(agent, null);
        },
    };
}

export type Agents = ReturnType<typeof useAgents>;
