/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {MigratableNode} from "../../types";


const AGENT_FIELDS = new Set(["model", "think", "temperatureEnabled", "temperature", "contextWindowEnabled", "contextWindow"]);

/**
 * A node saved before it had `agents`: its one model and that model's settings were fields of the node, and
 * `orchestrationMode` had the same model do the tasks too.
 */
export function migrate (node: MigratableNode): MigratableNode {
    const {agents} = node.data;

    // A model that writes a workflow may leave out the subagents that aren't on.
    if (Array.isArray(agents) && agents.length === 1) return {...node, data: {...node.data, agents: [agents[0], null]}};

    if (agents !== undefined) return node;

    const {orchestrationMode, ...data} = node.data;
    const pick = (isAgentField: boolean) => Object.fromEntries(Object.entries(data).filter(([name]) => AGENT_FIELDS.has(name) === isAgentField));
    const agent = pick(true);

    return {type: node.type, data: {...pick(false), agents: [agent, orchestrationMode ? {...agent} : null]}};
}
