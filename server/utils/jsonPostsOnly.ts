/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {type Plugin, shouldRenderGraphiQL} from "npm:graphql-yoga";


const isJson = (request: Request) => request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json";

/**
 * The status a request is refused with before Yoga reads it, or null when Yoga may take it. A GET is taken only for
 * GraphiQL's page, which runs nothing; a POST only as JSON. Anything else (a CORS preflight) goes on to Yoga.
 */
export function refusedStatus (request: Request): 405 | 415 | null {
    if (request.method === "GET") return shouldRenderGraphiQL(request) ? null : 405;

    if (request.method === "POST") return isJson(request) ? null : 415;

    return null;
}

const REFUSAL = "GraphQL operations must be sent as a POST with a JSON body (Content-Type: application/json).";

const REFUSAL_HEADERS: Record<405 | 415, Record<string, string>> = {405: {Allow: "POST"}, 415: {}};

/**
 * Runs GraphQL operations only from JSON POSTs. A web page can send a GET (an image, a link) or POST a form or a
 * multipart body to any address without asking CORS first, and Yoga would run the operation in it for whatever page
 * the user has open: fill and submit a form on the local network, load a page there, save a workflow file, open the
 * commands port. A JSON POST from another site needs CORS to agree, which main.ts allows to the app only; every client
 * of this backend sends JSON.
 */
export const jsonPostsOnly: Plugin = {
    onRequest ({request, endResponse, fetchAPI}) {
        const status = refusedStatus(request);

        if (status === null) return;

        endResponse(new fetchAPI.Response(REFUSAL, {status, headers: REFUSAL_HEADERS[status]}));
    },
};
