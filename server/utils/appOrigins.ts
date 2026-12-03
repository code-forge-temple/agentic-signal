/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

/** Where the app runs: the dev server, and the desktop app (http://tauri.localhost on Windows, tauri://localhost on macOS and Linux). */
export const APP_ORIGINS = ["http://localhost:8080", "http://127.0.0.1:8080", "http://tauri.localhost", "tauri://localhost"];

/**
 * Whether a WebSocket may open: CORS doesn't cover WebSockets, so without this any web page could subscribe as the app
 * (to outside commands, say). A browser always names the page's origin; a client without one isn't a web page. A page
 * may also connect to the address it came from (`host`, the request's Host): the app opened from another computer, or
 * through a remapped Docker port, reaches the backend through the dev server, which passes that address on.
 */
export function isAllowedSocketOrigin (origin: string | null, host: string | null): boolean {
    if (origin === null || APP_ORIGINS.includes(origin)) return true;

    return host !== null && URL.canParse(origin) && new URL(origin).host === host.toLowerCase();
}
