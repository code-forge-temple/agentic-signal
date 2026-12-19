/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {describe, expect, it} from 'vitest';
import type {AtomSpec} from '3dmol';
import {fake3Dmol} from './fake3Dmol.test-utils';
import {createStructureView} from './structureView';
import {confidenceColor} from './structureStyle';
import {StructureFile} from './structureFiles';


type Lib = Parameters<typeof createStructureView>[0];

const CIF: StructureFile = {title: 'Insulin', text: 'data_AF-P01308-F1', format: 'cif'};

type Drawing = {source?: 'alphafold' | 'pdb' | 'pubchem'; view?: number[]; ownsContext?: boolean; bound?: AtomSpec[]};

function draw ({source = 'alphafold', view, ownsContext = false, bound}: Drawing = {}) {
    const {lib, viewers} = fake3Dmol({ownsContext, bound});
    const container = document.createElement('div');
    const shown = createStructureView(lib as unknown as Lib, container, {file: CIF, source, view});

    return {shown, viewer: viewers[0], container};
}

const wheelOn = (element: HTMLElement, ctrlKey = false) => element.dispatchEvent(new WheelEvent('wheel', {bubbles: true, deltaY: 100, ctrlKey}));

describe('a structure view', () => {
    it('draws a PDB entry\'s lone ions as balls, each a bound molecule of one atom, though 3Dmol bonds it to a water', () => {
        const zinc = {chain: 'B', resi: 101, resn: 'ZN', index: 5, bonds: [9]};
        const glycerol = [0, 1, 2].map(atom => ({chain: 'A', resi: 200, resn: 'GOL', index: 6 + atom}));
        const pdb = draw({source: 'pdb', bound: [zinc, ...glycerol]}).viewer;

        expect(pdb.setStyle).toHaveBeenLastCalledWith({index: [5]}, {sphere: {radius: 1, colorscheme: 'Jmol'}});
        expect(draw({source: 'pdb', bound: glycerol}).viewer.setStyle).toHaveBeenCalledTimes(1);
    });

    it('draws the file in its container on the stage\'s colour, the whole structure in view', () => {
        const {viewer, container} = draw();

        expect(viewer.container).toBe(container);
        expect(viewer.config).toEqual({backgroundColor: '#0b2436', backgroundAlpha: 1, antialias: true, autoDestroy: false});
        expect(viewer.addModel).toHaveBeenCalledWith('data_AF-P01308-F1', 'cif');
        expect(viewer.zoomTo).toHaveBeenCalled();
        expect(viewer.render).toHaveBeenCalled();
    });

    it('starts from the angle and zoom it was given', () => {
        const {viewer} = draw({view: [1, 2, 3, 4, 5, 6, 7, 8]});

        expect(viewer.setView).toHaveBeenCalledWith([1, 2, 3, 4, 5, 6, 7, 8]);
        expect(viewer.zoomTo).not.toHaveBeenCalled();
    });

    it('colours an AlphaFold model by confidence, a PDB entry by chain with bound molecules as sticks, a compound as ball and stick', () => {
        expect(draw().viewer.setStyle).toHaveBeenCalledWith({}, {cartoon: {colorfunc: confidenceColor}});

        const pdb = draw({source: 'pdb'}).viewer;

        expect(pdb.setStyle).toHaveBeenCalledWith({}, {cartoon: {colorscheme: 'chain'}});
        expect(pdb.addStyle).toHaveBeenCalledWith({hetflag: true, not: {resn: ['HOH', 'WAT', 'DOD']}}, {stick: {radius: 0.2}});
        expect(draw({source: 'pubchem'}).viewer.setStyle).toHaveBeenCalledWith({}, {stick: {radius: 0.14}, sphere: {scale: 0.25}});
    });

    it.each([
        [95, '#0053d6'],
        [90, '#65cbf3'],
        [70.5, '#65cbf3'],
        [60, '#ffdb13'],
        [50, '#ff7d45'],
        [12, '#ff7d45'],
    ])('colours a residue of pLDDT %d as AlphaFold DB\'s band does (%s)', (b, color) => {
        expect(confidenceColor({b} as AtomSpec)).toBe(color);
    });

    it('leaves every wheel over the view to 3Dmol, which zooms, with Ctrl or without', () => {
        const {viewer} = draw();

        wheelOn(viewer.canvas);
        wheelOn(viewer.canvas, true);

        expect(viewer.wheel).toHaveBeenCalledTimes(2);
    });

    it('zooms by a factor, with a short animation', () => {
        const {shown, viewer} = draw();

        shown.zoom(1.25);
        expect(viewer.zoom).toHaveBeenCalledWith(1.25, 150);
    });

    it('frees the viewer when suspended, leaving its last frame and its angle', () => {
        const {shown, viewer, container} = draw({view: [1, 2, 3, 4, 5, 6, 7, 8]});

        expect(shown.suspend()).toEqual({still: 'data:image/png;base64,still-0', view: [1, 2, 3, 4, 5, 6, 7, 8]});
        expect(viewer.destroy).toHaveBeenCalledOnce();
        expect(container.querySelector('canvas')).toBeNull();
    });

    it('loses a WebGL context only when the view has its own: Chrome\'s shared one would blank every other view', () => {
        const shared = draw();
        const own = draw({ownsContext: true});

        shared.shown.suspend();
        own.shown.suspend();

        expect(shared.viewer.loseContext).not.toHaveBeenCalled();
        expect(own.viewer.loseContext).toHaveBeenCalledOnce();
    });

    it('refuses a file with no atoms in it, and frees the viewer it made', () => {
        const {lib, viewers} = fake3Dmol({atoms: 0});

        expect(() => createStructureView(lib as unknown as Lib, document.createElement('div'), {file: CIF, source: 'pdb'}))
            .toThrow('The file holds no atoms to draw.');
        expect(viewers[0].destroy).toHaveBeenCalledOnce();
    });
});
