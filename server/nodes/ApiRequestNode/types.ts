/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// Shared with the client (shared/types.gen.ts): nothing here may import Deno-only modules.
import {z} from "zod";


export const API_REQUEST_METHODS = ["GET", "POST"] as const;

export type ApiRequestMethod = typeof API_REQUEST_METHODS[number];

/** How a reply is read: JSON parsed, text as it is, CSV (or tab-separated) as rows, XML as JSON. */
export const API_REPLY_TYPES = ["json", "text", "csv", "xml"] as const;

export type ApiReplyType = typeof API_REPLY_TYPES[number];

export const ApiRequestSchema = z.object({
    url: z.string().min(1, "Missing url"),
    method: z.enum(API_REQUEST_METHODS),
    headers: z.array(z.object({name: z.string(), value: z.string()})).nullish().transform(headers => headers ?? []),
    body: z.string().nullish().transform(body => body ?? undefined),
    dataType: z.enum(API_REPLY_TYPES),
    notFoundIsEmpty: z.boolean().nullish().transform(empty => empty ?? false),
    // Origins (scheme, host, port) the user allowed to be local: kept in the app, never in a workflow.
    allowedLocalOrigins: z.array(z.string()).nullish().transform(origins => origins ?? []),
});

export type ApiRequest = z.infer<typeof ApiRequestSchema>;

export type ApiRequestHeader = ApiRequest["headers"][number];

/**
 * The reply written as JSON, or the local origin the request was stopped at: one of the two is set. With a reply,
 * `localOrigin` names the allowed local origin it came through, if any.
 */
export type ApiRequestResult = { payload: string | null; blockedOrigin: string | null; localOrigin: string | null };

export const ApiRequestResultFields = {
    payload: "String",
    blockedOrigin: "String",
    localOrigin: "String",
};
