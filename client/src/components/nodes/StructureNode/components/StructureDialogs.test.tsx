/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, render, screen, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {StructureOutput} from './StructureDialogs';
import {StructureData} from '../../../StructureViewer/structureData';
import {StructureLoad} from '../../../StructureViewer/structureFiles';
import type {fake3Dmol} from '../../../StructureViewer/fake3Dmol.test-utils';


// 3Dmol.js needs WebGL, which jsdom hasn't: a stand-in records what each view is asked.
const threeDmol = vi.hoisted(() => ({viewers: [] as ReturnType<typeof fake3Dmol>['viewers']}));

vi.mock('3dmol', async () => {
    const {fake3Dmol: makeFake} = await import('../../../StructureViewer/fake3Dmol.test-utils');
    const fake = makeFake();

    threeDmol.viewers = fake.viewers;

    return {...fake.lib, default: fake.lib};
});

const loads = vi.hoisted(() => ({structure: vi.fn<(data: StructureData) => Promise<StructureLoad>>()}));

vi.mock('../../../StructureViewer/structureFiles', () => ({loadStructure: loads.structure, loadedStructure: () => undefined}));

// vitest runs without `globals`, so testing-library's automatic cleanup is never registered.
afterEach(() => {
    cleanup();
    loads.structure.mockReset();
});

const TITLE = 'Display 3D Structure';
const output = (open: boolean, structure: StructureData | null) =>
    <StructureOutput open={open} onClose={() => {}} title={TITLE} structure={structure} />;

describe('the Display 3D Structure node\'s output', () => {
    it('downloads the structure only once the dialog opens, then shows it large under the source\'s name', async () => {
        loads.structure.mockResolvedValue({state: 'loaded', file: {title: 'Insulin', text: 'data_4INS', format: 'cif'}});

        const {rerender} = render(output(false, {source: 'pdb', id: '4INS'}));

        expect(loads.structure).not.toHaveBeenCalled();

        rerender(output(true, {source: 'pdb', id: '4INS'}));

        expect(await screen.findByRole('dialog', {name: TITLE})).not.toBeNull();
        expect(loads.structure).toHaveBeenCalledWith({source: 'pdb', id: '4INS'});
        expect(await screen.findByText('Insulin')).not.toBeNull();
        expect(screen.getByRole('link', {name: 'RCSB PDB'}).getAttribute('href')).toBe('https://www.rcsb.org/structure/4INS');
        await waitFor(() => expect(threeDmol.viewers).toHaveLength(1));
    });

    it('says when the source has no such structure', async () => {
        loads.structure.mockResolvedValue({state: 'missing'});

        render(output(true, {source: 'pdb', id: '9ZZZ'}));

        expect(await screen.findByText('The PDB has no entry 9ZZZ.')).not.toBeNull();
    });

    it('says there\'s no data before valid input has come', () => {
        render(output(true, null));

        expect(screen.getByText('No data')).not.toBeNull();
        expect(loads.structure).not.toHaveBeenCalled();
    });
});
