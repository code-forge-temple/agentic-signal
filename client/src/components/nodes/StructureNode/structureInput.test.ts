/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {readStructureInput} from './structureInput';


describe('readStructureInput', () => {
    it('reads a structure, written as its source writes it', () => {
        expect(readStructureInput({source: ' PDB ', id: '4ins', name: ' Insulin '})).toEqual({structure: {source: 'pdb', id: '4INS', name: 'Insulin'}});
        expect(readStructureInput({source: 'pubchem', id: 2519})).toEqual({structure: {source: 'pubchem', id: '2519'}});
    });

    it('says why an ID isn\'t its source\'s, and sends the expected format and what came upstream', () => {
        const read = readStructureInput({source: 'pdb', id: 'P01308'});

        if (!('feedback' in read)) throw new Error(`read a structure: ${JSON.stringify(read)}`);

        expect(read.error).toContain('Structure data validation failed');
        expect(read.error).toContain('This ID isn\'t in its source\'s form: a UniProt accession for alphafold (P01308)');
        expect(read.feedback).toMatch(/^3D structure validation error: The data format is incorrect\. Expected format:\n\{/);
        expect(read.feedback).toMatch(/"enum": \[\s+"alphafold",\s+"pdb",\s+"pubchem"/);
        expect(read.feedback).toContain('Received:\n{\n    "source": "pdb",\n    "id": "P01308"\n}');
    });

    it('reads a structure from its ID alone, whose form says its source', () => {
        expect(readStructureInput({id: '4INS'})).toEqual({structure: {source: 'pdb', id: '4INS'}});
        expect(readStructureInput({source: null, id: '4INS'})).toEqual({structure: {source: 'pdb', id: '4INS'}});
        expect(readStructureInput('P01308')).toEqual({structure: {source: 'alphafold', id: 'P01308'}});
        expect(readStructureInput(' 4ins ')).toEqual({structure: {source: 'pdb', id: '4INS'}});
        expect(readStructureInput(2519)).toEqual({structure: {source: 'pubchem', id: '2519'}});
    });

    it('refuses JSON sent as text as not an object, rather than as an ID of no source\'s form', () => {
        const read = readStructureInput('{"source": "pdb", "id": "4INS"}');

        if (!('feedback' in read)) throw new Error(`read a structure: ${JSON.stringify(read)}`);

        expect(read.error).toContain('Expected object, received string');
        expect(read.error).not.toContain('Without a source');
    });

    it.each([['insulin'], [{id: 'INS'}], [{source: 'uniprot', id: 'P01308'}], [undefined]])('reads no structure from %j', (payload) => {
        expect(readStructureInput(payload)).toHaveProperty('feedback');
    });
});
