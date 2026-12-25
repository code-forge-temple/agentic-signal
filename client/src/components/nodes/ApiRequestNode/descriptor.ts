/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {z} from 'zod';
import {MigratableNode, NodeDescriptor} from "../types";
import {ApiRequestNode as component} from "./ApiRequestNode";
import {FORMER_NODE_TYPE, Icon, NODE_TYPE, TITLE} from "./constants";
import {ApiRequestNode, ApiRequestNodeData, ApiRequestNodeDataSchema, assertIsApiRequestNodeData} from "./types/workflow";
import {ApiRequestNodeInputSchema} from "./types/input.types";
import {NodeEnvelopeSchema} from "../../../types/workflow";
import {NODE_PORT_IDS} from '../../../constants';


// The GET Data node it was had only GET and no headers or body. Its csv and xml passed the reply on as text, where these
// parse it, and blob and arrayBuffer gave binary data nothing downstream could read: all four become text, so the
// node's own setting reads the reply as before. A data type that comes from upstream takes the new meanings: the docs
// say to send text for the old behaviour.
const REPLY_TYPES_READ_AS_TEXT = new Set(["csv", "xml", "blob", "arrayBuffer"]);

/** A new node's request, and what a saved one gets for a field it leaves out: a GET with no headers and no body. */
const requestDefaults = (): Pick<ApiRequestNodeData, "method" | "headers" | "body"> => ({method: "GET", headers: {}, body: ""});

// A workflow written by hand or by the AI Buddy may leave the request's defaults out, as GET Data had none.
const lacksRequestDefaults = (data: Record<string, unknown>) => Object.keys(requestDefaults()).some(key => data[key] === undefined);

function migrate (node: MigratableNode): MigratableNode {
    const isFormer = node.type === FORMER_NODE_TYPE;

    if (!isFormer && !lacksRequestDefaults(node.data)) return node;

    const data = {...requestDefaults(), ...node.data};

    if (!isFormer) return {...node, data};

    const {dataType} = node.data;

    return {type: NODE_TYPE, data: {...data, dataType: REPLY_TYPES_READ_AS_TEXT.has(dataType as string) ? "text" : dataType}};
}

export const ApiRequestNodeDescriptor: NodeDescriptor<typeof NODE_TYPE, ApiRequestNode> = {
    type: NODE_TYPE,
    formerTypes: [FORMER_NODE_TYPE],
    order: 4,
    component,
    icon: Icon,
    title: TITLE,
    assertion: assertIsApiRequestNodeData,
    migrate,
    metadata: {
        configSchema: ApiRequestNodeDataSchema,
        // eslint-disable-next-line max-len
        description: "Sends an HTTP GET or POST request, with optional headers and body, and outputs the reply: JSON parsed, text as it is, CSV or tab-separated as one object per row, XML as JSON. Local addresses (this computer or its network) are called only when the user allows that address in the node's settings.",
        ports: {
            [NODE_PORT_IDS.FLOW]: {
                inputSchema: NodeEnvelopeSchema.extend({payload: ApiRequestNodeInputSchema.optional().describe("Input provided by upstream.")}),
                outputSchema: NodeEnvelopeSchema.extend({payload: z.any().optional().describe("The reply, read as the configured data type.")}),
            },
            [NODE_PORT_IDS.TRIGGER]: true,
        },
    },
    defaultData: {
        title: TITLE,
        url: "",
        ...requestDefaults(),
        dataType: "json",
        notFoundIsEmpty: false,
        dataProvidedByUpstream: false,
        toSanitize: ["input"],
    }
};
