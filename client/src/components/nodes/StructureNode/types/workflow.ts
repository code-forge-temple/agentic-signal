/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {BaseNodeData} from "../../../../types/workflow";
import type {Node} from "@xyflow/react";
import type {NODE_TYPE} from "../constants";
import {z} from "zod";


export const StructureNodeDataSchema = z.object({});

export type StructureNodeData = z.infer<typeof StructureNodeDataSchema>;

export function assertIsStructureNodeData (data: unknown): asserts data is StructureNodeData {
    StructureNodeDataSchema.parse(data);
}

export type StructureNode = Node<BaseNodeData & StructureNodeData> & {type: typeof NODE_TYPE};
