/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {errorMessage} from "../../../shared/utils.ts";
import {ApiRequest, ApiRequestHeader, ApiRequestResult} from "./types.ts";
import {publicAddress, resolveHostAddresses, ResolveHost} from "./utils/localAddress.ts";
import {parseReply} from "./utils/replyParsing.ts";


/**
 * What the request reaches the outside through, and how long it may take: replaced in tests. `clientTo` gives a
 * client that sends every request to one address, whatever name the URL has, or none to let fetch look the name up.
 * `answerMs` is each attempt's wait for the server to start answering; `totalMs` bounds the whole request (retries,
 * redirects and reading the reply included), so a large download isn't cut off at the answer's limit.
 */
export type ApiRequestDeps = {
    // Deno's fetch takes a `client`, which the DOM's types don't know.
    fetch: (input: URL, init: RequestInit & { client?: Deno.HttpClient }) => Promise<Response>;
    resolve: ResolveHost;
    clientTo: (address: string, port: number) => Deno.HttpClient | undefined;
    sleep: (ms: number) => Promise<void>;
    timeouts: { answerMs: number; totalMs: number };
};

// Through a proxy, which looks the name up itself: a client of our own would go around it.
const viaProxy = () => Boolean(Deno.env.get("HTTP_PROXY") ?? Deno.env.get("http_proxy"));

const DEFAULT_DEPS: ApiRequestDeps = {
    fetch: (input, init) => fetch(input, init),
    resolve: resolveHostAddresses,
    clientTo: (address, port) => (viaProxy()
        ? undefined
        : Deno.createHttpClient({proxy: {transport: "tcp", hostname: address.includes(":") ? `[${address}]` : address, port}})),
    sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
    timeouts: {answerMs: 30_000, totalMs: 5 * 60_000},
};

const MAX_REDIRECTS = 5;
const MAX_RETRIES = 2;
const MAX_RETRY_WAIT_MS = 10_000;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
// A redirect to another address gets only these of the request's headers: the others can carry keys.
const PORTABLE_HEADERS = new Set(["accept", "content-type"]);
const ERROR_REPLY_CHARS = 300;

type Hop = { url: URL; method: string; body?: string; client?: Deno.HttpClient };

/** `text` as a URL the request may go to, read against `base` when it's relative (a redirect's Location). */
function requestUrl (text: string, base?: URL): URL {
    const url = new URL(text, base);

    if (url.protocol === "http:" || url.protocol === "https:") return url;

    // "localhost:3000" parses with the scheme "localhost:": naming that would only puzzle.
    throw new Error(base ? `${base.origin} redirected to a ${url.protocol} address, which can't be called` : "The URL must start with http:// or https://");
}

function headersFor (hop: Hop, request: ApiRequest): Headers {
    const headers = new Headers(request.headers.map(({name, value}: ApiRequestHeader): [string, string] => [name, value]));

    if (hop.url.origin === new URL(request.url).origin) return headers;

    return new Headers([...headers].filter(([name]) => PORTABLE_HEADERS.has(name)));
}

// One request's way out: what it reaches the outside through, the deadline all its attempts and redirects share, and
// the clients its hops opened, closed once the reply is read.
type Trip = { deps: ApiRequestDeps; deadline: AbortSignal; clients: Deno.HttpClient[] };

async function fetchOnce (hop: Hop, headers: Headers, {deps, deadline}: Trip): Promise<Response> {
    const {answerMs} = deps.timeouts;
    const unanswered = new AbortController();
    // The answer's limit ends once the server answers; the request's deadline goes on while the reply is read.
    const signal = AbortSignal.any([unanswered.signal, deadline]);
    const answerTimer = setTimeout(() => unanswered.abort(new DOMException(`no answer within ${answerMs / 1000} s`, "TimeoutError")), answerMs);

    try {
        return await deps.fetch(hop.url, {method: hop.method, headers, body: hop.body, redirect: "manual", signal, client: hop.client});
    } catch (error) {
        throw new Error(`Request to ${hop.url.origin} failed: ${errorMessage(error)}`);
    } finally {
        clearTimeout(answerTimer);
    }
}

function retryAfterMs (header: string | null): number | undefined {
    // Blank is no wait named: Number("") would read it as 0 s.
    if (header === null || !header.trim()) return undefined;

    const seconds = Number(header);
    const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();

    return Number.isFinite(ms) && ms >= 0 ? ms : undefined;
}

// The wait the server asks for, or 1 s, then 2 s. Undefined when it asks for more than MAX_RETRY_WAIT_MS: asking
// sooner would be refused again, and may count against the caller; the error names the wait instead.
function retryWaitMs (response: Response, attempt: number): number | undefined {
    const asked = retryAfterMs(response.headers.get("retry-after"));

    return asked !== undefined && asked > MAX_RETRY_WAIT_MS ? undefined : asked ?? 1000 * 2 ** attempt;
}

/**
 * Rate limited (429) or briefly down (503): asked again, at most MAX_RETRIES times. A 429 says the request wasn't
 * handled. A 503 can come from a gateway after the server behind it did the work, so a POST, which may create
 * something, is asked again after a 429 only.
 */
const isRetried = (hop: Hop, status: number) => status === 429 || (status === 503 && hop.method !== "POST");

async function fetchWithRetries (hop: Hop, headers: Headers, trip: Trip): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
        const response = await fetchOnce(hop, headers, trip);
        const wait = isRetried(hop, response.status) && attempt < MAX_RETRIES ? retryWaitMs(response, attempt) : undefined;

        if (wait === undefined) return response;

        await response.body?.cancel();
        await trip.deps.sleep(wait);
    }
}

// As browsers do: 307 and 308 repeat the request at the new address, the others go on there as a GET without the body.
function nextHop (hop: Hop, response: Response): Hop | undefined {
    const location = response.headers.get("location");

    if (!REDIRECT_STATUSES.has(response.status) || !location) return undefined;

    const repeats = response.status === 307 || response.status === 308;

    return {url: requestUrl(location, hop.url), method: repeats ? hop.method : "GET", body: repeats ? hop.body : undefined};
}

// A body can carry keys, as headers can: a 307 or 308 that would repeat it at another address isn't followed.
function refuseBodyElsewhere (next: Hop, request: ApiRequest): void {
    const origin = new URL(request.url).origin;

    if (next.body === undefined || next.url.origin === origin) return;

    throw new Error(`${origin} redirected the request to ${next.url.origin}: it isn't sent there, as its body can carry keys. Call that address directly if it's the right one.`);
}

// The reply, with the last local address the request passed with the user's permission (so the node can keep the
// switch for it in reach); or the local address it was stopped at.
type Reached = { response: Response; origin: string; localOrigin: string | null } | { blockedOrigin: string };

/** "allowed": a local address the user let through; "blocked": a local one they didn't; or the public address found. */
type Clearance = "allowed" | "blocked" | { address: string };

async function clearanceOf (url: URL, request: ApiRequest, deps: ApiRequestDeps): Promise<Clearance> {
    if (request.allowedLocalOrigins.includes(url.origin)) return "allowed";

    const address = await publicAddress(url, deps.resolve);

    return address === null ? "blocked" : {address};
}

// Plain HTTP goes to the address that was checked, under the URL's name (the Host the server sees): DNS could give
// fetch a local one. HTTPS needs none: a machine at another address can't show a certificate for the name.
function pinnedClient (url: URL, clearance: Clearance, trip: Trip): Deno.HttpClient | undefined {
    if (typeof clearance === "string" || url.protocol !== "http:" || url.hostname.replace(/^\[|\]$/g, "") === clearance.address) return undefined;

    const client = trip.deps.clientTo(clearance.address, Number(url.port || 80));

    if (client) trip.clients.push(client);

    return client;
}

// Each address on the way is checked, so a public one can't redirect the request into the local network.
async function fetchFollowingRedirects (request: ApiRequest, trip: Trip): Promise<Reached> {
    // An empty body is none: nothing to send, nor to refuse at another address.
    let hop: Hop = {url: requestUrl(request.url), method: request.method, body: request.method === "POST" && request.body ? request.body : undefined};
    let localOrigin: string | null = null;

    for (let redirects = 0; ; redirects++) {
        const clearance = await clearanceOf(hop.url, request, trip.deps);

        if (clearance === "blocked") return {blockedOrigin: hop.url.origin};

        if (clearance === "allowed") localOrigin = hop.url.origin;

        const response = await fetchWithRetries({...hop, client: pinnedClient(hop.url, clearance, trip)}, headersFor(hop, request), trip);
        const next = nextHop(hop, response);

        if (!next) return {response, origin: hop.url.origin, localOrigin};

        await response.body?.cancel();

        if (redirects === MAX_REDIRECTS) throw new Error(`More than ${MAX_REDIRECTS} redirects, the last to ${next.url.origin}`);

        refuseBodyElsewhere(next, request);
        hop = next;
    }
}

// The body comes after the status: the timeout can run out, or the connection drop, while it's read.
async function readReplyText (response: Response, origin: string): Promise<string> {
    try {
        return await response.text();
    } catch (error) {
        throw new Error(`Reading the reply from ${origin} failed: ${errorMessage(error)}`);
    }
}

function httpErrorMessage (response: Response, text: string): string {
    const reply = text.replace(/\s+/g, " ").trim();
    const shown = reply.length > ERROR_REPLY_CHARS ? `${reply.slice(0, ERROR_REPLY_CHARS)}…` : reply;
    const status = `HTTP ${response.status} ${response.statusText}`.trim();
    const askedWait = retryAfterMs(response.headers.get("retry-after"));
    const advice = askedWait === undefined ? "" : ` (the API asks to wait ${Math.ceil(askedWait / 1000)} s before trying again)`;

    return shown ? `${status}${advice}: ${shown}` : `${status}${advice}`;
}

async function replyOf (request: ApiRequest, trip: Trip): Promise<ApiRequestResult> {
    const reached = await fetchFollowingRedirects(request, trip);

    if ("blockedOrigin" in reached) return {payload: null, blockedOrigin: reached.blockedOrigin, localOrigin: null};

    if (reached.response.status === 404 && request.notFoundIsEmpty) {
        await reached.response.body?.cancel();

        return {payload: JSON.stringify(parseReply("", request.dataType)), blockedOrigin: null, localOrigin: reached.localOrigin};
    }

    const text = await readReplyText(reached.response, reached.origin);

    if (!reached.response.ok) throw new Error(httpErrorMessage(reached.response, text));

    return {payload: JSON.stringify(parseReply(text, request.dataType)), blockedOrigin: null, localOrigin: reached.localOrigin};
}

/**
 * Sends the request and gives back its reply, parsed as `dataType` and written as JSON. A local address (this machine
 * or its network) is called only when its origin is among `allowedLocalOrigins`: otherwise the result names it
 * instead. A reply that came through an allowed local address names that address too. An error status throws with
 * the start of the reply, where APIs explain what went wrong; with `notFoundIsEmpty`, a 404 is an empty reply.
 */
export async function sendApiRequest (request: ApiRequest, deps: ApiRequestDeps = DEFAULT_DEPS): Promise<ApiRequestResult> {
    const trip: Trip = {deps, deadline: AbortSignal.timeout(deps.timeouts.totalMs), clients: []};

    try {
        return await replyOf(request, trip);
    } finally {
        trip.clients.forEach(client => client.close());
    }
}
