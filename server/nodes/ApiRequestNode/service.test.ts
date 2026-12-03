/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ApiRequestDeps, sendApiRequest} from "./service.ts";
import {ApiRequest} from "./types.ts";
import {errorMessage} from "../../../shared/utils.ts";

// Hand-rolled, like keyedLock.test.ts: the server has no test dependencies.
function assertEquals<T> (actual: T, expected: T): void {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);

    if (a !== b) throw new Error(`Expected ${b}, got ${a}`);
}

async function assertRejects (fn: () => Promise<unknown>, message: string): Promise<void> {
    try {
        await fn();
    } catch (error) {
        if (!errorMessage(error).includes(message)) throw new Error(`Expected rejection "${message}", got "${errorMessage(error)}"`);

        return;
    }

    throw new Error(`Expected a rejection containing "${message}", but it resolved`);
}

// `via`: the address a pinned client sent the call to, whatever name the URL has.
type Call = { url: string; method: string; headers: Record<string, string>; body?: string; via?: string };

// The server never answers: the request waits until its signal aborts it, as fetch does.
const NEVER_ANSWERS = "never answers";

// Each URL answers with its responses in turn, the last one again once they run out.
function fakeServer (routes: Record<string, (() => Response | Promise<Response>)[] | typeof NEVER_ANSWERS>, timeouts = {answerMs: 30_000, totalMs: 300_000}) {
    const calls: Call[] = [];
    const waits: number[] = [];
    const closed: string[] = [];
    const deps: ApiRequestDeps = {
        fetch: (input, init) => {
            const url = String(input);
            const answers = routes[url];

            const via = (init.client as unknown as { pinnedTo?: string } | undefined)?.pinnedTo;

            calls.push({url, method: init?.method ?? "GET", headers: Object.fromEntries(new Headers(init?.headers)), body: init?.body as string | undefined, via});

            if (!answers) return Promise.reject(new TypeError(`no route for ${url}`));

            if (answers === NEVER_ANSWERS) return new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)));

            const answer = answers.length > 1 ? answers.shift()! : answers[0];

            return Promise.resolve(answer());
        },
        resolve: host => Promise.resolve(host.endsWith(".internal.example") ? ["10.0.0.7"] : ["93.184.216.34"]),
        clientTo: (address, port) => ({pinnedTo: `${address}:${port}`, close: () => closed.push(`${address}:${port}`)}) as unknown as Deno.HttpClient,
        sleep: ms => {
            waits.push(ms);

            return Promise.resolve();
        },
        timeouts,
    };

    return {deps, calls, waits, closed};
}

const json = (body: unknown, init: ResponseInit = {}) => () => new Response(JSON.stringify(body), init);
const redirect = (status: number, location: string) => () => new Response(null, {status, headers: {location}});

const request = (extra: Partial<ApiRequest> = {}): ApiRequest =>
    ({url: "https://api.example.com/items", method: "GET", headers: [], body: undefined, dataType: "json", notFoundIsEmpty: false, allowedLocalOrigins: [], ...extra});

Deno.test("sendApiRequest: GETs the URL and gives back the parsed reply as JSON text", async () => {
    const {deps, calls} = fakeServer({"https://api.example.com/items": [json({items: [1, 2]})]});

    assertEquals(await sendApiRequest(request(), deps), {payload: '{"items":[1,2]}', blockedOrigin: null, localOrigin: null});
    assertEquals(calls.map(({method, body}) => ({method, body})), [{method: "GET", body: undefined}]);
});

Deno.test("sendApiRequest: POSTs the body with the headers given", async () => {
    const {deps, calls} = fakeServer({"https://api.example.com/items": [json({ok: true})]});
    const headers = [{name: "Content-Type", value: "application/json"}, {name: "X-Api-Key", value: "k"}];

    await sendApiRequest(request({method: "POST", headers, body: '{"q":1}'}), deps);

    assertEquals(calls, [{url: "https://api.example.com/items", method: "POST", headers: {"content-type": "application/json", "x-api-key": "k"}, body: '{"q":1}'}]);
});

Deno.test("sendApiRequest: a 204 No Content is a reply of null", async () => {
    const {deps} = fakeServer({"https://api.example.com/items": [() => new Response(null, {status: 204})]});

    assertEquals(await sendApiRequest(request({method: "POST", body: "{}"}), deps), {payload: "null", blockedOrigin: null, localOrigin: null});
});

Deno.test("sendApiRequest: an error status throws with the status and the reply, where APIs say what went wrong", async () => {
    const {deps} = fakeServer({"https://api.example.com/items": [json({error: {code: "NOT_FOUND", message: "No matches found!"}}, {status: 404, statusText: "Not Found"})]});

    await assertRejects(() => sendApiRequest(request(), deps), 'HTTP 404 Not Found: {"error":{"code":"NOT_FOUND","message":"No matches found!"}}');
});

Deno.test("sendApiRequest: with notFoundIsEmpty, a 404 is an empty reply and any other error status still throws", async () => {
    const notFound = () => json({error: {code: "NOT_FOUND"}}, {status: 404, statusText: "Not Found"});
    const {deps} = fakeServer({
        "https://api.example.com/items": [notFound(), notFound(), notFound()],
        "https://api.example.com/broken": [json({error: "down"}, {status: 500, statusText: "Internal Server Error"})],
    });
    const payloadAs = async (dataType: ApiRequest["dataType"]) => (await sendApiRequest(request({notFoundIsEmpty: true, dataType}), deps)).payload;

    assertEquals(await sendApiRequest(request({notFoundIsEmpty: true}), deps), {payload: "null", blockedOrigin: null, localOrigin: null});
    assertEquals(await payloadAs("csv"), "[]");
    assertEquals(await payloadAs("text"), '""');
    await assertRejects(() => sendApiRequest(request({url: "https://api.example.com/broken", notFoundIsEmpty: true}), deps), "HTTP 500");
});

Deno.test("sendApiRequest: a local address is stopped before any request, naming its origin", async () => {
    const {deps, calls} = fakeServer({});

    assertEquals(await sendApiRequest(request({url: "http://localhost:11434/api/tags"}), deps), {payload: null, blockedOrigin: "http://localhost:11434", localOrigin: null});
    assertEquals(await sendApiRequest(request({url: "http://db.internal.example/x"}), deps), {payload: null, blockedOrigin: "http://db.internal.example", localOrigin: null});
    assertEquals(calls, []);
});

Deno.test("sendApiRequest: a local address whose origin the user allowed is called", async () => {
    const {deps} = fakeServer({"http://localhost:11434/api/tags": [json({models: []})]});

    const allowed = request({url: "http://localhost:11434/api/tags", allowedLocalOrigins: ["http://localhost:11434"]});

    assertEquals(await sendApiRequest(allowed, deps), {payload: '{"models":[]}', blockedOrigin: null, localOrigin: "http://localhost:11434"});
});

Deno.test("sendApiRequest: allowing one local origin doesn't allow another port on the same machine", async () => {
    const {deps} = fakeServer({});

    const otherPort = request({url: "http://localhost:8000/graphql", allowedLocalOrigins: ["http://localhost:11434"]});

    assertEquals(await sendApiRequest(otherPort, deps), {payload: null, blockedOrigin: "http://localhost:8000", localOrigin: null});
});

Deno.test("sendApiRequest: a public address redirecting to a local one is stopped at the redirect", async () => {
    const {deps, calls} = fakeServer({"https://api.example.com/items": [redirect(302, "http://192.168.1.1/admin")]});

    assertEquals(await sendApiRequest(request(), deps), {payload: null, blockedOrigin: "http://192.168.1.1", localOrigin: null});
    assertEquals(calls.length, 1);
});

Deno.test("sendApiRequest: a reply that came through an allowed local address names it, so its switch stays in reach", async () => {
    const {deps} = fakeServer({
        "https://api.example.com/items": [redirect(302, "http://192.168.1.1/data")],
        "http://192.168.1.1/data": [json({ok: true})],
    });

    const reply = await sendApiRequest(request({allowedLocalOrigins: ["http://192.168.1.1"]}), deps);

    assertEquals(reply, {payload: '{"ok":true}', blockedOrigin: null, localOrigin: "http://192.168.1.1"});
});

Deno.test("sendApiRequest: plain HTTP goes to the address the check found, under the URL's name, so DNS can't name a local one then", async () => {
    const {deps, calls, closed} = fakeServer({"http://api.example.com/items": [json({ok: true})], "http://api.example.com:8080/items": [json({ok: true})]});

    await sendApiRequest(request({url: "http://api.example.com/items"}), deps);
    await sendApiRequest(request({url: "http://api.example.com:8080/items"}), deps);

    assertEquals(calls.map(({url, via}) => [url, via]), [["http://api.example.com/items", "93.184.216.34:80"], ["http://api.example.com:8080/items", "93.184.216.34:8080"]]);
    assertEquals(closed, ["93.184.216.34:80", "93.184.216.34:8080"]);
});

Deno.test("sendApiRequest: each hop of a redirect goes to the address checked for it", async () => {
    const {deps, calls, closed} = fakeServer({
        "http://api.example.com/items": [redirect(302, "http://cdn.example.net/items")],
        "http://cdn.example.net/items": [json({ok: true})],
    });

    await sendApiRequest(request({url: "http://api.example.com/items"}), deps);

    assertEquals(calls.map(call => call.via), ["93.184.216.34:80", "93.184.216.34:80"]);
    assertEquals(closed.length, 2);
});

Deno.test("sendApiRequest: fetch looks the name up for HTTPS, an IP address, an allowed local address, or through a proxy", async () => {
    const {deps, calls} = fakeServer({
        "https://api.example.com/items": [json({})],
        "http://93.184.216.34/items": [json({})],
        "http://localhost:11434/api/tags": [json({})],
        "http://api.example.com/items": [json({})],
    });
    const viaProxy = {...deps, clientTo: () => undefined};

    await sendApiRequest(request(), deps);
    await sendApiRequest(request({url: "http://93.184.216.34/items"}), deps);
    await sendApiRequest(request({url: "http://localhost:11434/api/tags", allowedLocalOrigins: ["http://localhost:11434"]}), deps);
    await sendApiRequest(request({url: "http://api.example.com/items"}), viaProxy);

    assertEquals(calls.map(call => call.via ?? null), [null, null, null, null]);
});

Deno.test("sendApiRequest: the address's client is closed when the request fails too", async () => {
    const {deps, closed} = fakeServer({"http://api.example.com/items": [json({error: "down"}, {status: 500})]});

    await assertRejects(() => sendApiRequest(request({url: "http://api.example.com/items"}), deps), "HTTP 500");
    assertEquals(closed, ["93.184.216.34:80"]);
});

Deno.test("sendApiRequest: a 303 goes on as a GET without the body, a 307 repeats the POST", async () => {
    const {deps, calls} = fakeServer({
        "https://api.example.com/items": [redirect(303, "/result"), redirect(307, "/again")],
        "https://api.example.com/result": [json({done: 1})],
        "https://api.example.com/again": [json({done: 2})],
    });
    const post = request({method: "POST", body: "q=1"});

    assertEquals((await sendApiRequest(post, deps)).payload, '{"done":1}');
    assertEquals((await sendApiRequest(post, deps)).payload, '{"done":2}');
    assertEquals(calls.map(({url, method, body}) => [url, method, body ?? null]), [
        ["https://api.example.com/items", "POST", "q=1"],
        ["https://api.example.com/result", "GET", null],
        ["https://api.example.com/items", "POST", "q=1"],
        ["https://api.example.com/again", "POST", "q=1"],
    ]);
});

Deno.test("sendApiRequest: a redirect to another address keeps only the headers that carry no keys", async () => {
    const {deps, calls} = fakeServer({
        "https://api.example.com/items": [redirect(302, "https://mirror.example.org/items")],
        "https://mirror.example.org/items": [json({})],
    });
    const headers = [{name: "Accept", value: "application/json"}, {name: "Authorization", value: "Bearer secret"}];

    await sendApiRequest(request({headers}), deps);

    assertEquals(calls.map(call => call.headers), [{accept: "application/json", authorization: "Bearer secret"}, {accept: "application/json"}]);
});

Deno.test("sendApiRequest: a 307 or 308 to another address isn't followed with the body, which can carry keys", async () => {
    const {deps, calls} = fakeServer({
        "https://api.example.com/items": [redirect(307, "https://other.example.org/items")],
        "https://other.example.org/items": [json({})],
    });

    await assertRejects(
        () => sendApiRequest(request({method: "POST", body: '{"apiKey":"s3cret"}'}), deps),
        "https://api.example.com redirected the request to https://other.example.org: it isn't sent there"
    );
    assertEquals(calls.map(call => call.url), ["https://api.example.com/items"]);
});

Deno.test("sendApiRequest: a 307 to another address is followed when there's no body to repeat", async () => {
    const {deps, calls} = fakeServer({
        "https://api.example.com/items": [redirect(307, "https://other.example.org/items")],
        "https://other.example.org/items": [json({moved: true})],
    });

    assertEquals((await sendApiRequest(request(), deps)).payload, '{"moved":true}');
    assertEquals(calls.map(call => call.url), ["https://api.example.com/items", "https://other.example.org/items"]);
});

Deno.test("sendApiRequest: too many redirects throws", async () => {
    const {deps} = fakeServer({"https://api.example.com/items": [redirect(302, "/items")]});

    await assertRejects(() => sendApiRequest(request(), deps), "More than 5 redirects");
});

Deno.test("sendApiRequest: 429 and 503 are asked again after Retry-After, or 1 s then 2 s, at most twice", async () => {
    const busy = (status: number, headers: HeadersInit = {}) => () => new Response("busy", {status, headers});
    const retried = fakeServer({"https://api.example.com/items": [busy(429, {"retry-after": "3"}), busy(503), json({ok: 1})]});

    assertEquals((await sendApiRequest(request(), retried.deps)).payload, '{"ok":1}');
    assertEquals(retried.waits, [3000, 2000]);

    const givesUp = fakeServer({"https://api.example.com/items": [busy(429)]});

    await assertRejects(() => sendApiRequest(request(), givesUp.deps), "HTTP 429");
    assertEquals([givesUp.calls.length, givesUp.waits], [3, [1000, 2000]]);
});

Deno.test("sendApiRequest: a Retry-After over 10 s isn't waited out early: the error names the wait", async () => {
    const {deps, waits, calls} = fakeServer({"https://api.example.com/items": [() => new Response("slow down", {status: 429, headers: {"retry-after": "60"}}), json({})]});

    await assertRejects(() => sendApiRequest(request(), deps), "HTTP 429 (the API asks to wait 60 s before trying again): slow down");
    assertEquals([calls.length, waits], [1, []]);
});

Deno.test("sendApiRequest: only http and https addresses are called", async () => {
    const {deps} = fakeServer({"https://api.example.com/items": [redirect(302, "file:///etc/passwd")]});

    await assertRejects(() => sendApiRequest(request({url: "ftp://example.com/x"}), deps), "The URL must start with http:// or https://");
    // Read as the scheme "localhost:", which the message doesn't repeat.
    await assertRejects(() => sendApiRequest(request({url: "localhost:3000"}), deps), "The URL must start with http:// or https://");
    await assertRejects(() => sendApiRequest(request(), deps), "https://api.example.com redirected to a file: address, which can't be called");
});

Deno.test("sendApiRequest: a failed connection names the address", async () => {
    const {deps} = fakeServer({});

    await assertRejects(() => sendApiRequest(request(), deps), "Request to https://api.example.com failed: no route for https://api.example.com/items");
});

Deno.test("sendApiRequest: a POST is asked again after a 429 only: after a 503 the server may already have done it", async () => {
    const unavailable = fakeServer({"https://api.example.com/items": [() => new Response("down", {status: 503}), json({})]});

    await assertRejects(() => sendApiRequest(request({method: "POST", body: "{}"}), unavailable.deps), "HTTP 503");
    assertEquals(unavailable.calls.length, 1);

    const limited = fakeServer({"https://api.example.com/items": [() => new Response("slow down", {status: 429}), json({sent: 1})]});

    assertEquals((await sendApiRequest(request({method: "POST", body: "{}"}), limited.deps)).payload, '{"sent":1}');
    assertEquals(limited.calls.length, 2);
});

Deno.test("sendApiRequest: a blank Retry-After is no wait named: 1 s, then 2 s", async () => {
    const {deps, waits} = fakeServer({"https://api.example.com/items": [() => new Response("", {status: 429, headers: {"retry-after": " "}}), json({})]});

    await sendApiRequest(request(), deps);

    assertEquals(waits, [1000]);
});

Deno.test("sendApiRequest: a reply whose body fails while it's read names the address", async () => {
    const failing = () => new Response(new ReadableStream({start: controller => controller.error(new Error("Signal timed out."))}));
    const {deps} = fakeServer({"https://api.example.com/items": [failing]});

    await assertRejects(() => sendApiRequest(request(), deps), "Reading the reply from https://api.example.com failed: Signal timed out.");
});

Deno.test("sendApiRequest: a server that doesn't start answering in time is given up on, naming the address", async () => {
    const {deps} = fakeServer({"https://api.example.com/items": NEVER_ANSWERS}, {answerMs: 20, totalMs: 5_000});

    await assertRejects(() => sendApiRequest(request(), deps), "Request to https://api.example.com failed: no answer within 0.02 s");
});

Deno.test("sendApiRequest: a reply that takes longer to read than the answer's limit still arrives", async () => {
    const slowBody = () => new Response(new ReadableStream({
        start: controller => {
            setTimeout(() => {
                controller.enqueue(new TextEncoder().encode('{"big":true}'));
                controller.close();
            }, 60);
        },
    }));
    const {deps} = fakeServer({"https://api.example.com/items": [slowBody]}, {answerMs: 20, totalMs: 5_000});

    assertEquals((await sendApiRequest(request(), deps)).payload, '{"big":true}');
});

Deno.test("sendApiRequest: an empty POST body is none, so a 307 to another address is followed", async () => {
    const {deps, calls} = fakeServer({
        "https://api.example.com/hook": [redirect(307, "https://hooks.example.net/hook")],
        "https://hooks.example.net/hook": [json({ok: true})],
    });

    assertEquals((await sendApiRequest(request({url: "https://api.example.com/hook", method: "POST", body: ""}), deps)).payload, '{"ok":true}');
    assertEquals(calls.map(({url, method, body}) => [url, method, body ?? null]), [
        ["https://api.example.com/hook", "POST", null],
        ["https://hooks.example.net/hook", "POST", null],
    ]);
});

Deno.test("sendApiRequest: the total limit is one deadline for the whole request, not restarted by a redirect", async () => {
    const lateRedirect = () => new Promise<Response>(resolve => setTimeout(() => resolve(redirect(302, "https://api.example.com/next")()), 150));
    const {deps} = fakeServer({
        "https://api.example.com/items": [lateRedirect],
        "https://api.example.com/next": NEVER_ANSWERS,
    }, {answerMs: 5_000, totalMs: 250});
    const started = Date.now();

    await assertRejects(() => sendApiRequest(request(), deps), "Request to https://api.example.com failed:");

    // Restarted at the redirect, the limit would end at about 150 + 250 ms.
    const elapsed = Date.now() - started;

    if (elapsed > 350) throw new Error(`gave up after ${elapsed} ms, past the 250 ms deadline`);
});
