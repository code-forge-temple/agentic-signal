import {z} from 'zod';
import {jsonSchemaOf} from '../../../../utils/jsonSchema';
import {API_REPLY_TYPES, API_REQUEST_METHODS} from '@shared/types.gen';
import {RequestHeadersSchema} from './workflow';

export const ApiRequestNodeInputSchema = z.object({
    url: z.string().url(),
    dataType: z.enum(API_REPLY_TYPES),
    method: z.enum(API_REQUEST_METHODS).optional().describe("GET when left out"),
    headers: RequestHeadersSchema.optional(),
    body: z.string().optional().describe("Sent with POST only"),
});

export type ApiRequestNodeInput = z.infer<typeof ApiRequestNodeInputSchema>;

export const API_REQUEST_NODE_INPUT_JSON_SCHEMA = JSON.stringify(jsonSchemaOf(ApiRequestNodeInputSchema), null, 4);
