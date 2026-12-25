/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {z} from "zod";


type JsonSchemaOverride = NonNullable<NonNullable<Parameters<typeof z.toJSONSchema>[1]>["override"]>;

const isFunction = (schema: z.core.$ZodType): boolean =>
    (schema instanceof z.ZodOptional ? isFunction(schema.unwrap()) : schema instanceof z.ZodFunction);

const adjust: JsonSchemaOverride = ({zodSchema: {_zod: {def}}, jsonSchema}) => {
    if (def.type === "object") {
        // zod says this only of what comes out of a schema, but it keeps a model from making up fields.
        if (!def.catchall) jsonSchema.additionalProperties = false;

        // A node's own handlers: nothing a workflow file or a model can give.
        for (const [key, field] of Object.entries(def.shape)) if (isFunction(field)) delete jsonSchema.properties?.[key];
    }

    // The limits every .int() has, which only lengthen a prompt.
    if (jsonSchema.minimum === Number.MIN_SAFE_INTEGER) delete jsonSchema.minimum;

    if (jsonSchema.maximum === Number.MAX_SAFE_INTEGER) delete jsonSchema.maximum;
};

/** The JSON Schema of what a zod schema takes in, before its defaults and transforms. */
export const jsonSchemaOf = (schema: z.ZodType) => z.toJSONSchema(schema, {
    // Not zod's default, 2020-12: Ajv, which checks the schemas users paste into nodes, refuses it.
    target: "draft-7",
    io: "input",
    // Function fields have no JSON form and would throw; `adjust` leaves them out.
    unrepresentable: "any",
    override: adjust,
});

/** The same without `$schema`, for a prompt or a page that shows many: stringify leaves an undefined key out. */
export const embeddedJsonSchemaOf = (schema: z.ZodType) => ({...jsonSchemaOf(schema), $schema: undefined});
