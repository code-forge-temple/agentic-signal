/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import Box from "@mui/material/Box";
import {BasicTabs, SwitchTabLabel} from "../../../Tabs/Tabs";
import {Agents} from "../hooks/useAgents";
import {AgentFields, ModelList} from "./AgentFields";


const AGENT = "Agent";
const SUBAGENTS = "Subagents";

/** What the agent does, by whether it's on and has subagents. */
function agentHint ({hasAgent, hasSubagents}: Agents): string {
    if (!hasAgent) return "Off: nobody plans the work or writes a final answer. The subagents do it all.";

    return hasSubagents ? "Plans the work, shares it out to the subagents, and writes the final answer from their results." : "Does all the work.";
}

/** What the subagents do, by whether they're on and have an agent. */
function subagentsHint ({hasAgent, hasSubagents}: Agents): string {
    if (!hasSubagents) return "Off: the agent does all the work.";

    return hasAgent
        ? "Each does one part of the work, as the agent planned it, with the files it needs."
        : "Each element of a list goes to a subagent of its own, and their answers come out as a list. Anything else goes to a single one.";
}

/** Who does the node's work: an agent, an agent with subagents (AI orchestration), or a subagent for each element of a list. */
export function AgentTabs ({agents, modelList}: {agents: Agents; modelList: ModelList}) {
    const {agent, subagent, hasAgent, hasSubagents, changeAgent, changeSubagent, toggleAgent, toggleSubagents} = agents;
    const [agentsWork, subagentsWork] = [agentHint(agents), subagentsHint(agents)];

    return (
        <Box sx={{border: "1px solid", borderColor: "divider", borderRadius: 2, px: 2, pb: 0.5, mt: 1, mb: 3, flexShrink: 0}}>
            <BasicTabs
                tabs={[
                    {
                        title: AGENT,
                        label: <SwitchTabLabel title={AGENT} tooltip={agentsWork} checked={hasAgent} onChange={toggleAgent} />,
                        content: <AgentFields id="agent-model" hint={agentsWork} settings={agent} change={changeAgent} modelList={modelList} disabled={!hasAgent} />,
                    },
                    {
                        title: SUBAGENTS,
                        label: <SwitchTabLabel title={SUBAGENTS} tooltip={subagentsWork} checked={hasSubagents} onChange={toggleSubagents} />,
                        content: (
                            <AgentFields
                                id="subagent-model"
                                hint={subagentsWork}
                                settings={subagent}
                                change={changeSubagent}
                                modelList={modelList}
                                disabled={!hasSubagents}
                            />
                        ),
                    },
                ]}
            />
        </Box>
    );
}
