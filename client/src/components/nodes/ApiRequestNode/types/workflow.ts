/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {BaseNodeData} from "../../../../types/workflow";
import type {Node} from '@xyflow/react';
import type {NODE_TYPE} from "../constants";
import {z} from 'zod';
import {API_REPLY_TYPES, API_REQUEST_METHODS} from "@shared/types.gen";


export const RequestHeadersSchema = z.record(z.string(), z.string());

export type RequestHeaders = z.infer<typeof RequestHeadersSchema>;

export const ApiRequestNodeDataSchema = z.object({
    url: z.string().describe("The URL to send the request to. May hold {{NAME}} credentials."),
    method: z.enum(API_REQUEST_METHODS).describe("HTTP method"),
    headers: RequestHeadersSchema.describe("Request headers, as {name: value}. Values may hold {{NAME}} credentials."),
    body: z.string().describe("Request body, sent with POST only. May hold {{NAME}} credentials."),
    // eslint-disable-next-line max-len
    dataType: z.enum(API_REPLY_TYPES).describe("How the reply is read: json parsed, text as it is, csv (or tab-separated) as one object per row keyed by the header row, xml as JSON with attributes as @_name"),
    // eslint-disable-next-line max-len
    notFoundIsEmpty: z.boolean().optional().describe("When true, a 404 (not found) passes on an empty reply instead of failing (null; no rows for csv, empty text for text): for APIs that answer a search with no match that way. Off when left out"),
    // eslint-disable-next-line max-len
    dataProvidedByUpstream: z.boolean().describe("When true, the request ('url', 'dataType', and optionally 'method', 'headers', 'body') is provided by an upstream node instead of being configured here"),
});

export type ApiRequestNodeData = z.infer<typeof ApiRequestNodeDataSchema>;

export function assertIsApiRequestNodeData (data: unknown): asserts data is ApiRequestNodeData {
    ApiRequestNodeDataSchema.parse(data);
}

export type ApiRequestNode = Node<BaseNodeData & ApiRequestNodeData> & { type: typeof NODE_TYPE };
