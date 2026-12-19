/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useRef} from 'react';
import {StructureData} from './structureData';
import {StructureFile} from './structureFiles';
import {StructureFrame} from './StructureFrame';
import {ViewControls} from './StructureParts';
import {useStructureLoad, useStructureView} from './useStructureView';


type LargeStageProps = {data: StructureData; file: StructureFile; startView?: number[]};

// Inside the dialog's content, so it mounts once the dialog has put its content on the page: its view needs the element.
function LargeStage ({data, file, startView}: LargeStageProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const {view, error} = useStructureView(containerRef, {file, source: data.source, live: true, startView});

    return (
        <div className="structure-card-stage">
            <div ref={containerRef} className="structure-view" />
            {error && <p className="chat-card-note">Couldn&apos;t draw it here: {error}</p>}
            <ViewControls view={view} />
        </div>
    );
}

type StructureLargeViewProps = {data: StructureData; file?: StructureFile; startView?: number[]};

/** A structure large, to fill a dialog, from the `file` a card holds or else downloaded, and from `startView`. */
export function StructureLargeView ({data, file, startView}: StructureLargeViewProps) {
    const load = useStructureLoad(data, file);

    return <StructureFrame data={data} load={load} large stage={loaded => <LargeStage data={data} file={loaded} startView={startView} />} />;
}
