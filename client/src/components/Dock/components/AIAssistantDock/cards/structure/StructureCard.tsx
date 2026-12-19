/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useRef, useState} from 'react';
import {OpenLargeButton} from '../../../../../CardFrame';
import {StructureData, StructureFile, StructureFrame, structureKey, useStructureLoad, useStructureView, ViewControls} from '../../../../../StructureViewer';
import {StructureDialog} from './StructureDialog';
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

function StructureOf ({data}: {data: StructureData}) {
    const load = useStructureLoad(data);

    return <StructureFrame data={data} load={load} stage={file => <StructureStage data={data} file={file} />} />;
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
