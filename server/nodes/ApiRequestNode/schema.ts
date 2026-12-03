/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {generateGraphQLType} from "../../utils/graphqlUtils.ts";
import {ApiRequestResultFields} from "./types.ts";


export const graphqlMethodName = "apiRequest";

export const graphqlResultTypeName = "ApiRequestResult";

export const typeDefs = /* GraphQL */ `
${generateGraphQLType(graphqlResultTypeName, ApiRequestResultFields)}
  input ApiRequestHeaderInput {
    name: String!
    value: String!
  }
`;

export const queryDefs = "";

// A mutation, not a query: a query also runs from a plain GET link, which any web page can make. Mutations run only
// from a POST, which the backend takes only as JSON (utils/jsonPostsOnly.ts) and CORS allows to the app only.
export const mutationDefs = /* GraphQL */ `
    ${graphqlMethodName}(
        url: String!
        method: String!
        headers: [ApiRequestHeaderInput!]
        body: String
        dataType: String!
        notFoundIsEmpty: Boolean
        allowedLocalOrigins: [String!]
    ): ${graphqlResultTypeName}!
`;
