/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {AttachedSection} from "@shared/utils";
import {serializeInput} from "../formatUtils";
import {buildFilesDescription} from "./taskFiles";
import {buildToolsDescription} from "./toolResolution";
import {OrchestrationParams} from "./types";


// eslint-disable-next-line max-len
const PLANNING_REQUEST = "Analyze the following input and decompose it into a list of individual tasks to be processed by separate agents. For each task provide: the content to process, an optional custom systemPrompt if the task requires specialized instructions, a tools array with the exact names of any tools that task needs (leave empty if none), and a dependsOn array with the zero-based indices of any earlier tasks whose output this task requires as input (only backward references allowed — a task can only reference tasks that appear before it in the list; omit if independent).";

// eslint-disable-next-line max-len
const FILES_REQUEST = " Each task also has a files array: the exact names of the attached files it has to read. Its agent gets those files and sees no others, so don't copy their contents into the task.";

// A model chosen for the tasks may do only one kind of them, such as reading text off images.
// eslint-disable-next-line max-len
const otherModelRequest = (model: string) => ` The tasks are done by another model, ${model}. You write the final answer yourself, from all their results, so plan no task that only combines, compares or sums up the results of others.`;

const TASK_PROPERTIES = {
    content: {type: "string"},
    systemPrompt: {type: "string"},
    tools: {
        type: "array",
        items: {type: "string"},
        description: "Exact names of tools this task needs. Omit or leave empty if none needed."
    },
    dependsOn: {
        type: "array",
        items: {type: "number"},
        description: "Zero-based indices of earlier tasks (index < this task's position) whose output this task needs as input. Omit if independent."
    }
};

const FILES_PROPERTY = {
    type: "array",
    items: {type: "string"},
    description: "Exact names of the attached files this task has to read. Leave empty if none."
};

/** The JSON Schema of a plan. A task's files are part of it only when the input has files. */
const planSchema = (hasFiles: boolean) => ({
    type: "object",
    properties: {
        tasks: {
            type: "array",
            items: {
                type: "object",
                properties: hasFiles ? {...TASK_PROPERTIES, files: FILES_PROPERTY} : TASK_PROPERTIES,
                // Small planners leave out a files array that isn't required, though they mean a file.
                required: hasFiles ? ["content", "files"] : ["content"]
            }
        }
    },
    required: ["tasks"]
});

/** The planning request as sent, as the aggregation reads it (without the tools, which it can't call), and the plan's schema. */
export type PlanningRequest = {sent: string; kept: string; schema: object};

export function planningRequest ({input, tools, model, subagent}: OrchestrationParams, files: AttachedSection[]): PlanningRequest {
    const otherModel = subagent && subagent.model !== model ? otherModelRequest(subagent.model) : "";
    const request = `${PLANNING_REQUEST}${files.length > 0 ? FILES_REQUEST : ""}${otherModel}`;
    // A string input is used as-is; anything else (object, array, number, boolean) is
    // JSON-stringified. Prevents an already-string input from being re-wrapped in quotes
    // when embedded into the planning prompt below.
    const inputPart = `\n\nInput:\n${serializeInput(input) ?? String(input)}`;

    return {
        sent: `${request}${buildToolsDescription(tools)}${buildFilesDescription(files)}${inputPart}`,
        kept: `${request}${inputPart}`,
        schema: planSchema(files.length > 0),
    };
}
