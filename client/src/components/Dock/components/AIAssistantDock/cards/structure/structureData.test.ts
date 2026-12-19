/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {readStructure, sourceId, structureForModel, structureKey} from './structureData';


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
        [{source: 'pdb'}],
        ['4INS'],
    ])('reads no structure from an id its source doesn\'t use, or no id (%j)', (data) => {
        expect(readStructure(data)).toBeUndefined();
    });
});

describe('what the model reads', () => {
    it('is one line naming the structure, its source and its id', () => {
        expect(structureForModel({source: 'alphafold', id: 'P01308', name: 'Insulin'})).toBe('A 3D view of Insulin (AlphaFold DB, P01308) is drawn under your reply.');
        expect(structureForModel({source: 'pdb', id: '4INS', name: 'Insulin'})).toBe('A 3D view of Insulin (PDB, 4INS) is drawn under your reply.');
        expect(structureForModel({source: 'pubchem', id: '2519', name: 'Caffeine'})).toBe('A 3D view of Caffeine (PubChem, CID 2519) is drawn under your reply.');
    });

    it('names the source and id alone when the data has no name', () => {
        expect(structureForModel({source: 'pubchem', id: '2519'})).toBe('A 3D view of PubChem CID 2519 is drawn under your reply.');
    });
});

describe('a structure\'s names', () => {
    it('keys it by its source and id, and writes the id as its source does', () => {
        expect(structureKey({source: 'pdb', id: '4INS'})).toBe('pdb:4INS');
        expect(sourceId({source: 'pubchem', id: '2519'})).toBe('CID 2519');
        expect(sourceId({source: 'alphafold', id: 'P01308'})).toBe('P01308');
    });
});
