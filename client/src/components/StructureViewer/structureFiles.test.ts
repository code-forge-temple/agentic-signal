/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type * as StructureFiles from './structureFiles';


const AF_API = 'https://alphafold.ebi.ac.uk/api/prediction/P01308';
const AF_FILE = 'https://alphafold.ebi.ac.uk/files/AF-P01308-F1-model_v6.cif';
const PDB_FILE = 'https://files.rcsb.org/download/4INS.cif';
const PDB_ENTRY = 'https://data.rcsb.org/rest/v1/core/entry/4INS';
const CID_SDF = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/2519/record/SDF?record_type=3d';
const CID_TITLE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/2519/property/Title/JSON';

const INSULIN_MODEL = [{cifUrl: AF_FILE, uniprotDescription: 'Insulin', organismScientificName: 'Homo sapiens'}];

type Answer = {status?: number; json?: unknown; text?: string} | Error;

/** Serves each address its answer, as a real response whose body streams in: a 404 for any other. */
function serve (answers: Record<string, Answer>) {
    const fetchMock = vi.fn(async (url: string) => {
        const answer = answers[url] ?? {status: 404};

        if (answer instanceof Error) throw answer;

        return new Response(answer.text ?? JSON.stringify(answer.json ?? null), {status: answer.status ?? 200});
    });

    vi.stubGlobal('fetch', fetchMock);

    return fetchMock;
}

// Each test gets the module afresh: it keeps every download for the session.
let files: typeof StructureFiles;

beforeEach(async () => {
    vi.resetModules();
    files = await import('./structureFiles');
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('loadStructure', () => {
    it('gets an AlphaFold DB model\'s file from the address its API gives, with the protein\'s name and species', async () => {
        const fetched = serve({[AF_API]: {json: INSULIN_MODEL}, [AF_FILE]: {text: 'data_AF-P01308-F1'}});

        expect(await files.loadStructure({source: 'alphafold', id: 'P01308'})).toEqual({
            state: 'loaded',
            file: {title: 'Insulin', organism: 'Homo sapiens', text: 'data_AF-P01308-F1', format: 'cif'},
        });
        expect(fetched.mock.calls.map(([url]) => url)).toEqual([AF_API, AF_FILE]);
    });

    it('gets a PDB entry\'s mmCIF file from RCSB, and its title', async () => {
        serve({[PDB_FILE]: {text: 'data_4INS'}, [PDB_ENTRY]: {json: {struct: {title: 'THE STRUCTURE OF 2ZN PIG INSULIN CRYSTALS'}}}});

        expect(await files.loadStructure({source: 'pdb', id: '4INS'})).toEqual({
            state: 'loaded',
            file: {title: 'THE STRUCTURE OF 2ZN PIG INSULIN CRYSTALS', text: 'data_4INS', format: 'cif'},
        });
    });

    it('gets a compound\'s 3D SDF from PubChem, and its title', async () => {
        serve({[CID_SDF]: {text: '2519\n  -OEChem-'}, [CID_TITLE]: {json: {PropertyTable: {Properties: [{CID: 2519, Title: 'Caffeine'}]}}}});

        expect(await files.loadStructure({source: 'pubchem', id: '2519'})).toEqual({
            state: 'loaded',
            file: {title: 'Caffeine', text: '2519\n  -OEChem-', format: 'sdf'},
        });
    });

    it('shows the structure without a name when the source\'s name can\'t be read', async () => {
        serve({[PDB_FILE]: {text: 'data_4INS'}, [PDB_ENTRY]: new TypeError('Failed to fetch')});

        expect(await files.loadStructure({source: 'pdb', id: '4INS'})).toEqual({state: 'loaded', file: {title: undefined, text: 'data_4INS', format: 'cif'}});
    });

    it.each([
        ['an AlphaFold DB model', {source: 'alphafold' as const, id: 'Q00000'}],
        ['a PDB entry', {source: 'pdb' as const, id: '9ZZZ'}],
        ['a compound\'s 3D model', {source: 'pubchem' as const, id: '56843331'}],
    ])('says the source has no such structure when it has no %s (a 404)', async (_, data) => {
        serve({});

        expect(await files.loadStructure(data)).toEqual({state: 'missing'});
    });

    it('says AlphaFold DB has no model when its API lists none', async () => {
        serve({[AF_API]: {json: []}});

        expect(await files.loadStructure({source: 'alphafold', id: 'P01308'})).toEqual({state: 'missing'});
    });

    it('says why a download failed', async () => {
        serve({[PDB_FILE]: {status: 503}});
        expect(await files.loadStructure({source: 'pdb', id: '4INS'})).toEqual({state: 'failed', reason: 'HTTP 503'});

        serve({[CID_SDF]: new TypeError('Failed to fetch')});
        expect(await files.loadStructure({source: 'pubchem', id: '2519'})).toEqual({state: 'failed', reason: 'Failed to fetch'});
    });

    it('stops downloading a file too large to draw here, as a large complex\'s is, and says so', async () => {
        serve({[PDB_FILE]: {text: 'x'.repeat(files.MAX_FILE_CHARS + 1)}, [PDB_ENTRY]: {json: {struct: {title: 'A RIBOSOME'}}}});

        expect(await files.loadStructure({source: 'pdb', id: '4INS'})).toEqual({state: 'tooLarge'});
    });

    it('follows an AlphaFold DB file address only on AlphaFold\'s own host', async () => {
        const fetched = serve({[AF_API]: {json: [{...INSULIN_MODEL[0], cifUrl: 'https://example.com/AF-P01308-F1-model_v6.cif'}]}});

        expect(await files.loadStructure({source: 'alphafold', id: 'P01308'})).toEqual({state: 'failed', reason: 'AlphaFold DB\'s file isn\'t on its own host'});
        expect(fetched).toHaveBeenCalledTimes(1);
    });

    it('downloads a structure once, for every card that shows it, and keeps it for one shown later', async () => {
        const fetched = serve({[AF_API]: {json: INSULIN_MODEL}, [AF_FILE]: {text: 'data_AF-P01308-F1'}});
        const data = {source: 'alphafold' as const, id: 'P01308'};

        expect(files.loadedStructure(data)).toBeUndefined();

        const [first, second] = await Promise.all([files.loadStructure(data), files.loadStructure(data)]);

        expect(second).toBe(first);
        expect(await files.loadStructure(data)).toBe(first);
        expect(files.loadedStructure(data)).toBe(first);
        expect(fetched).toHaveBeenCalledTimes(2);
    });

    it('asks again after a failed download, but not after a missing structure', async () => {
        const fetched = serve({[PDB_FILE]: {status: 503}});

        await files.loadStructure({source: 'pdb', id: '4INS'});
        await files.loadStructure({source: 'pdb', id: '9ZZZ'});
        await files.loadStructure({source: 'pdb', id: '4INS'});
        await files.loadStructure({source: 'pdb', id: '9ZZZ'});

        expect(fetched.mock.calls.filter(([url]) => url === PDB_FILE)).toHaveLength(2);
        expect(fetched.mock.calls.filter(([url]) => url.endsWith('9ZZZ.cif'))).toHaveLength(1);
    });

    it('lets the oldest files go past about 50 MB of text, keeping the newest', async () => {
        const big = 'x'.repeat(8_000_000);
        const fetched = serve(Object.fromEntries(['1AAA', '2AAA', '3AAA', '4AAA'].map(id => [`https://files.rcsb.org/download/${id}.cif`, {text: big}])));

        for (const id of ['1AAA', '2AAA', '3AAA', '4AAA']) await files.loadStructure({source: 'pdb', id});

        expect(files.loadedStructure({source: 'pdb', id: '1AAA'})).toBeUndefined();
        expect(files.loadedStructure({source: 'pdb', id: '2AAA'})?.state).toBe('loaded');
        expect(files.loadedStructure({source: 'pdb', id: '4AAA'})?.state).toBe('loaded');

        fetched.mockClear();
        await files.loadStructure({source: 'pdb', id: '1AAA'});
        expect(fetched.mock.calls.map(([url]) => url)).toContain('https://files.rcsb.org/download/1AAA.cif');
    });
});
