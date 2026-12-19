/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {StructureCard} from './StructureCard';
import {StructureData} from '../../../../../StructureViewer/structureData';
import {StructureFile, StructureLoad} from '../../../../../StructureViewer/structureFiles';
import type {fake3Dmol} from '../../../../../StructureViewer/fake3Dmol.test-utils';
import {MAX_LIVE_VIEWS} from './liveViews';


// 3Dmol.js needs WebGL, which jsdom hasn't: a stand-in records what each view is asked.
const threeDmol = vi.hoisted(() => ({viewers: [] as ReturnType<typeof fake3Dmol>['viewers'], lib: undefined as ReturnType<typeof fake3Dmol>['lib'] | undefined}));

vi.mock('3dmol', async () => {
    const {fake3Dmol: makeFake} = await import('../../../../../StructureViewer/fake3Dmol.test-utils');
    const fake = makeFake();

    threeDmol.viewers = fake.viewers;
    threeDmol.lib = fake.lib;

    return {...fake.lib, default: fake.lib};
});

// Each structure's download, as a test sets it: none set is one still on its way.
const downloads = vi.hoisted(() => new Map<string, StructureLoad>());

vi.mock('../../../../../StructureViewer/structureFiles', () => ({
    loadStructure: ({source, id}: StructureData) => {
        const load = downloads.get(`${source}:${id}`);

        return load ? Promise.resolve(load) : new Promise(() => {});
    },
    loadedStructure: () => undefined,
}));

// What's on screen, as a test scrolls it.
const watched = new Map<Element, (entries: Partial<IntersectionObserverEntry>[]) => void>();

class FakeIntersectionObserver {
    private readonly report: (entries: Partial<IntersectionObserverEntry>[]) => void;

    constructor (report: (entries: Partial<IntersectionObserverEntry>[]) => void) {
        this.report = report;
    }

    observe (element: Element) {
        watched.set(element, this.report);
    }

    disconnect () {
        for (const [element, report] of watched) if (report === this.report) watched.delete(element);
    }
}

// The stages of views, not the stand-in a card shows while it downloads.
const stages = () => [...document.querySelectorAll('.structure-card-stage:not(.structure-card-waiting)')];
const scroll = (stage: Element, onScreen: boolean) => act(() => watched.get(stage)?.([{isIntersecting: onScreen}]));

beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
});

// vitest runs without `globals`, so testing-library's automatic cleanup is never registered.
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    downloads.clear();
});

const INSULIN: StructureFile = {title: 'Insulin', organism: 'Homo sapiens', text: 'data_AF-P01308-F1', format: 'cif'};

// A structure of its own for each test: the card remembers each one's view for the session.
let next = 1000;

function shown (source: StructureData['source'], load: StructureLoad = {state: 'loaded', file: INSULIN}): StructureData {
    const id = source === 'alphafold' ? `P0${next++}` : source === 'pdb' ? `${next++}` : String(next++);

    downloads.set(`${source}:${id}`, load);

    return {source, id, name: 'Name in the data'};
}

const viewersAfter = (count: number) => threeDmol.viewers.slice(count);

describe('a structure card', () => {
    it('says it\'s downloading the structure until the file comes', () => {
        render(<StructureCard data={{source: 'pdb', id: '9ZZZ'}} />);

        expect(screen.getByText('Downloading the structure…')).not.toBeNull();
        expect(screen.getByText('PDB 9ZZZ')).not.toBeNull();
        expect(screen.queryByText('Drag to turn · wheel to zoom')).toBeNull();
    });

    it('shows the source\'s name for the structure, never the data\'s, with its species, the confidence legend and credits', async () => {
        const data = shown('alphafold');

        render(<StructureCard data={data} />);

        expect(await screen.findByText('Insulin')).not.toBeNull();
        expect(screen.queryByText('Name in the data')).toBeNull();
        expect(screen.getByText(`Homo sapiens · AlphaFold DB ${data.id}`)).not.toBeNull();
        expect(screen.getByLabelText('Model confidence (pLDDT)').textContent).toContain('Very high > 90');
        expect(screen.getByRole('link', {name: 'AlphaFold DB'}).getAttribute('href')).toBe(`https://alphafold.ebi.ac.uk/entry/${data.id}`);
        expect(screen.getByRole('link', {name: 'CC BY 4.0'}).getAttribute('href')).toBe('https://creativecommons.org/licenses/by/4.0/');
        expect(screen.getByText('Drag to turn · wheel to zoom')).not.toBeNull();
    });

    it('credits RCSB and PubChem, with no confidence legend for them', async () => {
        render(<StructureCard data={shown('pdb')} />);
        render(<StructureCard data={shown('pubchem')} />);

        await waitFor(() => expect(screen.getAllByText('Insulin')).toHaveLength(2));
        expect(screen.getByRole('link', {name: 'RCSB PDB'})).not.toBeNull();
        expect(screen.getByRole('link', {name: 'PubChem'})).not.toBeNull();
        expect(screen.queryByLabelText('Model confidence (pLDDT)')).toBeNull();
    });

    it('says when the source has no such structure, as PubChem has no 3D model of a large molecule', async () => {
        const data = shown('pubchem', {state: 'missing'});

        render(<StructureCard data={data} />);

        expect(await screen.findByText(`PubChem has no 3D model of CID ${data.id}: it has none for large or very flexible molecules.`)).not.toBeNull();
    });

    it('says when a structure is too large to draw here, and where to see it', async () => {
        render(<StructureCard data={shown('pdb', {state: 'tooLarge'})} />);

        expect(await screen.findByText('This structure is too large to draw here: see it at RCSB PDB, linked below.')).not.toBeNull();
        expect(screen.getByRole('link', {name: 'RCSB PDB'})).not.toBeNull();
    });

    it('says why the download failed', async () => {
        render(<StructureCard data={shown('pdb', {state: 'failed', reason: 'HTTP 503'})} />);

        expect(await screen.findByText('Couldn\'t download the structure from RCSB PDB: HTTP 503')).not.toBeNull();
    });
});

describe('a structure card\'s view', () => {
    it('draws only on screen; off screen it frees the view, shows its last frame, and comes back at the same angle', async () => {
        const before = threeDmol.viewers.length;

        render(<StructureCard data={shown('alphafold')} />);
        await screen.findByText('Insulin');
        expect(viewersAfter(before)).toHaveLength(0);

        scroll(stages()[0], true);
        await waitFor(() => expect(viewersAfter(before)).toHaveLength(1));

        const [first] = viewersAfter(before);

        first.setView([1, 2, 3, 4, 5, 6, 7, 8]);
        scroll(stages()[0], false);

        expect(first.destroy).toHaveBeenCalledOnce();
        expect(document.querySelector('.structure-view-still')?.getAttribute('src')).toBe(first.pngURI.mock.results[0].value);

        scroll(stages()[0], true);
        await waitFor(() => expect(viewersAfter(before)).toHaveLength(2));
        expect(viewersAfter(before)[1].setView).toHaveBeenCalledWith([1, 2, 3, 4, 5, 6, 7, 8]);
        expect(document.querySelector('.structure-view-still')).toBeNull();
    });

    it(`keeps at most ${MAX_LIVE_VIEWS} views live; another on screen goes live when one scrolls away`, async () => {
        const before = threeDmol.viewers.length;
        const count = MAX_LIVE_VIEWS + 1;

        for (let card = 0; card < count; card++) render(<StructureCard data={shown('pubchem')} />);

        await waitFor(() => expect(stages()).toHaveLength(count));
        stages().forEach(stage => scroll(stage, true));
        await waitFor(() => expect(viewersAfter(before)).toHaveLength(MAX_LIVE_VIEWS));

        scroll(stages()[0], false);
        await waitFor(() => expect(viewersAfter(before)).toHaveLength(count));
        expect(viewersAfter(before)[MAX_LIVE_VIEWS].container.closest('.structure-card-stage')).toBe(stages()[count - 1]);
    });

    it('says why it couldn\'t draw, until a later try draws it', async () => {
        const before = threeDmol.viewers.length;

        render(<StructureCard data={shown('pdb')} />);
        await screen.findByText('Insulin');
        await import('3dmol');
        threeDmol.lib?.createViewer.mockImplementationOnce(() => {
            throw new Error('WebGL is off');
        });

        scroll(stages()[0], true);
        expect(await screen.findByText('Couldn\'t draw it here: WebGL is off')).not.toBeNull();

        scroll(stages()[0], false);
        scroll(stages()[0], true);
        await waitFor(() => expect(viewersAfter(before)).toHaveLength(1));
        expect(screen.queryByText(/Couldn't draw it here/)).toBeNull();
    });

    it('zooms with its buttons once it\'s live', async () => {
        const before = threeDmol.viewers.length;

        render(<StructureCard data={shown('pdb')} />);
        await screen.findByText('Insulin');

        expect(screen.getByRole('button', {name: 'Zoom in'}).hasAttribute('disabled')).toBe(true);

        scroll(stages()[0], true);
        await waitFor(() => expect(screen.getByRole('button', {name: 'Zoom in'}).hasAttribute('disabled')).toBe(false));

        fireEvent.click(screen.getByRole('button', {name: 'Zoom in'}));
        fireEvent.click(screen.getByRole('button', {name: 'Zoom out'}));
        expect(viewersAfter(before)[0].zoom.mock.calls).toEqual([[1.25, 150], [0.8, 150]]);
    });

    it('frees the view when the chat is minimised, and shows its last frame and angle when it\'s back', async () => {
        const before = threeDmol.viewers.length;
        const data = shown('alphafold');

        const {unmount} = render(<StructureCard data={data} />);

        await screen.findByText('Insulin');
        scroll(stages()[0], true);
        await waitFor(() => expect(viewersAfter(before)).toHaveLength(1));
        viewersAfter(before)[0].setView([8, 7, 6, 5, 4, 3, 2, 1]);
        unmount();

        expect(viewersAfter(before)[0].destroy).toHaveBeenCalledOnce();

        render(<StructureCard data={data} />);
        await screen.findByText('Insulin');
        expect(document.querySelector('.structure-view-still')?.getAttribute('src')).toBe(viewersAfter(before)[0].pngURI.mock.results[0].value);

        scroll(stages()[0], true);
        await waitFor(() => expect(viewersAfter(before)).toHaveLength(2));
        expect(viewersAfter(before)[1].setView).toHaveBeenCalledWith([8, 7, 6, 5, 4, 3, 2, 1]);
    });

    it('starts afresh when handed another structure, as when a message above it is deleted: no old angle, picture or name', async () => {
        const before = threeDmol.viewers.length;
        const first = shown('alphafold');
        const {rerender} = render(<StructureCard data={first} />);

        await screen.findByText('Insulin');
        scroll(stages()[0], true);
        await waitFor(() => expect(viewersAfter(before)).toHaveLength(1));
        viewersAfter(before)[0].setView([9, 9, 9, 9, 9, 9, 9, 1]);

        const second = {source: 'pubchem' as const, id: '2519'};

        rerender(<StructureCard data={second} />);

        expect(screen.getByText('Downloading the structure…')).not.toBeNull();
        expect(screen.queryByText('Insulin')).toBeNull();
        expect(viewersAfter(before)[0].destroy).toHaveBeenCalledOnce();

        downloads.set('pubchem:2519', {state: 'loaded', file: {title: 'Caffeine', text: '2519', format: 'sdf'}});
        rerender(<StructureCard data={{...second}} />);
        expect(document.querySelector('.structure-view-still')).toBeNull();
    });

    it('opens large from the file the card holds, without downloading it again', async () => {
        const before = threeDmol.viewers.length;
        const data = shown('pdb');

        render(<StructureCard data={data} />);
        await screen.findByText('Insulin');
        // The memory has let the file go, and the source no longer answers.
        downloads.delete(`pdb:${data.id}`);
        fireEvent.click(screen.getByRole('button', {name: 'Open large'}));

        expect(await screen.findByRole('dialog', {name: 'Insulin'})).not.toBeNull();
        await waitFor(() => expect(viewersAfter(before)).toHaveLength(1));
        expect(screen.queryByText('Downloading the structure…')).toBeNull();
    });

    it('opens large in a dialog, from the card\'s angle, where the wheel zooms', async () => {
        const before = threeDmol.viewers.length;

        render(<StructureCard data={shown('alphafold')} />);
        await screen.findByText('Insulin');
        scroll(stages()[0], true);
        await waitFor(() => expect(viewersAfter(before)).toHaveLength(1));
        viewersAfter(before)[0].setView([3, 3, 3, 3, 3, 3, 3, 1]);

        fireEvent.click(screen.getByRole('button', {name: 'Open large'}));

        expect(await screen.findByRole('dialog', {name: 'Insulin'})).not.toBeNull();
        await waitFor(() => expect(viewersAfter(before)).toHaveLength(2));

        const large = viewersAfter(before)[1];

        expect(large.setView).toHaveBeenCalledWith([3, 3, 3, 3, 3, 3, 3, 1]);
        large.canvas.dispatchEvent(new WheelEvent('wheel', {bubbles: true}));
        expect(large.wheel).toHaveBeenCalledOnce();

        fireEvent.click(screen.getAllByRole('button', {name: 'Close'})[0]);
        await waitFor(() => expect(large.destroy).toHaveBeenCalledOnce());
        expect(viewersAfter(before)[0].destroy).not.toHaveBeenCalled();
    });
});
