/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import Ajv from 'ajv';
import {describe, expect, it} from 'vitest';
import {z} from 'zod';
import {jsonSchemaOf} from './jsonSchema';


describe('jsonSchemaOf', () => {
    it('gives a schema the Data Validation node can check with', () => {
        const validate = new Ajv().compile(jsonSchemaOf(z.object({id: z.string()})));

        expect(validate({id: 'a'})).toBe(true);
        expect(validate({id: 1})).toBe(false);
    });

    it('describes what goes in: a default isn\'t required, a transformed value has its first type', () => {
        const schema = jsonSchemaOf(z.object({
            count: z.number().default(3),
            id: z.number().transform(String),
        }).transform(data => data.id));

        expect(schema).toMatchObject({properties: {count: {type: 'number', default: 3}, id: {type: 'number'}}, required: ['id']});
    });

    it('allows no other fields, but where the schema does', () => {
        const schema = jsonSchemaOf(z.object({strict: z.object({}), loose: z.object({}).passthrough()}));

        expect(schema).toMatchObject({additionalProperties: false, properties: {strict: {additionalProperties: false}, loose: {additionalProperties: {}}}});
    });

    it('leaves function fields out', () => {
        const schema = jsonSchemaOf(z.object({name: z.string(), handler: z.function().optional(), cleanup: z.function().optional()}));

        expect(Object.keys(schema.properties ?? {})).toEqual(['name']);
    });

    it('keeps a whole number\'s own limits, not the ones all whole numbers have', () => {
        const schema = jsonSchemaOf(z.object({any: z.number().int(), some: z.number().int().min(1).max(400)}));

        expect(schema.properties).toEqual({any: {type: 'integer'}, some: {type: 'integer', minimum: 1, maximum: 400}});
    });
});
