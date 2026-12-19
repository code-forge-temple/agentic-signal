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

/** A structure card's data: where the structure is and its id there. `name` is only for the model: the card shows the source's. */
const StructureDataSchema = z.object({
    source: z.string().transform(source => source.trim().toLowerCase()).pipe(z.enum(SOURCES)),
    id: z.union([z.string(), z.number()]).transform(id => String(id).trim().toUpperCase()),
    name: z.string().nullish().transform(name => name?.trim() || undefined),
}).refine(({source, id}) => ID_FORMS[source].test(id));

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

/** What the model reads in place of the card's data: one line, never the file. */
export function structureForModel (data: StructureData): string {
    const {label} = STRUCTURE_SOURCES[data.source];
    const what = data.name ? `${data.name} (${label}, ${sourceId(data)})` : `${label} ${sourceId(data)}`;

    return `A 3D view of ${what} is drawn under your reply.`;
}
