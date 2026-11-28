/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {listWorkflows, saveWorkflow, WorkflowsFolder} from "./service.ts";


export const resolver = {
    Query: {
        workflowsFolder: (_parent: unknown, {folder}: {folder?: string | null}): Promise<WorkflowsFolder> => listWorkflows(folder),
    },
    Mutation: {
        saveWorkflowFile: (_parent: unknown, {folder, name, content}: {folder?: string | null; name: string; content: string}): Promise<string> =>
            saveWorkflow(folder, name, content),
    },
};
