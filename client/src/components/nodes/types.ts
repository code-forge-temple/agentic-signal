/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {z} from 'zod';
import {NODE_PORT_IDS} from '../../constants';

export type Position = { x: number; y: number };

export type DataNode = {
    data: any;
}

export type NodePorts = {
    [NODE_PORT_IDS.FLOW]?: {
        inputSchema?: z.ZodTypeAny;
        outputSchema?: z.ZodTypeAny;
    };
    [NODE_PORT_IDS.TRIGGER]?: boolean;
    [NODE_PORT_IDS.CONTEXT]?: boolean;
    [NODE_PORT_IDS.TOOL]?: boolean;
};

/** A node as `migrate` sees it: the type a workflow file names, and the data saved with it. */
export type MigratableNode = { type: string; data: Record<string, unknown> };

export type NodeDescriptor<T extends string, N extends DataNode> = {
    type: T;
    /**
     * The types this node was saved under before a rename. A workflow that names one loads as this node: its
     * `migrate` gets the old type and returns this node's own. Optional; only a renamed node has any.
     */
    formerTypes?: readonly string[];
    /** Controls display order in the nodes dock (ascending). */
    order: number;
    component: React.ComponentType<any>;
    icon: React.ReactElement<{className?: string}>;
    title: string;
    assertion: (data: unknown) => void;
    /**
     * Rewrites a legacy node (a renamed type, field or value) into the current shape, applied on workflow load
     * before `assertion` runs. It gets the type the file names, this node's own or one of its `formerTypes`, and
     * must return this node's own type. Optional — most nodes have no legacy baggage to carry. Must be a pure
     * function: return a new node, don't mutate the input, and it should be a no-op (return it unchanged) when the
     * node is already current, so it's safe to run unconditionally on every load.
     */
    migrate?: (node: MigratableNode) => MigratableNode;
    /**
     * The global store keys this node shares its secrets under (tokens, API keys): every node that declares a key
     * shows and runs with the same value, and Settings → Credentials offers to save it, shown with this node's
     * icon. Optional; most nodes have none. The data fields that hold them belong in `defaultData.toSanitize`, so
     * they never reach a saved workflow.
     */
    globalSecrets?: readonly string[];
    defaultData: N["data"];
    metadata: {
        description: string;
        configSchema?: z.ZodTypeAny;
        ports: NodePorts;
    }
};