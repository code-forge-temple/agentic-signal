/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {jsonSchemaOf} from "../../../utils/jsonSchema";
import {StructureData, StructureDataSchema} from "../../StructureViewer";
import {formatErrorMessage} from "../../../utils/utils";
import {formatFeedbackMessage} from "../StockAnalysisNode/utils";


export const STRUCTURE_INPUT_JSON_SCHEMA = JSON.stringify(jsonSchemaOf(StructureDataSchema), null, 4);

type StructureInput = {structure: StructureData} | {error: string; feedback: string};

// An ID sent alone: a number, or a word of letters and digits. Other text, JSON sent as text, stays text and is refused
// as not an object, rather than as an ID of no source's form.
const BARE_ID = /^\s*[A-Za-z0-9]{1,12}\s*$/;

const withBareId = (payload: unknown) =>
    (typeof payload === "number" || (typeof payload === "string" && BARE_ID.test(payload)) ? {id: payload} : payload);

/** The node's input as a structure, or why it isn't one: the error the node shows, and the feedback it sends upstream. */
export function readStructureInput (payload: unknown): StructureInput {
    const validation = StructureDataSchema.safeParse(withBareId(payload));

    if (validation.success) return {structure: validation.data};

    return {
        error: formatErrorMessage("Structure data validation failed", validation.error.issues),
        feedback: formatFeedbackMessage("3D structure", STRUCTURE_INPUT_JSON_SCHEMA, JSON.stringify(payload, null, 4), JSON.stringify(validation.error.issues, null, 4)),
    };
}
