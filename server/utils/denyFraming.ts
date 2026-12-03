/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {Plugin} from "npm:graphql-yoga";

/**
 * Keeps the backend's replies out of other sites' frames. GraphiQL's page sends what's run in it from the backend's own
 * origin, past CORS and `jsonPostsOnly`, so a page that framed it out of sight could get the user to click its Run.
 */
export const denyFraming: Plugin = {
    onResponse ({response}) {
        response.headers.set("X-Frame-Options", "DENY");
        response.headers.set("Content-Security-Policy", "frame-ancestors 'none'");
    },
};
