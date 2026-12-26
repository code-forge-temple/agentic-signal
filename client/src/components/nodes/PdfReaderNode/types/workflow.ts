/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {BaseNodeData} from "../../../../types/workflow";
import type {Node} from '@xyflow/react';
import type {NODE_TYPE} from "../constants";
import {z} from 'zod';
import {PDF_OUTPUTS} from "../../../../services/pdf/types";


export const PdfReaderNodeDataSchema = z.object({
    // eslint-disable-next-line max-len
    output: z.enum(PDF_OUTPUTS).describe("What each page becomes: text (works with every model; a scanned page has none), images (a picture of the page, for models that read images), or automatic (the page's text, and its picture when it's a scan, images cover much of it, or something was filled in, signed, drawn or stamped on it)"),
});

export type PdfReaderNodeData = z.infer<typeof PdfReaderNodeDataSchema>;

export function assertIsPdfReaderNodeData (data: unknown): asserts data is PdfReaderNodeData {
    PdfReaderNodeDataSchema.parse(data);
}

export type PdfReaderNode = Node<BaseNodeData & PdfReaderNodeData> & { type: typeof NODE_TYPE };
