/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import jsonata from 'jsonata';
import protein from './builtin/protein.json';


const expression = (id: string) => protein.nodes.find(node => node.id === id)?.data.jsonataExpression ?? '';
const SEARCH_URL = expression('protein-url');
const REPORT = expression('protein-report');

type Request = {url: string; dataType: string; search: {term: string; organism: string}};

const requestFor = (gene: string, organism = '') => jsonata(SEARCH_URL).evaluate({gene, organism}) as Promise<Request>;
const paramsFor = async (gene: string, organism = '') => Object.fromEntries(new URL((await requestFor(gene, organism)).url).searchParams);

type Organism = {scientificName: string; commonName?: string};

type CrossReference = {database: string; id: string; properties?: {key: string; value: string}[]};

type Entry = {id: string; name: string; gene?: string; synonyms?: string[]; comments?: unknown[]; refs?: (string | CrossReference)[]; organism?: Organism};

// An entry as UniProt returns it for the fields the search asks for.
const HUMAN = {scientificName: 'Homo sapiens', commonName: 'Human'};
const entry = ({id, name, gene, synonyms = [], comments = [], refs = [], organism = HUMAN}: Entry) => ({
    primaryAccession: id,
    proteinDescription: {recommendedName: {fullName: {value: name}}},
    ...(gene ? {genes: [{geneName: {value: gene}, synonyms: synonyms.map(value => ({value}))}]} : {}),
    organism,
    sequence: {length: 393},
    comments,
    uniProtKBCrossReferences: refs.map(ref => (typeof ref === 'string' ? {database: ref, id: 'x'} : ref)),
});
// A measured structure as UniProt lists it: "2.50 A", or "-" for NMR.
const pdb = (id: string, method: string, resolution: string): CrossReference =>
    ({database: 'PDB', id, properties: [{key: 'Method', value: method}, {key: 'Resolution', value: resolution}, {key: 'Chains', value: 'A=1-393'}]});
const searched = (term: string, organism = ''): Request => ({url: 'https://rest.uniprot.org/uniprotkb/search', dataType: 'json', search: {term, organism}});

// The Aggregator passes on the request and UniProt's reply, in the order they arrived. The result is the report, or the
// report and a structure card.
const resultOf = (...inputs: unknown[]) => jsonata(REPORT).evaluate(inputs) as Promise<unknown>;
const textOf = (result: unknown) => (Array.isArray(result) ? result[0] : result) as string;
const reportOf = async (...inputs: unknown[]) => textOf(await resultOf(...inputs));
const reportFor = (term: string, results: unknown[]) => reportOf(searched(term), {results});
const cardFor = async (term: string, results: unknown[]) => {
    const result = await resultOf(searched(term), {results});

    return Array.isArray(result) ? result[1] : undefined;
};

const disease = (name: string, acronym?: string) => ({commentType: 'DISEASE', disease: {diseaseId: name, acronym, description: `${name} (PubMed:1).`}});
const P53 = entry({
    id: 'P04637', name: 'Cellular tumor antigen p53', gene: 'TP53', synonyms: ['P53'], refs: ['AlphaFoldDB', 'PDB', 'PDB'],
    comments: [
        {commentType: 'FUNCTION', texts: [{value: 'Acts as a tumor suppressor (PubMed:123, PubMed:456). Induces apoptosis (By similarity).'}]},
        {commentType: 'SUBCELLULAR LOCATION', subcellularLocations: [{location: {value: 'Cytoplasm'}}, {location: {value: 'Nucleus, PML body'}}, {location: {value: 'Cytoplasm'}}]},
        disease('Li-Fraumeni syndrome', 'LFS'),
        {commentType: 'DISEASE', note: {texts: [{value: 'Mutated in about 60% of cancers.'}]}},
    ],
});
const TARGET_GENE = entry({id: 'Q9Y2B4', name: 'TP53-target gene 5 protein', gene: 'TP53TG5'});

describe('/protein search', () => {
    it('searches reviewed human entries for the gene symbol or protein name, asking only for the fields the report shows', async () => {
        expect(await paramsFor(' TP53 ')).toEqual({
            format: 'json',
            size: '5',
            query: '(gene_exact:"TP53" OR protein_name:"TP53") AND reviewed:true AND organism_id:9606',
            fields: 'accession,protein_name,gene_names,organism_name,length,cc_function,cc_subcellular_location,cc_disease,xref_alphafolddb,xref_pdb',
        });
    });

    it('searches another species when the input names one, and keeps quotes out of the query', async () => {
        expect((await paramsFor('Trp"53', 'mouse')).query).toBe('(gene_exact:"Trp53" OR protein_name:"Trp53") AND reviewed:true AND organism_name:"mouse"');
    });

    it('passes the search on, so the report can pick the entry and say what was searched', async () => {
        expect((await requestFor('TP53', ' mouse ')).search).toEqual({term: 'TP53', organism: 'mouse'});
    });

    it('passes it on without the quotes a model may copy from the question, so the report finds the names', async () => {
        expect((await requestFor('"TP53"', '"Mus musculus"')).search).toEqual({term: 'TP53', organism: 'Mus musculus'});
    });

    it.each(['', ' none '])('fails with an example when the model found no gene or protein (%j)', async (gene) => {
        await expect(requestFor(gene)).rejects.toMatchObject({message: 'Name a gene or protein to look up, e.g. TP53.'});
    });
});

describe('/protein report', () => {
    it('shows the entry whose gene symbol was asked for, ahead of UniProt\'s order, with its function, places, diseases and structures', async () => {
        expect((await reportFor('tp53', [TARGET_GENE, P53])).split('\n\n')).toEqual([
            '## Cellular tumor antigen p53 (TP53)',
            'Homo sapiens (Human) · 393 amino acids · [UniProt P04637](https://www.uniprot.org/uniprotkb/P04637/entry)',
            '### Function',
            'Acts as a tumor suppressor. Induces apoptosis.',
            '### Where in the cell',
            'Cytoplasm; Nucleus, PML body',
            '### Linked diseases',
            '- **Li-Fraumeni syndrome (LFS)**: Li-Fraumeni syndrome.',
            '### 3D structure',
            // eslint-disable-next-line max-len
            '[Predicted structure in AlphaFold DB](https://alphafold.ebi.ac.uk/entry/P04637) · [2 measured structures in the PDB](https://www.ebi.ac.uk/pdbe/pdbe-kb/proteins/P04637)',
            'Data: UniProt (CC BY 4.0), uniprot.org, with structures from AlphaFold DB and the PDB.',
        ]);
    });

    it('finds the gene by another of its names', async () => {
        expect((await reportFor('p53', [TARGET_GENE, P53])).split('\n\n')[0]).toBe('## Cellular tumor antigen p53 (TP53)');
    });

    it('reads the request and the reply whichever arrived first', async () => {
        expect(await reportOf({results: [P53]}, searched('TP53'))).toBe(await reportFor('TP53', [P53]));
    });

    it('shows UniProt\'s best match when no gene has the name, says so, and names the other matches', async () => {
        const insulin = entry({id: 'P01308', name: 'Insulin', gene: 'INS'});
        const receptor = entry({id: 'P06213', name: 'Insulin receptor', gene: 'INSR'});
        const parts = (await reportFor('insulin', [insulin, receptor])).split('\n\n');

        expect(parts[0]).toBe('## Insulin (INS)');
        expect(parts[2]).toBe('No gene in human goes by `insulin`: this is UniProt\'s closest match by name.');
        expect(parts).toContain('Other matches: [Insulin receptor (INSR)](https://www.uniprot.org/uniprotkb/P06213/entry)');
    });

    it('lists the first 10 diseases and says how many more there are', async () => {
        const many = entry({id: 'P1', name: 'Many', gene: 'MANY', comments: Array.from({length: 12}, (_, n) => disease(`Disease ${n + 1}`))});
        const diseases = (await reportFor('MANY', [many])).split('\n\n')[3].split('\n');

        expect(diseases).toHaveLength(11);
        expect(diseases[0]).toBe('- **Disease 1**: Disease 1.');
        expect(diseases[10]).toBe('- and 2 more on UniProt');
    });

    it('says so when neither AlphaFold DB nor the PDB has a structure, and leaves out what the entry lacks', async () => {
        expect((await reportFor('BARE', [entry({id: 'P2', name: 'Bare', gene: 'BARE'})])).split('\n\n').slice(2, 4)).toEqual([
            '### 3D structure',
            'Neither AlphaFold DB nor the PDB has a structure of it.',
        ]);
    });

    describe('with a species named', () => {
        const BAT = entry({id: 'P11758', name: 'Hemoglobin subunit beta', gene: 'HBB', organism: {scientificName: 'Myotis velifer', commonName: 'Mouse-eared bat'}});
        const CRESS = entry({id: 'P42792', name: 'Cytochrome b', gene: 'MT-CYB', organism: {scientificName: 'Arabidopsis thaliana', commonName: 'Mouse-ear cress'}});
        const MOUSE = entry({id: 'P02088', name: 'Hemoglobin subunit beta-1', gene: 'Hbb-b1', organism: {scientificName: 'Mus musculus', commonName: 'Mouse'}});

        it.each(['Mus musculus', 'mouse'])('shows only entries of that species, which UniProt\'s name search also finds others for (%j)', async (organism) => {
            const report = await reportOf(searched('HBB', organism), {results: [BAT, CRESS, MOUSE]});

            expect(report.split('\n\n')[0]).toBe('## Hemoglobin subunit beta-1 (Hbb-b1)');
            expect(report).toContain(`No gene in ${organism} goes by \`HBB\`: this is UniProt's closest match by name.`);
            expect(report).not.toContain('Mouse-eared bat');
            expect(report).not.toContain('Mouse-ear cress');
        });

        it('says there\'s no entry when only other species matched', async () => {
            expect(await reportOf(searched('HBB', 'Mus musculus'), {results: [BAT, CRESS]})).toBe('UniProt has no reviewed entry for `HBB` in Mus musculus.');
        });
    });

    describe('structure card', () => {
        const structure = (source: string, id: string, name: string) => ({card: 'structure', data: {source, id, name}});
        const MEASURED = [pdb('2XYZ', 'X-ray', '2.50 A'), pdb('1NMR', 'NMR', '-'), pdb('3ABC', 'X-ray', '1.80 A'), pdb('4EMX', 'EM', '3.10 A')];

        it('follows the report with AlphaFold DB\'s model when UniProt lists one, named as UniProt names the protein', async () => {
            const result = await resultOf(searched('TP53'), {results: [P53]});

            expect(result).toEqual([await reportFor('TP53', [P53]), structure('alphafold', 'P04637', 'Cellular tumor antigen p53')]);
        });

        it('shows the measured structure with the best resolution when AlphaFold DB has no model', async () => {
            expect(await cardFor('BARE', [entry({id: 'P2', name: 'Bare', gene: 'BARE', refs: MEASURED})])).toEqual(structure('pdb', '3ABC', 'Bare'));
        });

        it('shows an NMR structure, which has no resolution, when it\'s the only one', async () => {
            expect(await cardFor('BARE', [entry({id: 'P2', name: 'Bare', gene: 'BARE', refs: [pdb('1NMR', 'NMR', '-')]})])).toEqual(structure('pdb', '1NMR', 'Bare'));
        });

        it('puts NMR structures after those with a resolution', async () => {
            const refs = [pdb('1NMR', 'NMR', '-'), pdb('4EMX', 'EM', '3.10 A')];

            expect(await cardFor('BARE', [entry({id: 'P2', name: 'Bare', gene: 'BARE', refs})])).toEqual(structure('pdb', '4EMX', 'Bare'));
        });

        it('returns the report alone when there\'s no structure to show', async () => {
            const bare = entry({id: 'P2', name: 'Bare', gene: 'BARE'});

            expect(await resultOf(searched('BARE'), {results: [bare]})).toBe(await reportFor('BARE', [bare]));
            expect(await resultOf(searched('zzqx'), {results: []})).toBe('UniProt has no reviewed entry for `zzqx` in human.');
        });
    });

    it('says so when UniProt has no entry, naming the species searched', async () => {
        expect(await reportFor('zzqx', [])).toBe('UniProt has no reviewed entry for `zzqx` in human.');
        expect(await reportOf(searched('zzqx', 'mouse'), {results: []})).toBe('UniProt has no reviewed entry for `zzqx` in mouse.');
    });
});
