/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {GraphQLContext} from "../../graphql/types.ts";
import {graphqlMethodName} from "./schema.ts";
import {sendApiRequest} from "./service.ts";
import {ApiRequestResult, ApiRequestSchema} from "./types.ts";


export const resolver = {
    Query: {},
    Mutation: {
        [graphqlMethodName]: (_parent: unknown, args: unknown, _context: GraphQLContext): Promise<ApiRequestResult> =>
            sendApiRequest(ApiRequestSchema.parse(args)),
    },
};
