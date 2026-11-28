/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {Plugin} from "npm:graphql-yoga";


export function isTakenGraphqlRequest (request: Request): boolean {
    if (request.method !== "POST") return true;

    return request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json";
}

/**
 * Refuses a POST that isn't JSON (415) before Yoga reads it. A web page can POST a form or a multipart body to any
 * address without asking CORS first, and Yoga would run the mutation in it for whatever page the user has open: send
 * an API request into the local network, save a workflow file, open the commands port. A JSON POST from another site
 * needs CORS to agree, which main.ts allows to the app only; every client of this backend sends JSON. Mutations never
 * run from a GET.
 */
export const jsonPostsOnly: Plugin = {
    onRequest ({request, endResponse, fetchAPI}) {
        if (isTakenGraphqlRequest(request)) return;

        endResponse(new fetchAPI.Response("GraphQL requests must be sent as JSON (Content-Type: application/json).", {status: 415}));
    },
};
