/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {z} from "zod";


const SOURCES = ["alphafold", "pdb", "pubchem"] as const;

export type StructureSource = typeof SOURCES[number];

/** What an id looks like at each source. Only an id of this form goes into the addresses the card builds. */
const ID_FORMS: Record<StructureSource, RegExp> = {
    // A UniProt accession (uniprot.org/help/accession_numbers), without an isoform's "-2": AlphaFold DB has none.
    alphafold: /^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$/,
    pdb: /^[1-9][A-Z0-9]{3}$/,
    // A compound's CID: PubChem's run to about 200 million.
    pubchem: /^[1-9][0-9]{0,8}$/,
};

// The source of an id given without one: the forms don't overlap, but for a number of 4 digits, which the PDB's form
// allows too. A PDB ID holds letters, so a number is a CID.
const INFERRED_ORDER: StructureSource[] = ["alphafold", "pubchem", "pdb"];

const sourceOf = (id: string) => INFERRED_ORDER.find(source => ID_FORMS[source].test(id));

const WRONG_FORM = "This ID isn't in its source's form: a UniProt accession for alphafold (P01308), a 4-character PDB ID for pdb (4INS), a CID number for pubchem (2519).";
// eslint-disable-next-line max-len
const NO_FORM = "Without a source, the ID's form says where it is, and this ID has none of them: a UniProt accession for AlphaFold DB (P01308), a 4-character PDB ID (4INS), a CID number for PubChem (2519).";

const StructureFieldsSchema = z.object({
    // A preprocess, not a transform: the JSON Schema a model sees then lists the sources.
    source: z.preprocess(source => (typeof source === "string" ? source.trim().toLowerCase() : source), z.enum(SOURCES).nullish())
        // eslint-disable-next-line max-len
        .describe("alphafold for AlphaFold DB's predicted model, pdb for a measured structure in the PDB, pubchem for a small molecule's 3D model in PubChem. Optional: without it, the ID's form says which."),
    id: z.union([z.string(), z.number()]).transform(id => String(id).trim().toUpperCase())
        .describe("The structure's ID at its source: a UniProt accession for alphafold (P01308), a 4-character PDB ID for pdb (4INS), a compound's CID for pubchem (2519)."),
    name: z.string().nullish().transform(name => name?.trim() || undefined).optional()
        .describe("What to call it, optional: the viewer shows the name its source gives it."),
});

/**
 * A structure's data: where it is and its id there, or its id alone, whose form says where. A source given wins: an id
 * not in its form isn't moved to another source. `name` is only for the model: the viewer shows the source's. Always an
 * object: a bare number in a ```structure block would parse at every digit while the reply streams in, each a CID.
 */
export const StructureDataSchema = StructureFieldsSchema.transform(({source, ...data}, context) => {
    const found = source ?? sourceOf(data.id);

    if (found && ID_FORMS[found].test(data.id)) return {source: found, ...data};

    context.addIssue({code: z.ZodIssueCode.custom, path: ["id"], message: source ? WRONG_FORM : NO_FORM});

    return z.NEVER;
});

export type StructureData = z.infer<typeof StructureDataSchema>;

export function readStructure (data: unknown): StructureData | undefined {
    const parsed = StructureDataSchema.safeParse(data);

    return parsed.success ? parsed.data : undefined;
}

type SourceInfo = {
    label: string;
    /** What goes before an id: "CID " for PubChem's "CID 2519". */
    idPrefix: string;
    page: (id: string) => string;
    /** Its credit line's link text. */
    credit: string;
    /** The licence its data comes under, when it asks to be credited with it. */
    licence?: {name: string; url: string};
};

export const STRUCTURE_SOURCES: Record<StructureSource, SourceInfo> = {
    alphafold: {
        label: "AlphaFold DB",
        idPrefix: "",
        page: id => `https://alphafold.ebi.ac.uk/entry/${id}`,
        credit: "AlphaFold DB",
        licence: {name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/"},
    },
    pdb: {
        label: "PDB",
        idPrefix: "",
        page: id => `https://www.rcsb.org/structure/${id}`,
        credit: "RCSB PDB",
    },
    pubchem: {
        label: "PubChem",
        idPrefix: "CID ",
        page: id => `https://pubchem.ncbi.nlm.nih.gov/compound/${id}`,
        credit: "PubChem",
    },
};

/** "alphafold:P01308": one structure, whichever card shows it. */
export const structureKey = ({source, id}: StructureData): string => `${source}:${id}`;

/** "P01308", "CID 2519": an id as its source writes it. */
export const sourceId = ({source, id}: StructureData): string => STRUCTURE_SOURCES[source].idPrefix + id;
