/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import {Minus, Plus} from 'iconoir-react';
import {ReactNode} from 'react';
import {CardControls, CardFooter, CardHeading} from '../CardFrame';
import {sourceId, STRUCTURE_SOURCES, StructureData} from './structureData';
import {StructureFile} from './structureFiles';
import {CONFIDENCE_BANDS} from './structureStyle';
import {StructureView} from './structureView';


/** The structure's name as its source gives it, so a wrong id shows at once; then the species and where it's from. */
export function StructureTitle ({data, file}: {data: StructureData; file?: StructureFile}) {
    const reference = `${STRUCTURE_SOURCES[data.source].label} ${sourceId(data)}`;
    const about = [file?.organism, file?.title && reference].filter(Boolean).join(' · ');

    return <CardHeading title={file?.title ?? reference} about={about || undefined} />;
}

export function ConfidenceLegend () {
    return (
        <div className="chat-card-legend" aria-label="Model confidence (pLDDT)">
            <span>Model confidence (pLDDT):</span>
            {CONFIDENCE_BANDS.map(band => (
                <span key={band.name} className="chat-card-swatch">
                    <i style={{background: band.color}} />{band.name} {band.range}
                </span>
            ))}
        </div>
    );
}

function StructureCredits ({data}: {data: StructureData}) {
    const {page, credit, licence} = STRUCTURE_SOURCES[data.source];

    return (
        <>
            Structure: <a href={page(data.id)} target="_blank" rel="noopener noreferrer">{credit}</a>
            {licence && <>, <a href={licence.url} target="_blank" rel="noopener noreferrer">{licence.name}</a></>}
        </>
    );
}

/** How to move a view that's drawn, then where the structure comes from. */
export const StructureFooter = ({data, drawn}: {data: StructureData; drawn: boolean}) =>
    <CardFooter left={drawn ? 'Drag to turn · wheel to zoom' : undefined} right={<StructureCredits data={data} />} />;

/** The zoom buttons over a view, then `children`. */
export function ViewControls ({view, children}: {view: StructureView | undefined; children?: ReactNode}) {
    return (
        <CardControls>
            <Tooltip title="Zoom in">
                <span><IconButton size="small" aria-label="Zoom in" disabled={!view} onClick={() => view?.zoom(1.25)}><Plus /></IconButton></span>
            </Tooltip>
            <Tooltip title="Zoom out">
                <span><IconButton size="small" aria-label="Zoom out" disabled={!view} onClick={() => view?.zoom(0.8)}><Minus /></IconButton></span>
            </Tooltip>
            {children}
        </CardControls>
    );
}
