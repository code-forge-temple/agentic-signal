/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {z} from 'zod';
import {NodeDescriptor} from "../types";
import {PdfReaderNode as component} from "./PdfReaderNode";
import {Icon, NODE_TYPE, TITLE} from "./constants";
import {assertIsPdfReaderNodeData, PdfReaderNode, PdfReaderNodeDataSchema} from "./types/workflow";
import {NodeEnvelopeSchema} from "../../../types/workflow";
import {NODE_PORT_IDS} from '../../../constants';


export const PdfReaderNodeDescriptor: NodeDescriptor<typeof NODE_TYPE, PdfReaderNode> = {
    type: NODE_TYPE,
    order: 7,
    component,
    icon: Icon,
    title: TITLE,
    assertion: assertIsPdfReaderNodeData,
    metadata: {
        // eslint-disable-next-line max-len
        description: "Reads the PDFs attached for tools (toolsPayload) and adds their pages to the text, as text or images, so the AI node after it can read them. The PDFs stay in toolsPayload, for tools that need the files. Input without a PDF passes through unchanged.",
        ports: {
            [NODE_PORT_IDS.FLOW]: {
                inputSchema: NodeEnvelopeSchema.extend({toolsPayload: z.any().optional().describe("The attached files; those that are PDFs are read.")}),
                outputSchema: NodeEnvelopeSchema.extend({
                    payload: z.any().optional().describe("The incoming text with the PDFs' pages after it, as attached text files and images."),
                    toolsPayload: z.any().optional().describe("The attached files, unchanged."),
                }),
            },
        },
        configSchema: PdfReaderNodeDataSchema,
    },
    defaultData: {
        title: TITLE,
        output: "automatic",
        toSanitize: ["input"],
    }
};
