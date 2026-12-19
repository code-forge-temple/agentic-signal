/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useRef, useState} from 'react';
import CircularProgress from '@mui/material/CircularProgress';
import {CardFrame, OpenLargeButton} from '../CardFrame';
import './StructureCard.scss';
import {sourceId, STRUCTURE_SOURCES, StructureData, structureKey} from './structureData';
import {StructureFile} from './structureFiles';
import {StructureDialog} from './StructureDialog';
import {ConfidenceLegend, StructureFooter, StructureTitle, ViewControls} from './StructureParts';
import {StructureLoading, useStructureLoad, useStructureView} from './useStructureView';
import {useLiveView} from './useLiveView';


/** The view, live while on screen (or about to be), else its last frame; with its zoom buttons and Open large. */
function StructureStage ({data, file}: {data: StructureData; file: StructureFile}) {
    const stageRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const live = useLiveView(stageRef);
    const {view, still, error, currentView} = useStructureView(containerRef, {file, source: data.source, live, memoryKey: structureKey(data)});
    // Open large starts from the card's angle, as it is when pressed.
    const [large, setLarge] = useState<{startView?: number[]}>();

    return (
        <div ref={stageRef} className="structure-card-stage">
            <div ref={containerRef} className="structure-view" />
            {!view && still && <img className="structure-view-still" src={still} alt="" />}
            {error && <p className="chat-card-note">Couldn&apos;t draw it here: {error}</p>}
            <ViewControls view={view}>
                <OpenLargeButton onClick={() => setLarge({startView: currentView()})} />
            </ViewControls>
            {large && <StructureDialog data={data} file={file} startView={large.startView} onClose={() => setLarge(undefined)} />}
        </div>
    );
}

const DOWNLOADING = (
    <div className="structure-card-stage structure-card-waiting">
        <p className="chat-card-note"><CircularProgress size={12} className="chat-log-inline-spinner" /> Downloading the structure…</p>
    </div>
);

const MISSING_TEXT = {
    alphafold: (id: string) => `AlphaFold DB has no model of ${id}.`,
    pdb: (id: string) => `The PDB has no entry ${id}.`,
    pubchem: (id: string) => `PubChem has no 3D model of ${id}: it has none for large or very flexible molecules.`,
};

/** Why there's no view: the source has none, it's too large to draw here, or the download failed. */
function noViewText (data: StructureData, load: Exclude<StructureLoading, {state: 'loaded' | 'loading'}>): string {
    const {credit} = STRUCTURE_SOURCES[data.source];

    if (load.state === 'missing') return MISSING_TEXT[data.source](sourceId(data));

    return load.state === 'tooLarge'
        ? `This structure is too large to draw here: see it at ${credit}, linked below.`
        : `Couldn't download the structure from ${credit}: ${load.reason}`;
}

/** The card's picture: the view once the file has come, a stage saying it's downloading before; none without a file. */
function visualOf (data: StructureData, load: StructureLoading) {
    if (load.state === 'loaded') return <StructureStage data={data} file={load.file} />;

    return load.state === 'loading' ? DOWNLOADING : undefined;
}

function StructureOf ({data}: {data: StructureData}) {
    const load = useStructureLoad(data);
    const file = load.state === 'loaded' ? load.file : undefined;
    const note = load.state === 'loaded' || load.state === 'loading' ? undefined : noViewText(data, load);

    return (
        <CardFrame label={`3D structure, ${STRUCTURE_SOURCES[data.source].label} ${sourceId(data)}`} visual={visualOf(data, load)} className="structure-card">
            <StructureTitle data={data} file={file} />
            {note && <p className="chat-card-note">{note}</p>}
            {file && data.source === 'alphafold' && <ConfidenceLegend />}
            <StructureFooter data={data} drawn={Boolean(file)} />
        </CardFrame>
    );
}

/**
 * A structure card, in the flight card's layout: its 3D view on top, then the structure's name as its source gives it
 * and the source it comes from. The view downloads its file once; it's live only on screen, and keeps a still image of
 * its last frame off it. Another structure starts it afresh: the chat keys its messages by place, so deleting one hands
 * a card the next reply's structure, which mustn't keep this one's angle, still image or download.
 */
export function StructureCard ({data}: {data: StructureData; command?: string}) {
    return <StructureOf key={structureKey(data)} data={data} />;
}
