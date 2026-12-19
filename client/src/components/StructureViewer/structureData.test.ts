/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {readStructure, sourceId, StructureDataSchema, structureKey} from './structureData';


describe('readStructure', () => {
    it.each([
        ['alphafold', 'P01308'],
        ['alphafold', 'A0A023GPI8'],
        ['pdb', '4INS'],
        ['pubchem', '2519'],
    ])('reads a %s id in its source\'s form (%s)', (source, id) => {
        expect(readStructure({source, id, name: 'Insulin'})).toEqual({source, id, name: 'Insulin'});
    });

    it('takes a source in any case, an id in lower case, a CID as a number, and no name', () => {
        expect(readStructure({source: ' AlphaFold ', id: 'p01308'})).toEqual({source: 'alphafold', id: 'P01308'});
        expect(readStructure({source: 'PDB', id: '4ins', name: null})).toEqual({source: 'pdb', id: '4INS'});
        expect(readStructure({source: 'pubchem', id: 2519, name: ' '})).toEqual({source: 'pubchem', id: '2519'});
    });

    it.each([
        [{source: 'alphafold', id: 'AF-P01308-F1'}],
        [{source: 'alphafold', id: 'P01308-2'}],
        [{source: 'alphafold', id: 'INS'}],
        [{source: 'pdb', id: '4INSA'}],
        [{source: 'pdb', id: '0ABC'}],
        [{source: 'pubchem', id: 'caffeine'}],
        [{source: 'pubchem', id: '02519'}],
        [{source: 'pubchem', id: '1234567890'}],
        [{source: 'pubchem', id: '../../evil'}],
        [{source: 'uniprot', id: 'P01308'}],
        [{source: 'pdb', id: 'P01308'}],
        [{source: 'pdb'}],
        [{id: 'INS'}],
        [{id: 'AF-P01308-F1'}],
        ['insulin'],
    ])('reads no structure from an id its source doesn\'t use, or no id (%j)', (data) => {
        expect(readStructure(data)).toBeUndefined();
    });
});

describe('a structure without a source', () => {
    it.each([
        [{id: 'p01308'}, 'alphafold', 'P01308'],
        [{id: 'A0A023GPI8'}, 'alphafold', 'A0A023GPI8'],
        [{id: '4ins', name: 'Insulin'}, 'pdb', '4INS'],
        [{id: 2519}, 'pubchem', '2519'],
        [{source: null, id: '4INS'}, 'pdb', '4INS'],
    ])('is found from its id\'s form (%j)', (data, source, id) => {
        expect(readStructure(data)).toMatchObject({source, id});
    });

    it.each([[2519], ['2519'], ['P01308']])('is never an id alone, which a streaming ```structure block would give at every digit (%j)', (data) => {
        expect(readStructure(data)).toBeUndefined();
    });

    it('takes a number for a CID, though the PDB\'s form allows one of 4 digits: a PDB ID holds letters', () => {
        expect(readStructure({id: '1234'})).toEqual({source: 'pubchem', id: '1234'});
        expect(readStructure({source: 'pdb', id: '1234'})).toEqual({source: 'pdb', id: '1234'});
    });

    it('says which forms there are when its id has none, and keeps a source given when the id isn\'t in its form', () => {
        const message = (data: unknown) => StructureDataSchema.safeParse(data).error?.errors[0].message;

        // eslint-disable-next-line max-len
        expect(message({id: 'INS'})).toBe('Without a source, the ID\'s form says where it is, and this ID has none of them: a UniProt accession for AlphaFold DB (P01308), a 4-character PDB ID (4INS), a CID number for PubChem (2519).');
        expect(message({source: 'pdb', id: 'P01308'})).toMatch(/^This ID isn't in its source's form: /);
    });
});

describe('a structure\'s names', () => {
    it('keys it by its source and id, and writes the id as its source does', () => {
        expect(structureKey({source: 'pdb', id: '4INS'})).toBe('pdb:4INS');
        expect(sourceId({source: 'pubchem', id: '2519'})).toBe('CID 2519');
        expect(sourceId({source: 'alphafold', id: 'P01308'})).toBe('P01308');
    });
});
