/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {beforeEach, describe, expect, it, vi} from "vitest";
import {adoptedRequest, asEditorText, fetchApiReply, localAddressBlockedMessage, localSwitchTarget, originOf, RequestConfig, requestConfigOf} from "./request";
import {sendBackendApiRequest} from "../services/graphqlService";
import {ApiRequestNodeData} from "../types/workflow";
import {useVaultStore} from "../../../../stores/vault";
import {setLocalOriginAllowed} from "../../../../services/localOriginPermissions";
import {useGlobalConfig} from "../../../../stores/globalConfig";


vi.mock("../services/graphqlService", () => ({sendBackendApiRequest: vi.fn(async () => ({payload: {ok: true}}))}));

const own: ApiRequestNodeData = {
    url: "https://api.example.com/items",
    method: "POST",
    headers: {Accept: "application/json"},
    body: '{"q":1}',
    dataType: "json",
    dataProvidedByUpstream: false,
};

const config = (extra: Partial<RequestConfig> = {}): RequestConfig =>
    ({url: "https://api.example.com/items", method: "GET", headers: {}, body: "", dataType: "json", ...extra});

beforeEach(() => {
    vi.mocked(sendBackendApiRequest).mockClear();
    localStorage.clear();
    useGlobalConfig.setState({globalData: {}});
    useVaultStore.setState({file: {credentialKeys: ["credential.KEY"]}, secrets: {credentials: {"credential.KEY": "s3cret"}}} as never);
});

describe("requestConfigOf", () => {
    it("takes the node's own settings while the request isn't from upstream", () => {
        expect(requestConfigOf(own, {url: "https://elsewhere.example"})).toEqual({
            url: own.url, method: "POST", headers: {Accept: "application/json"}, body: '{"q":1}', dataType: "json",
        });
    });

    it("takes the upstream payload's request, with GET, no headers and no body for what it leaves out", () => {
        const fromUpstream = {...own, dataProvidedByUpstream: true};

        expect(requestConfigOf(fromUpstream, {url: "https://up.example/x", dataType: "csv"})).toEqual({
            url: "https://up.example/x", method: "GET", headers: {}, body: "", dataType: "csv",
        });
        expect(requestConfigOf(fromUpstream, undefined)).toEqual({url: undefined, method: "GET", headers: {}, body: "", dataType: undefined});
    });
});

describe("asEditorText", () => {
    it("shows text as it is, and any other value upstream sent as JSON, so the settings can open", () => {
        expect(asEditorText('{"q": 1}')).toBe('{"q": 1}');
        expect(asEditorText({q: 1})).toBe('{\n    "q": 1\n}');
        expect(asEditorText(3)).toBe("3");
    });
});

describe("originOf", () => {
    it("gives scheme, host and port, or nothing while it isn't a URL", () => {
        expect(originOf("http://localhost:11434/api/tags?x=1")).toBe("http://localhost:11434");
        expect(originOf("https://api.fda.gov/drug")).toBe("https://api.fda.gov");
        expect(originOf("api.fda.gov")).toBeUndefined();
        expect(originOf(undefined)).toBeUndefined();
    });

    it("gives nothing for an address with no host of its own, whose origin reads \"null\"", () => {
        for (const url of ["localhost:3000", "mailto:someone@example.com", "file:///C:/data.json"]) expect(originOf(url)).toBeUndefined();
    });

    it("gives nothing for an address holding a placeholder: it's known only once filled in", () => {
        expect(originOf("http://{{NAS}}:8123/api")).toBeUndefined();
        expect(originOf("https://api.example.com/?k={{KEY}}")).toBe("https://api.example.com");
    });
});

describe("localSwitchTarget", () => {
    const idle = {fromUpstream: false, sentUrl: undefined, local: undefined};
    const localAt = (origin: string, shown = origin) => ({origin, shown});
    const target = (origin: string | undefined, alwaysShown: boolean, label = origin) => ({origin, label, alwaysShown});

    it("is for the node's own URL, shown while that is plainly local, allowed or not", () => {
        expect(localSwitchTarget({...idle, ownUrl: "http://localhost:11434/x"})).toEqual(target("http://localhost:11434", true));
        expect(localSwitchTarget({...idle, ownUrl: "http://192.168.1.10:8000/"})).toEqual(target("http://192.168.1.10:8000", true));
    });

    it("shows for a public URL only once it is allowed", () => {
        expect(localSwitchTarget({...idle, ownUrl: "https://api.fda.gov/drug"})).toEqual(target("https://api.fda.gov", false));
    });

    it("has nothing to show for a URL that isn't a web address yet, rather than failing", () => {
        expect(localSwitchTarget({...idle, ownUrl: "localhost:3000"})).toEqual(target(undefined, false));
    });

    it("has nothing to show for a placeholder in the address until a request reports the real one", () => {
        expect(localSwitchTarget({...idle, ownUrl: "http://{{NAS}}:8123/api"})).toEqual(target(undefined, false));

        const ran = {fromUpstream: false, ownUrl: "http://{{NAS}}:8123/api", sentUrl: "http://{{NAS}}:8123/api", local: localAt("http://192.168.1.5:8123", "{{NAS}}")};

        expect(localSwitchTarget(ran)).toEqual(target("http://192.168.1.5:8123", true, "{{NAS}}"));
    });

    it("is for the local address a redirect was stopped at or went through, while the URL is still the one sent", () => {
        const state = {fromUpstream: false, ownUrl: "https://short.example/a", sentUrl: "https://short.example/a", local: localAt("http://db.example.com")};

        expect(localSwitchTarget(state)).toEqual(target("http://db.example.com", true));
        expect(localSwitchTarget({...state, ownUrl: "https://other.example/"})).toEqual(target("https://other.example", false));
    });

    it("names an address that came out of a credential by its placeholder, and only for that URL", () => {
        const state = {fromUpstream: false, ownUrl: "{{HOME_API}}", sentUrl: "{{HOME_API}}", local: localAt("http://secret-nas.lan:8123", "{{HOME_API}}")};

        expect(localSwitchTarget(state)).toEqual(target("http://secret-nas.lan:8123", true, "{{HOME_API}}"));
        // Another credential URL has no address either: compared as written, it isn't the one that went there.
        expect(localSwitchTarget({...state, ownUrl: "{{OFFICE_API}}"})).toEqual(target(undefined, false));
    });

    it("with an upstream URL, is for the address stopped at, or the last one sent", () => {
        const upstream = {fromUpstream: true, ownUrl: ""};
        const nas = "http://nas.example.com";

        expect(localSwitchTarget({...upstream, sentUrl: `${nas}/x`, local: localAt(nas)})).toEqual(target(nas, true));
        expect(localSwitchTarget({...upstream, sentUrl: `${nas}/x`, local: undefined})).toEqual(target(nas, false));
        expect(localSwitchTarget({...upstream, sentUrl: "http://nas.lan/x", local: undefined})).toEqual(target("http://nas.lan", true));
        expect(localSwitchTarget({...upstream, sentUrl: undefined, local: undefined})).toEqual(target(undefined, false));
    });
});

describe("localAddressBlockedMessage", () => {
    it("names the address and the switch", () => {
        expect(localAddressBlockedMessage("http://localhost:11434"))
            .toBe('http://localhost:11434 is a local address, and calls to it are off: turn on "Allow local address" in this node\'s settings.');
    });
});

describe("adoptedRequest", () => {
    it("takes each valid field of the request shown from upstream", () => {
        const shown = config({url: "https://up.example/x", method: "POST", headers: {A: "b"}, body: "{}", dataType: "csv"});

        expect(adoptedRequest(shown, own)).toEqual({url: "https://up.example/x", method: "POST", headers: {A: "b"}, body: "{}", dataType: "csv"});
    });

    it("keeps the node's own value for each field upstream sent invalid or left out, so the node stays valid", () => {
        const shown = {url: undefined, method: "post", headers: {A: 3}, body: {q: 1}, dataType: "blob"} as unknown as RequestConfig;

        expect(adoptedRequest(shown, own)).toEqual({url: own.url, method: own.method, headers: own.headers, body: own.body, dataType: own.dataType});
    });
});

describe("fetchApiReply", () => {
    it("sends the request with credentials filled in the URL, header values and body, and the allowed local origins", async () => {
        setLocalOriginAllowed("http://localhost:11434", true);

        await fetchApiReply(config({url: "https://api.example.com/?k={{KEY}}", method: "POST", headers: {"X-Key": "{{KEY}}"}, body: '{"key":"{{KEY}}"}'}));

        expect(sendBackendApiRequest).toHaveBeenCalledWith({
            url: "https://api.example.com/?k=s3cret", method: "POST", headers: {"X-Key": "s3cret"}, body: '{"key":"s3cret"}', dataType: "json",
            notFoundIsEmpty: false, allowedLocalOrigins: ["http://localhost:11434"],
        });
    });

    it("asks for a 404 to be a reply of null only when the node says so", async () => {
        await fetchApiReply(config(), {notFoundIsEmpty: true});

        expect(sendBackendApiRequest).toHaveBeenCalledWith(expect.objectContaining({notFoundIsEmpty: true}));
    });

    it("keeps the credential out of an error from the backend", async () => {
        vi.mocked(sendBackendApiRequest).mockRejectedValueOnce(new Error("HTTP 401 Unauthorized: bad key s3cret"));

        await expect(fetchApiReply(config({headers: {"X-Key": "{{KEY}}"}}))).rejects.toThrow("HTTP 401 Unauthorized: bad key {{KEY}}");
    });

    it("refuses a request without a URL or a data type, before sending", async () => {
        await expect(fetchApiReply(config({url: undefined}))).rejects.toThrow("Invalid input");
        await expect(fetchApiReply(config({dataType: undefined}))).rejects.toThrow("Invalid input");
        expect(sendBackendApiRequest).not.toHaveBeenCalled();
    });

    it("names a body or header value that isn't text, as upstream may send, before filling credentials", async () => {
        const objectBody = config({method: "POST", body: {q: 1} as unknown as string});
        const numberHeader = config({headers: {"X-Count": 3} as unknown as Record<string, string>});

        await expect(fetchApiReply(objectBody)).rejects.toThrow(/Invalid input[\s\S]*"body"/);
        await expect(fetchApiReply(numberHeader)).rejects.toThrow(/Invalid input[\s\S]*"X-Count"/);
        expect(sendBackendApiRequest).not.toHaveBeenCalled();
    });

    it("checks the URL once its credential is filled in", async () => {
        await expect(fetchApiReply(config({url: "{{KEY}}"}))).rejects.toThrow(/Invalid input[\s\S]*Invalid url/);
        expect(sendBackendApiRequest).not.toHaveBeenCalled();
    });

    it("gives back the reply, or the local address stopped at", async () => {
        vi.mocked(sendBackendApiRequest).mockResolvedValueOnce({blockedOrigin: "http://localhost:11434"});

        await expect(fetchApiReply(config({url: "http://localhost:11434/api"}))).resolves
            .toEqual({blocked: {origin: "http://localhost:11434", shown: "http://localhost:11434"}});
        await expect(fetchApiReply(config())).resolves.toEqual({payload: {ok: true}});
    });

    it("names a stopped address that came out of a credential by its placeholder, not the address", async () => {
        useVaultStore.setState({file: {credentialKeys: ["credential.HOME_API"]}, secrets: {credentials: {"credential.HOME_API": "http://secret-nas.lan:8123/api"}}} as never);
        vi.mocked(sendBackendApiRequest).mockResolvedValueOnce({blockedOrigin: "http://secret-nas.lan:8123"});

        await expect(fetchApiReply(config({url: "{{HOME_API}}"}))).resolves.toEqual({blocked: {origin: "http://secret-nas.lan:8123", shown: "{{HOME_API}}"}});
    });

    it("sends and fills the body with POST only, so one left from a POST can't break a GET", async () => {
        await fetchApiReply(config({method: "GET", body: '{"token":"{{GONE}}"}'}));

        expect(sendBackendApiRequest).toHaveBeenCalledWith(expect.objectContaining({method: "GET", body: ""}));
    });

    it("names the allowed local address a reply came through, by its placeholder when a credential holds it", async () => {
        useVaultStore.setState({file: {credentialKeys: ["credential.HOME_API"]}, secrets: {credentials: {"credential.HOME_API": "http://secret-nas.lan:8123/api"}}} as never);
        vi.mocked(sendBackendApiRequest).mockResolvedValueOnce({payload: [1], localOrigin: "http://secret-nas.lan:8123"});

        await expect(fetchApiReply(config({url: "{{HOME_API}}"}))).resolves.toEqual({payload: [1], local: {origin: "http://secret-nas.lan:8123", shown: "{{HOME_API}}"}});
    });

    it("names a local address that a public URL redirected to as it is", async () => {
        vi.mocked(sendBackendApiRequest).mockResolvedValueOnce({blockedOrigin: "http://192.168.1.1"});

        await expect(fetchApiReply(config({url: "https://api.example.com/?k={{KEY}}"}))).resolves
            .toEqual({blocked: {origin: "http://192.168.1.1", shown: "http://192.168.1.1"}});
    });
});
