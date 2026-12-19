/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import jsonata from 'jsonata';
import compound from './builtin/compound.json';


const expression = (id: string) => compound.nodes.find(node => node.id === id)?.data.jsonataExpression ?? '';
const PROPERTIES_URL = expression('properties-url');
const DESCRIPTION_URL = expression('description-url');
const REPORT = expression('compound-report');

const urlOf = async (urlExpression: string, name: string) => ((await jsonata(urlExpression).evaluate({name})) as {url: string}).url;

const CAFFEINE = {
    CID: 2519, MolecularFormula: 'C8H10N4O2', MolecularWeight: '194.19', IUPACName: '1,3,7-trimethylpurine-2,6-dione',
    SMILES: 'CN1C=NC2=C1C(=O)N(C(=O)N2C)C', InChIKey: 'RYYVLZVUVIJVGH-UHFFFAOYSA-N', XLogP: -0.1, TPSA: 58.4, HBondDonorCount: 0, HBondAcceptorCount: 3,
    ConformerCount3D: 1,
};
const properties = (...matches: unknown[]) => ({PropertyTable: {Properties: matches}});
const descriptions = (...information: unknown[]) => ({InformationList: {Information: information}});
const DESCRIBED = descriptions(
    {CID: 2519, Title: 'Caffeine'},
    {CID: 2519, Description: 'Caffeine is listed by a <i>state</i> agency.', DescriptionSourceName: 'Agency'},
    {CID: 2519, Description: 'Caffeine is a trimethylxanthine.', DescriptionSourceName: 'ChEBI'},
    {CID: 2519, Description: 'A third description.', DescriptionSourceName: 'Other'},
);

// The Aggregator passes on the model's answer and both replies, in the order they arrived: both replies are null when
// PubChem knows no compound by the name (a 404). The result is the report and a structure card, or a line alone.
const resultOf = (...inputs: unknown[]) => jsonata(REPORT).evaluate(inputs) as Promise<unknown>;
const reportOf = async (...inputs: unknown[]) => {
    const result = await resultOf(...inputs);

    return (Array.isArray(result) ? result[0] : result) as string;
};
const ASKED = {name: 'caffeine'};

const DATA = 'Data: PubChem (US National Library of Medicine), pubchem.ncbi.nlm.nih.gov.';

describe('/compound lookups', () => {
    it('asks PubChem for the properties and the descriptions of the compound with this name', async () => {
        expect(await urlOf(PROPERTIES_URL, ' sodium chloride ')).toBe(
            // eslint-disable-next-line max-len
            'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/sodium%20chloride/property/MolecularFormula,MolecularWeight,IUPACName,SMILES,InChIKey,XLogP,HBondDonorCount,HBondAcceptorCount,TPSA,ConformerCount3D/JSON',
        );
        expect(await urlOf(DESCRIPTION_URL, 'caffeine')).toBe('https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/caffeine/description/JSON');
    });

    it('leaves out quotes the model copied, as PubChem knows no name in quotes', async () => {
        expect(await urlOf(PROPERTIES_URL, '"caffeine"')).toContain('/compound/name/caffeine/property/');
        expect(await urlOf(DESCRIPTION_URL, '"caffeine"')).toBe('https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/caffeine/description/JSON');
    });

    it.each(['', ' none ', '""'])('fails with an example when the model found no compound (%j)', async (name) => {
        const message = 'Name a chemical compound to look up, e.g. caffeine.';

        await expect(jsonata(PROPERTIES_URL).evaluate({name})).rejects.toMatchObject({message});
        await expect(jsonata(DESCRIPTION_URL).evaluate({name})).rejects.toMatchObject({message});
    });
});

describe('/compound report', () => {
    it('says what the compound is, ChEBI\'s description first, then gives its properties and where they come from', async () => {
        expect((await reportOf(ASKED, properties(CAFFEINE), DESCRIBED)).split('\n\n')).toEqual([
            '## Caffeine',
            'PubChem CID 2519 · [PubChem page](https://pubchem.ncbi.nlm.nih.gov/compound/2519)',
            'Caffeine is a trimethylxanthine. (ChEBI)',
            'Caffeine is listed by a state agency. (Agency)',
            [
                '| Property | Value |',
                '|---|---|',
                '| Formula | C8H10N4O2 |',
                '| Molecular weight | 194.19 g/mol |',
                '| Chemical name (IUPAC) | 1,3,7-trimethylpurine-2,6-dione |',
                '| SMILES | `CN1C=NC2=C1C(=O)N(C(=O)N2C)C` |',
                '| InChIKey | `RYYVLZVUVIJVGH-UHFFFAOYSA-N` |',
                '| XLogP (above 0: dissolves better in fat than in water) | -0.1 |',
                '| Hydrogen-bond donors / acceptors | 0 / 3 |',
                '| Polar surface area | 58.4 Å² |',
            ].join('\n'),
            DATA,
        ]);
    });

    it('reads the answer and the replies whichever arrived first', async () => {
        expect(await reportOf(DESCRIBED, properties(CAFFEINE), ASKED)).toBe(await reportOf(ASKED, properties(CAFFEINE), DESCRIBED));
    });

    it('says when several compounds go by the name, and leaves out the properties PubChem doesn\'t give', async () => {
        const salt = {CID: 5234, MolecularFormula: 'ClNa', MolecularWeight: '58.44', IUPACName: 'sodium chloride'};
        const parts = (await reportOf({name: 'salt'}, properties(salt, {CID: 1}), descriptions())).split('\n\n');

        expect(parts).toEqual([
            '## sodium chloride',
            'PubChem CID 5234 · [PubChem page](https://pubchem.ncbi.nlm.nih.gov/compound/5234) · 2 compounds go by this name; this is the first.',
            '| Property | Value |\n|---|---|\n| Formula | ClNa |\n| Molecular weight | 58.44 g/mol |\n| Chemical name (IUPAC) | sodium chloride |',
            DATA,
        ]);
    });

    it('cuts a long description at 700 characters and marks the cut', async () => {
        const long = descriptions({CID: 2519, Description: 'word '.repeat(200), DescriptionSourceName: 'ChEBI'});
        const description = (await reportOf(ASKED, properties(CAFFEINE), long)).split('\n\n')[2];

        expect(description).toBe(`${'word '.repeat(140)}… (ChEBI)`);
    });

    it('follows the report with a structure card for PubChem\'s 3D model, named as PubChem names the compound', async () => {
        expect(await resultOf(ASKED, properties(CAFFEINE), DESCRIBED)).toEqual([
            await reportOf(ASKED, properties(CAFFEINE), DESCRIBED),
            {card: 'structure', data: {source: 'pubchem', id: '2519', name: 'Caffeine'}},
        ]);
    });

    it('names the card by the compound\'s chemical name when PubChem gives it no title', async () => {
        const salt = {CID: 5234, MolecularFormula: 'ClNa', MolecularWeight: '58.44', IUPACName: 'sodium chloride', ConformerCount3D: 1};
        const result = await resultOf({name: 'salt'}, properties(salt), descriptions());

        expect(Array.isArray(result) && result[1]).toEqual({card: 'structure', data: {source: 'pubchem', id: '5234', name: 'sodium chloride'}});
    });

    it.each([0, undefined])('returns the report alone when PubChem has no 3D model of the compound, as of a large molecule (%j conformers)', async (conformers) => {
        const peptide = {CID: 56843331, MolecularFormula: 'C187H291N45O59', IUPACName: 'semaglutide', ConformerCount3D: conformers};
        const result = await resultOf({name: 'semaglutide'}, properties(peptide), descriptions());

        expect(typeof result).toBe('string');
        expect(result).toContain('PubChem CID 56843331');
    });

    it('returns only the line saying so, with no card, when PubChem knows no compound by the name', async () => {
        expect(await resultOf({name: 'caffiene'}, null, null)).toBe('PubChem knows no compound named `caffiene`: check the spelling, or try another name or its CAS number.');
    });

    it.each([' caffiene ', '"caffiene"'])('names what was searched, without quotes, when PubChem knows no compound by that name (%j)', async (name) => {
        expect(await reportOf({name}, null, null)).toBe('PubChem knows no compound named `caffiene`: check the spelling, or try another name or its CAS number.');
    });
});
