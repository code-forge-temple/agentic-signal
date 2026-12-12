/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {Edge, Node} from "@xyflow/react";
import {NODE_PORT_IDS} from "../../../../constants";
import {NODE_TYPE as TOOL_NODE_TYPE} from "../../ToolNode/constants";
import {NODE_TYPE as RAG_NODE_TYPE} from "../../RagNode/constants";
import {assertIsToolNodeData, ToolNode} from "../../ToolNode/types/workflow";
import {assertIsRagNodeData, RagNode} from "../../RagNode/types/workflow";
import {SessionId} from "../../ToolNode/tools/types";
import {SystemUserConfigValues, ToolSchema} from "../../../../types/tool.types";
import {NodeEnvelope} from "../../../../types/workflow";
import {errorMessage, withoutFileBlocks} from "@shared/utils";
import {AIRequest} from "./aiRequest";


const sourcesOf = (id: string, port: string, nodes: Node[], edges: Edge[]) => edges
    .filter(edge => edge.target === id && edge.targetHandle === port)
    .map(edge => nodes.find(node => node.id === edge.source));

/** The AI Tool nodes plugged into the LLM node's tool port. */
export function connectedToolNodes (id: string, nodes: Node[], edges: Edge[]): ToolNode[] {
    return sourcesOf(id, NODE_PORT_IDS.TOOL, nodes, edges)
        .filter((node): node is ToolNode => !!node && node.type === TOOL_NODE_TYPE)
        .map((node) => {
            assertIsToolNodeData(node.data);

            return node;
        });
}

const isRagNode = (node: Node | undefined): node is RagNode => {
    if (!node || node.type !== RAG_NODE_TYPE) return false;

    try {
        assertIsRagNodeData(node.data);

        return true;
    } catch {
        return false;
    }
};

/** The handler of the RAG node plugged into the LLM node's context port, if there is one. */
export function connectedRagHandler (id: string, nodes: Node[], edges: Edge[]) {
    const handler = sourcesOf(id, NODE_PORT_IDS.CONTEXT, nodes, edges).find(isRagNode)?.data.handler;

    return typeof handler === "function" ? handler : undefined;
}

/** The request's tools: each tool node's handler, called with the input's attachments and the run's session. */
export function requestTools (toolNodes: ToolNode[], toolsPayload: NodeEnvelope['toolsPayload'], sessionId: SessionId): NonNullable<AIRequest['tools']> {
    return toolNodes
        .filter(node => typeof node.data.handler === "function")
        .map(node => ({
            schema: node.data.toolSchema as ToolSchema,
            handler: async (params: any) => (node.data.handler as (params: any) => Promise<any>)({...params, toolsPayload, sessionId}),
            systemUserConfigValues: node.data.userConfig as SystemUserConfigValues || {},
        }));
}

const RAG_SEARCH_SCHEMA: ToolSchema = {
    name: "searchDocuments",
    // eslint-disable-next-line max-len
    description: "Searches the user's documents by meaning and returns the passages closest to the query, numbered, each with its file name. Ask about one document or item at a time, in the words the documents would use: file names and reference numbers don't help the search. Search again with another query when the passages don't show something you need: a condition, an exception, a schedule, another document.",
    parameters: {
        type: "object",
        properties: {query: {type: "string", description: "What to look for, in a few words."}},
        required: ["query"],
    },
};

/**
 * The RAG node's search as a tool the model calls with a query. The query goes to the RAG node without any file in it,
 * so the RAG node only searches. `requireToolUse`: whoever is given it searches at least once.
 */
export function ragSearchTool (ragHandler: (input: string) => Promise<string>, requireToolUse: boolean): NonNullable<AIRequest['tools']>[number] {
    return {
        schema: RAG_SEARCH_SCHEMA,
        systemUserConfigValues: {requireToolUse},
        handler: async (params: {query?: unknown}) => {
            const query = typeof params?.query === "string" ? withoutFileBlocks(params.query).trim() : "";

            if (!query) return {error: "Give a query: what to look for, in a few words."};

            try {
                return (await ragHandler(query)) || "No passages match this query.";
            } catch (error) {
                throw new Error(`RAG retrieval failed: ${errorMessage(error)}`);
            }
        },
    };
}

/**
 * Lets each tool release what it opened for the run's session (a browser session, say), once the run has ended and
 * the output is updated. The LLM node needs to know nothing tool-specific for that.
 */
export function cleanupTools (toolNodes: ToolNode[], sessionId: SessionId) {
    return Promise.all(toolNodes
        .filter(node => typeof node.data.cleanup === "function")
        .map(node => (node.data.cleanup as (sessionId: SessionId) => Promise<void>)(sessionId)));
}
