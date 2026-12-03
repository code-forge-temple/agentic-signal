/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {z} from "zod";
import {formatErrorMessage, getField} from "../../../../utils";
import {firstCredentialPlaceholder, withCredentialsInTexts} from "../../../../services/credentialPlaceholders";
import {savedAllowedLocalOrigins} from "../../../../services/localOriginPermissions";
import {ApiRequestNodeInputSchema} from "../types/input.types";
import {ApiReplyType, ApiRequestMethod} from "@shared/types.gen";
import {isPlainlyLocalHost} from "@shared/localAddress";
import {ApiRequestNodeData, ApiRequestNodeDataSchema, RequestHeaders} from "../types/workflow";
import {BackendApiReply, sendBackendApiRequest} from "../services/graphqlService";


/** A request as configured. From upstream, anything can be missing or of the wrong kind: the check names it. */
export type RequestConfig = {
    url: string | undefined;
    method: ApiRequestMethod;
    headers: RequestHeaders;
    body: string;
    dataType: ApiReplyType | undefined;
};

/**
 * The request to send: from the upstream payload when the node takes it from there (GET, no headers and no body for
 * what the payload leaves out), from the node's own settings otherwise.
 */
export function requestConfigOf (data: ApiRequestNodeData, upstreamPayload: unknown): RequestConfig {
    if (!data.dataProvidedByUpstream) return {url: data.url, method: data.method, headers: data.headers, body: data.body, dataType: data.dataType};

    return {
        url: getField<string | undefined>(upstreamPayload, "url", undefined),
        method: getField<ApiRequestMethod>(upstreamPayload, "method", "GET"),
        headers: getField<RequestHeaders>(upstreamPayload, "headers", {}),
        body: getField(upstreamPayload, "body", ""),
        dataType: getField<ApiReplyType | undefined>(upstreamPayload, "dataType", undefined),
    };
}

/**
 * A value as a code editor can show it. Upstream can send a body that isn't text (an object, a number), which the
 * request refuses as invalid; shown as JSON, the settings can still open to show why.
 */
export const asEditorText = (value: unknown): string => (typeof value === "string" ? value : JSON.stringify(value, null, 4) ?? "");

/** The origin (scheme, host and port) of `url`; undefined while it isn't a web address yet. */
export function originOf (url: string | undefined): string | undefined {
    try {
        const {origin} = new URL(url ?? "");

        // An address with no host of its own has the origin "null": localhost:3000 (read as the scheme "localhost:"),
        // mailto:. Braces in it are a placeholder (http://{{NAS}}:8123): the address is known only once filled in.
        return origin === "null" || /[{}]/.test(origin) ? undefined : origin;
    } catch {
        return undefined;
    }
}

/** A local address the last request was stopped at or went through, and how it's named to the user. */
export type LocalAddress = { origin: string; shown: string };

/** The address the local-address switch is for, its name, and whether it shows even while that address isn't allowed. */
export type LocalSwitchTarget = { origin: string | undefined; label: string | undefined; alwaysShown: boolean };

type LocalSwitchState = { fromUpstream: boolean; ownUrl: string; sentUrl: string | undefined; local: LocalAddress | undefined };

const isPlainlyLocalOrigin = (origin: string | undefined) => origin !== undefined && isPlainlyLocalHost(new URL(origin).hostname);

/**
 * The address the local-address switch applies to: the local one the last request was stopped at or went through,
 * while the node's URL is still the one written then (compared as written: two URLs that are both credentials have
 * no address to tell them apart); otherwise the node's own URL, or with an upstream URL the last one sent. It shows
 * for such a local address or a plainly local one (localhost, a local IP), and for any other once allowed, so that it
 * can be turned off again: a public address needs no switch.
 */
export function localSwitchTarget (state: LocalSwitchState): LocalSwitchTarget {
    const local = currentLocal(state);
    const origin = local?.origin ?? requestOrigin(state);

    return {origin, label: local?.shown ?? origin, alwaysShown: local !== undefined || isPlainlyLocalOrigin(origin)};
}

const currentLocal = ({fromUpstream, ownUrl, sentUrl, local}: LocalSwitchState) => (fromUpstream || sentUrl === ownUrl ? local : undefined);

const requestOrigin = ({fromUpstream, ownUrl, sentUrl}: LocalSwitchState) => originOf(fromUpstream ? sentUrl : ownUrl);

export const localAddressBlockedMessage = (address: string) =>
    `${address} is a local address, and calls to it are off: turn on "Allow local address" in this node's settings.`;

/**
 * A local address as the user may see it. One that came out of a credential (the whole URL saved as {{HOME_API}},
 * say) shows as that placeholder, so the error and the switch don't print what the credential hides.
 */
function shownAddress (origin: string, writtenUrl: string, filledUrl: string): LocalAddress {
    const fromCredential = originOf(filledUrl) === origin && originOf(writtenUrl) !== origin;

    return {origin, shown: fromCredential ? firstCredentialPlaceholder(writtenUrl) ?? origin : origin};
}

type RequestField = "url" | "method" | "headers" | "body" | "dataType";

type OwnRequest = Pick<ApiRequestNodeData, RequestField>;

/**
 * The request shown from upstream, to become the node's own when it stops taking it from there: each field as shown
 * when it's valid, the node's own otherwise. Upstream can send anything (an object body, "post"), and invalid data
 * would break the node.
 */
export function adoptedRequest (shown: RequestConfig, own: OwnRequest): OwnRequest {
    const field = <K extends RequestField>(key: K): OwnRequest[K] => {
        const parsed = ApiRequestNodeDataSchema.shape[key].safeParse(shown[key]);

        return parsed.success ? parsed.data as OwnRequest[K] : own[key];
    };

    return {url: field("url"), method: field("method"), headers: field("headers"), body: field("body"), dataType: field("dataType")};
}

function checked<S extends z.ZodTypeAny> (schema: S, request: unknown): z.infer<S> {
    const validation = schema.safeParse(request);

    if (!validation.success) throw new Error(formatErrorMessage("Invalid input", validation.error.issues));

    return validation.data;
}

// Checked as written first: credentials can only be filled into text, so a body or header value that isn't text is
// named here. The URL is checked again once filled, when a placeholder in it has become part of the address.
const WrittenRequestSchema = ApiRequestNodeInputSchema.extend({url: z.string()});
const FilledUrlSchema = ApiRequestNodeInputSchema.pick({url: true});

/** The reply, with the allowed local address it came through, if any; or the local address the request was stopped at. */
export type ApiReply = { payload: unknown; local?: LocalAddress } | { blocked: LocalAddress };

function toApiReply (reply: BackendApiReply, writtenUrl: string, filledUrl: string): ApiReply {
    if ("blockedOrigin" in reply) return {blocked: shownAddress(reply.blockedOrigin, writtenUrl, filledUrl)};

    if (reply.localOrigin === undefined) return {payload: reply.payload};

    return {payload: reply.payload, local: shownAddress(reply.localOrigin, writtenUrl, filledUrl)};
}

/**
 * Sends the request through the backend, with the local origins the user allowed. `{{NAME}}` credentials in the URL,
 * the header values and the body are filled in only to check and send it: an error shows their placeholders again.
 * The body goes, and is filled, with POST only: one left from a POST stays out of a GET, credentials and all.
 * With `notFoundIsEmpty`, a 404 is an empty reply.
 */
export async function fetchApiReply (config: RequestConfig, {notFoundIsEmpty = false} = {}): Promise<ApiReply> {
    const {url: writtenUrl, method = "GET", headers = {}, body = "", dataType} = checked(WrittenRequestSchema, config);
    const sentBody = method === "POST" ? body : "";
    const headerNames = Object.keys(headers);

    return await withCredentialsInTexts([writtenUrl, sentBody, ...headerNames.map(name => headers[name])], async ([url, filledBody, ...headerValues]) => {
        const {url: filledUrl} = checked(FilledUrlSchema, {url});
        const filledHeaders = Object.fromEntries(headerNames.map((name, index) => [name, headerValues[index]]));
        const allowedLocalOrigins = savedAllowedLocalOrigins();
        const reply = await sendBackendApiRequest({url: filledUrl, method, headers: filledHeaders, body: filledBody, dataType, notFoundIsEmpty, allowedLocalOrigins});

        return toApiReply(reply, writtenUrl, filledUrl);
    });
}
