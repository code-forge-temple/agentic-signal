/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ApiReplyType, ApiRequestMethod, ApiRequestResult} from "@shared/types.gen";
import {graphqlRequest} from "../../../../utils";
import {RequestHeaders} from "../types/workflow";


export type BackendApiRequest = {
    url: string;
    method: ApiRequestMethod;
    headers: RequestHeaders;
    body: string;
    dataType: ApiReplyType;
    notFoundIsEmpty: boolean;
    allowedLocalOrigins: string[];
};

/**
 * The reply, read as the request's data type, with the allowed local origin it came through (if any); or the local
 * origin the backend stopped the request at.
 */
export type BackendApiReply = { payload: unknown; localOrigin?: string } | { blockedOrigin: string };

export async function sendBackendApiRequest ({headers, ...request}: BackendApiRequest): Promise<BackendApiReply> {
    const {apiRequest} = await graphqlRequest<{ apiRequest: ApiRequestResult }>(
        /* GraphQL */ `
            mutation(
                $url: String!, $method: String!, $headers: [ApiRequestHeaderInput!], $body: String,
                $dataType: String!, $notFoundIsEmpty: Boolean, $allowedLocalOrigins: [String!]
            ) {
                apiRequest(
                    url: $url, method: $method, headers: $headers, body: $body,
                    dataType: $dataType, notFoundIsEmpty: $notFoundIsEmpty, allowedLocalOrigins: $allowedLocalOrigins
                ) {
                    payload
                    blockedOrigin
                    localOrigin
                }
            }
        `,
        {...request, headers: Object.entries(headers).map(([name, value]) => ({name, value}))}
    );

    if (apiRequest.blockedOrigin !== null) return {blockedOrigin: apiRequest.blockedOrigin};

    const payload: unknown = JSON.parse(apiRequest.payload ?? "null");

    return apiRequest.localOrigin === null ? {payload} : {payload, localOrigin: apiRequest.localOrigin};
}
