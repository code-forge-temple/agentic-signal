/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {z} from "zod";
import {errorMessage} from "@shared/utils";
import {StructureData, StructureSource, structureKey} from "./structureData";


/** A structure's file, with the name its source gives it. */
export type StructureFile = {
    /** "Insulin", "THE STRUCTURE OF 2ZN PIG INSULIN CRYSTALS…", "Caffeine"; none when the source's name couldn't be read. */
    title?: string;
    /** The species, for an AlphaFold DB model. */
    organism?: string;
    text: string;
    format: "cif" | "sdf";
};

/** What a download came to: the file, none at the source (a 404), one too large to draw here, or a failure and why. */
export type StructureLoad =
    | {state: "loaded"; file: StructureFile}
    | {state: "missing"}
    | {state: "tooLarge"}
    | {state: "failed"; reason: string};

class NotFound extends Error {}

class TooLarge extends Error {}

// The most of a file a card downloads: 3Dmol.js reads it on the page's own thread, and a large complex's tens of MB
// (a ribosome) would stall the app. A protein's AlphaFold model or a typical PDB entry is well under it.
export const MAX_FILE_CHARS = 15_000_000;

async function fetchOk (url: string): Promise<Response> {
    const response = await fetch(url);

    if (response.status === 404) throw new NotFound(url);

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    return response;
}

/** A file's text, read as it comes in, and given up past `MAX_FILE_CHARS`. */
async function fetchText (url: string): Promise<string> {
    const response = await fetchOk(url);
    const reader = response.body?.getReader();

    if (!reader) return withinLimit(await response.text());

    const decoder = new TextDecoder();
    let text = "";

    for (let part = await reader.read(); !part.done; part = await reader.read()) {
        text = withinLimit(text + decoder.decode(part.value, {stream: true}), () => void reader.cancel());
    }

    return text + decoder.decode();
}

function withinLimit (text: string, stop?: () => void): string {
    if (text.length <= MAX_FILE_CHARS) return text;

    stop?.();

    throw new TooLarge();
}

const fetchJson = async (url: string): Promise<unknown> => (await fetchOk(url)).json();

/** A name, if the source gives one: the structure shows without it. */
const nameFrom = <T>(url: string, schema: z.ZodType<T>, pick: (body: T) => string | undefined) =>
    fetchJson(url).then(body => {
        const parsed = schema.safeParse(body);

        return parsed.success ? pick(parsed.data) : undefined;
    }, () => undefined);

const AlphaFoldModelsSchema = z.array(z.object({
    cifUrl: z.string(),
    uniprotDescription: z.string().optional(),
    organismScientificName: z.string().optional(),
}));

// The model file's address comes in AlphaFold's answer: it's followed only on AlphaFold's own host.
const ALPHAFOLD_FILES = "https://alphafold.ebi.ac.uk/";

async function alphaFoldFile (id: string): Promise<StructureFile> {
    const models = AlphaFoldModelsSchema.safeParse(await fetchJson(`https://alphafold.ebi.ac.uk/api/prediction/${id}`));

    if (!models.success) throw new Error("AlphaFold DB's answer isn't in the form expected");

    const [model] = models.data;

    if (!model) throw new NotFound(id);

    if (!model.cifUrl.startsWith(ALPHAFOLD_FILES)) throw new Error("AlphaFold DB's file isn't on its own host");

    return {title: model.uniprotDescription, organism: model.organismScientificName, text: await fetchText(model.cifUrl), format: "cif"};
}

const PdbEntrySchema = z.object({struct: z.object({title: z.string()})});

async function pdbFile (id: string): Promise<StructureFile> {
    const [text, title] = await Promise.all([
        fetchText(`https://files.rcsb.org/download/${id}.cif`),
        nameFrom(`https://data.rcsb.org/rest/v1/core/entry/${id}`, PdbEntrySchema, entry => entry.struct.title),
    ]);

    return {title, text, format: "cif"};
}

const PubChemTitleSchema = z.object({PropertyTable: z.object({Properties: z.array(z.object({Title: z.string()}))})});

async function pubChemFile (id: string): Promise<StructureFile> {
    const pug = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${id}`;
    const [text, title] = await Promise.all([
        fetchText(`${pug}/record/SDF?record_type=3d`),
        nameFrom(`${pug}/property/Title/JSON`, PubChemTitleSchema, table => table.PropertyTable.Properties[0]?.Title),
    ]);

    return {title, text, format: "sdf"};
}

const FILE_OF: Record<StructureSource, (id: string) => Promise<StructureFile>> = {alphafold: alphaFoldFile, pdb: pdbFile, pubchem: pubChemFile};

async function download ({source, id}: StructureData): Promise<StructureLoad> {
    try {
        return {state: "loaded", file: await FILE_OF[source](id)};
    } catch (error) {
        if (error instanceof NotFound) return {state: "missing"};

        return error instanceof TooLarge ? {state: "tooLarge"} : {state: "failed", reason: errorMessage(error)};
    }
}

// Files kept for the next card that shows them: a rewind's, a redraw's, or one scrolled back into view. Up to about
// 50 MB of text (UTF-16), the oldest going first; a big PDB entry is a few MB, an AlphaFold model or a compound far less.
const MAX_KEPT_CHARS = 25_000_000;
const downloads = new Map<string, Promise<StructureLoad>>();
const settled = new Map<string, StructureLoad>();

const keptChars = () => [...settled.values()].reduce((sum, load) => sum + (load.state === "loaded" ? load.file.text.length : 0), 0);

function keep (key: string, load: StructureLoad) {
    // A failed download is tried again by the next card that asks.
    if (load.state === "failed") {
        downloads.delete(key);

        return;
    }

    settled.set(key, load);

    for (const oldest of settled.keys()) {
        if (oldest === key || keptChars() <= MAX_KEPT_CHARS) break;

        settled.delete(oldest);
        downloads.delete(oldest);
    }
}

/** A structure's download once it has come: no waiting for one in memory. Undefined while none has. */
export const loadedStructure = (data: StructureData): StructureLoad | undefined => settled.get(structureKey(data));

/** Downloads a structure's file and name once, and keeps them: cards that show it again share the download. Never rejects. */
export function loadStructure (data: StructureData): Promise<StructureLoad> {
    const key = structureKey(data);
    const known = downloads.get(key);

    if (known) return known;

    const load = download(data).then((result) => {
        keep(key, result);

        return result;
    });

    downloads.set(key, load);

    return load;
}
