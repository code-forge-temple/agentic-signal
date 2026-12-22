/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {NodeDescriptor} from "../types";
import {WorkflowOutputNode as component} from "./WorkflowOutputNode";
import {Icon, NODE_TYPE, TITLE} from "./constants";
import {assertIsWorkflowOutputNodeData, WorkflowOutputNode, WorkflowOutputNodeDataSchema} from "./types/workflow";
import {NodeEnvelopeSchema} from "../../../types/workflow";
import {NODE_PORT_IDS} from '../../../constants';


export const WorkflowOutputNodeDescriptor: NodeDescriptor<typeof NODE_TYPE, WorkflowOutputNode> = {
    type: NODE_TYPE,
    order: 15,
    component,
    icon: Icon,
    title: TITLE,
    assertion: assertIsWorkflowOutputNodeData,
    metadata: {
        // eslint-disable-next-line max-len
        description: "Hands its input back, as the result, to whoever called the command of the workflow's Workflow Input. For the AI Buddy's chat to draw a chart or a 3D structure under its reply, wrap its data on its way into the Workflow Output, as the result or as an item of the Async Data Aggregator's list that feeds it: {\"card\": \"chart\", \"data\": <chart data as a Display Chart node takes it>}, or {\"card\": \"structure\", \"data\": <structure data as a Display 3D Structure node takes it, always an object such as {\"id\": \"4INS\"}, never the ID alone>}. Data without that wrapper isn't drawn. The chat also draws two maps the same way, with times in ms since 1970: a flight, {\"card\": \"flight\", \"data\": {\"flight\": \"BA117\", \"callsign\": \"BAW117\", \"from\": <airport>, \"to\": <airport>, \"checkedAt\": <time>}}, where an airport is {\"icao\", \"name\", \"lat\", \"lng\"}, and earthquakes, {\"card\": \"earthquake\", \"data\": {\"source\": \"usgs\" or \"emsc\", \"minMagnitude\": 4.5, \"days\": 7, \"checkedAt\": <time>, \"quakes\": [{\"id\", \"mag\", \"region\", \"time\", \"lat\", \"lng\"}]}}, with \"place\": {\"name\", \"lat\", \"lng\", \"radiusKm\"} added for quakes near a place. Other nodes, such as a Display Chart, a Display 3D Structure or an LLM node, take the data unwrapped.",
        ports: {
            [NODE_PORT_IDS.FLOW]: {
                inputSchema: NodeEnvelopeSchema.describe("The result, handed back to the caller."),
            },
        },
        configSchema: WorkflowOutputNodeDataSchema,
    },
    defaultData: {
        title: TITLE,
        toSanitize: ["input"],
    }
};
