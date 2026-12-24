/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ReactNode, Ref, useMemo} from 'react';
import {bordersPath, landPath, MapFrame} from './mapProjection';
import {useLandOutline} from './useLandOutline';
import './WorldMap.scss';


type WorldMapProps = {
    frame: MapFrame;
    label: string;
    className?: string;
    ref?: Ref<SVGSVGElement>;
    /** What is drawn over the land, in the frame's units (`project`). */
    children: ReactNode;
};

/**
 * A map of `frame`: the sea, the land and the countries' borders once their outline has loaded, and what a card draws
 * on them. Nothing shows past the frame, where a box of another shape leaves room: rings and borders that reach into
 * the frame are drawn whole.
 */
export function WorldMap ({frame, label, className, ref, children}: WorldMapProps) {
    const outline = useLandOutline();
    const land = useMemo(() => (outline ? landPath(frame, outline.rings) : ''), [frame, outline]);
    const borders = useMemo(() => (outline ? bordersPath(frame, outline.borders) : ''), [frame, outline]);

    return (
        <svg ref={ref} className={['world-map', className].filter(Boolean).join(' ')} viewBox={`0 0 ${frame.width} ${frame.height}`} role="img" aria-label={label}>
            <svg width={frame.width} height={frame.height} overflow="hidden">
                <rect className="world-map-sea" width={frame.width} height={frame.height} />
                {land && <path className="world-map-land" d={land} fillRule="evenodd" />}
                {borders && <path className="world-map-borders" d={borders} />}
                {children}
            </svg>
        </svg>
    );
}
