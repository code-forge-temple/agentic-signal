/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ReactNode} from 'react';
import CircularProgress from '@mui/material/CircularProgress';
import {CardFrame} from '../CardFrame';
import './StructureViewer.scss';
import {sourceId, STRUCTURE_SOURCES, StructureData} from './structureData';
import {StructureFile} from './structureFiles';
import {ConfidenceLegend, StructureFooter, StructureTitle} from './StructureParts';
import {StructureLoading} from './useStructureView';


const DOWNLOADING = (
    <div className="structure-card-stage structure-card-waiting">
        <p className="chat-card-note"><CircularProgress size={12} className="structure-view-spinner" /> Downloading the structure…</p>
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

type DrawStage = (file: StructureFile) => ReactNode;

/** The picture: the view once the file has come, a stage saying it's downloading before; none without a file. */
function visualOf (load: StructureLoading, stage: DrawStage) {
    if (load.state === 'loaded') return stage(load.file);

    return load.state === 'loading' ? DOWNLOADING : undefined;
}

type StructureFrameProps = {
    data: StructureData;
    load: StructureLoading;
    stage: DrawStage;
    large?: boolean;
};

/** A structure in the card layout: its view on top, then its name as its source gives it, the legend and the credits. */
export function StructureFrame ({data, load, stage, large = false}: StructureFrameProps) {
    const file = load.state === 'loaded' ? load.file : undefined;
    const note = load.state === 'loaded' || load.state === 'loading' ? undefined : noViewText(data, load);

    return (
        <CardFrame label={`3D structure, ${STRUCTURE_SOURCES[data.source].label} ${sourceId(data)}`} visual={visualOf(load, stage)} large={large} className="structure-card">
            <StructureTitle data={data} file={file} />
            {note && <p className="chat-card-note">{note}</p>}
            {file && data.source === 'alphafold' && <ConfidenceLegend />}
            <StructureFooter data={data} drawn={Boolean(file)} />
        </CardFrame>
    );
}
