/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useRef} from 'react';
import {CardDialog, CardFrame} from '../CardFrame';
import {sourceId, STRUCTURE_SOURCES, StructureData} from './structureData';
import {StructureFile} from './structureFiles';
import {ConfidenceLegend, StructureFooter, StructureTitle, ViewControls} from './StructureParts';
import {useStructureView} from './useStructureView';


type LargeViewProps = {data: StructureData; file: StructureFile; startView?: number[]};

// Inside the dialog's content, so it mounts once the dialog has put its content on the page: its view needs the element.
function LargeView ({data, file, startView}: LargeViewProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const {view, error} = useStructureView(containerRef, {file, source: data.source, live: true, startView});
    const stage = (
        <div className="structure-card-stage">
            <div ref={containerRef} className="structure-view" />
            {error && <p className="chat-card-note">Couldn&apos;t draw it here: {error}</p>}
            <ViewControls view={view} />
        </div>
    );

    return (
        <CardFrame label={`3D structure, ${STRUCTURE_SOURCES[data.source].label} ${sourceId(data)}`} visual={stage} large className="structure-card">
            <StructureTitle data={data} file={file} />
            {data.source === 'alphafold' && <ConfidenceLegend />}
            <StructureFooter data={data} drawn />
        </CardFrame>
    );
}

/** A card's structure, large, starting from the card's angle. */
export function StructureDialog ({onClose, ...view}: LargeViewProps & {onClose: () => void}) {
    return (
        <CardDialog title={view.file.title ?? `3D structure ${view.data.id}`} onClose={onClose}>
            <LargeView {...view} />
        </CardDialog>
    );
}
