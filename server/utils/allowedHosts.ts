/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {isIpAddress} from "../../shared/localAddress.ts";

const isLocalName = (hostname: string) => hostname === "localhost" || hostname.endsWith(".localhost");

/**
 * Whether the backend answers to a request's Host: localhost, a *.localhost name or an IP address, as Vite's dev server
 * allows by default. A page whose own domain is pointed at this computer (DNS rebinding) is the same origin in the
 * browser's view, so CORS and the WebSocket origin check let it through; its Host is still that domain. A request
 * without a Host doesn't come from a browser.
 */
export function isAllowedHost (host: string | null): boolean {
    if (host === null) return true;

    if (!URL.canParse(`http://${host}`)) return false;

    const {hostname} = new URL(`http://${host}`);

    return isLocalName(hostname) || isIpAddress(hostname.replace(/^\[|\]$/g, ""));
}

const REFUSAL = "This host isn't allowed: reach the backend at localhost or an IP address.";

/** The handler, for requests whose Host is allowed; any other gets a 403. */
export const forAllowedHosts = (handler: (request: Request) => Promise<Response>) => (request: Request): Promise<Response> | Response => {
    const host = request.headers.get("host");

    if (isAllowedHost(host)) return handler(request);

    console.warn(`Request refused: the host ${host} isn't allowed`);

    return new Response(REFUSAL, {status: 403});
};
