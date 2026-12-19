/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {NodeDescriptor} from "../types";
import {StructureNode as component} from "./StructureNode";
import {Icon, NODE_TYPE, TITLE} from "./constants";
import {assertIsStructureNodeData, StructureNode, StructureNodeDataSchema} from "./types/workflow";
import {StructureDataSchema} from "../../StructureViewer";
import {NodeEnvelopeSchema} from "../../../types/workflow";
import {NODE_PORT_IDS} from "../../../constants";


export const StructureNodeDescriptor: NodeDescriptor<typeof NODE_TYPE, StructureNode> = {
    type: NODE_TYPE,
    order: 14,
    component,
    icon: Icon,
    title: TITLE,
    assertion: assertIsStructureNodeData,
    metadata: {
        // eslint-disable-next-line max-len
        description: "Shows a molecule in 3D that you can turn and zoom: AlphaFold DB's predicted model of a protein, a measured structure from the PDB, or a small molecule's model from PubChem. Expects the structure's ID, with its source or alone, such as {\"source\": \"alphafold\", \"id\": \"P01308\"} or {\"id\": \"4INS\"}: without a source, a UniProt accession is AlphaFold DB's, a 4-character ID the PDB's, a number PubChem's.",
        ports: {
            [NODE_PORT_IDS.FLOW]: {
                inputSchema: NodeEnvelopeSchema.extend({payload: StructureDataSchema.describe("The structure to show: its ID, with its source or alone.")}),
            },
        },
        configSchema: StructureNodeDataSchema,
    },
    defaultData: {
        title: TITLE,
        toSanitize: ["input"],
    },
};
