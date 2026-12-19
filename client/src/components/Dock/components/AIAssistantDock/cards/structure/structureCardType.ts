/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {asChatCard} from "../chatCard";
import {readStructure, sourceId, STRUCTURE_SOURCES, StructureData} from "../../../../../StructureViewer";
import {StructureCard} from "./StructureCard";


const fence = "```";

/* eslint-disable max-len */
const STRUCTURE_BLOCK_PROMPT = `

---

## 3D structures

You can show the 3D structure of a protein or a chemical compound: write a ${fence}structure block holding JSON in this form, and the chat draws a 3D view where the block is:

${fence}structure
{"source": "alphafold", "id": "P01308", "name": "Insulin"}
${fence}

- "source" is "alphafold" with a UniProt accession (P01308) for AlphaFold DB's predicted model, "pdb" with a 4-character PDB ID (4INS) for a measured structure, or "pubchem" with a PubChem compound ID, a number (2519), for a small molecule.
- Use only an ID that is in the conversation: in a command's results or in the user's message. Never write one from memory, even one you're sure of: a wrong ID shows another molecule.
- Without such an ID, don't write a block: suggest /protein for a protein or /compound for a compound, whose results bring one and show the structure.`;
/* eslint-enable max-len */

/** What the model reads in place of the card's data: one line, never the file. */
function structureForModel (data: StructureData): string {
    const {label} = STRUCTURE_SOURCES[data.source];
    const what = data.name ? `${data.name} (${label}, ${sourceId(data)})` : `${label} ${sourceId(data)}`;

    return `A 3D view of ${what} is drawn under your reply.`;
}

/**
 * A molecule in 3D, from AlphaFold DB, the PDB or PubChem: from /protein's and /compound's results, marked
 * {"card": "structure"}, or where the AI Buddy writes a ```structure block with an ID from the conversation. The model
 * reads one line in place of the data; the card downloads the file itself.
 */
export const STRUCTURE_CARD = asChatCard<StructureData>({
    type: "structure",
    name: "3D structure",
    read: readStructure,
    forModel: structureForModel,
    Card: StructureCard,
    // eslint-disable-next-line max-len
    drawnNote: "A 3D view of the structure is already drawn under your reply. Answer the user's question from the result: don't describe the picture or promise one, and don't write a structure block for it.",
    blockPrompt: STRUCTURE_BLOCK_PROMPT,
});
