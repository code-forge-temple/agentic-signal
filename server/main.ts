/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {createGraphQLError, createYoga, maskError as yogaMaskError} from "npm:graphql-yoga";
import {schema} from "./graphql/schema.ts";
import {errorMessage} from "../shared/utils.ts";
import {jsonPostsOnly} from "./utils/jsonPostsOnly.ts";
import {denyFraming} from "./utils/denyFraming.ts";
import {APP_ORIGINS} from "./utils/appOrigins.ts";
import {forAllowedHosts} from "./utils/allowedHosts.ts";
import {BACKEND_PORT} from "../shared/constants.ts";
import {webSocketManager} from "./ws/webSocketManager.ts";
import {commandsListener} from "./commands/mod.ts";
import {timestampConsole} from "./utils/logTime.ts";

// First, so every line from here on carries its time. The imports above print nothing while they load.
timestampConsole();

// Prevent uncaught promise rejections from bringing down the entire Deno backend.
globalThis.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
    const reason = event.reason;

    // Playwright internally spawns Chromium as a child process and monitors it with
    // background async tasks. On Windows, when Deno itself is spawned as a child process
    // (e.g. by `bun run dev`), the inherited stdio handles are pipes and are considered
    // invalid by the OS (EBADF / error 6). Playwright throws this from a background task
    // that is not connected to any user-visible promise chain, so it surfaces here.
    // Suppress it — the browser launch try/catch in browserUtils.ts handles real errors.
    const isPlaywrightSpawnNoise =
        reason instanceof Error &&
        (reason as { code?: string }).code === "EBADF" &&
        reason.stack?.includes("playwright");

    if (!isPlaywrightSpawnNoise) {
        console.error("Unhandled promise rejection:", reason);
    }

    event.preventDefault();
});


// Terminal colour codes, which Playwright puts in its call logs: in the app they would read as stray "[2m".
const TERMINAL_COLOR_CODES = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

type ErrorLocation = NonNullable<Parameters<typeof createGraphQLError>[1]>;

/**
 * Errors reach the app with their own message: masked, every node that failed would just say "Unexpected error.".
 * The app is the user's own, and it puts credentials filled into a URL back as placeholders (withCredentials).
 * Yoga's own errors (a bad request, a query the schema doesn't have) go out as they are, with their HTTP status; any
 * other keeps the field it failed at, and loses only terminal colour codes.
 */
function readableError (error: unknown, message: string, isDev?: boolean): Error {
    if (yogaMaskError(error, message, isDev) === error) return error as Error;

    const {nodes, source, positions, path} = error as ErrorLocation;

    return createGraphQLError(errorMessage(error).replace(TERMINAL_COLOR_CODES, ""), {nodes, source, positions, path});
}

const yoga = createYoga({
    schema,
    cors: {
        origin: APP_ORIGINS,
        credentials: true,
    },
    context: (request) => ({
        request: request.request
    }),
    maskedErrors: {maskError: readableError},
    plugins: [jsonPostsOnly, denyFraming],
    graphiql: true
});

const port = BACKEND_PORT;
// This machine only, by default: anything that can reach this port can run the backend's tools. Docker
// sets AGENTIC_SIGNAL_HOST=0.0.0.0, since a published port reaches the container's network, not its loopback.
const hostname = Deno.env.get("AGENTIC_SIGNAL_HOST") ?? "127.0.0.1";

// Set the yoga handler in WebSocketManager
webSocketManager.setYogaHandler(async (request) => await yoga.fetch(request));

Deno.serve({
    hostname,
    port,
    handler: forAllowedHosts((request) => webSocketManager.handleRequest(request)),
    onListen: ({hostname, port}) => {
        console.log(`Deno server running on http://${hostname}:${port}`);
        console.log(`GraphQL HTTP: http://${hostname}:${port}/graphql`);
        console.log(`GraphQL WS: ws://${hostname}:${port}/graphql`);
    }
});

// Outside apps call workflow commands on a port of its own, so it can be opened to the network (the switch in
// Settings, or AGENTIC_SIGNAL_COMMANDS_HOST) without opening the backend itself.
await commandsListener.start();