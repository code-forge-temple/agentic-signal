/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo, useRef} from 'react';
import {circleAround, linePath, MapFrame, projectOnMap, useBoxSize, WorldMap} from '../../../../../WorldMap';
import {EarthquakeData, Quake, QuakePlace} from './earthquakeData';
import {magnitudeText, quakeDetails, regionName} from './earthquakeText';
import {ageBand, drawOrder, markScale, quakeFrame, quakeRadius} from './earthquakeView';


/** A quake's circle, sized by its magnitude and coloured by its age; hovering it names it. */
function QuakeMark ({frame, data, quake}: {frame: MapFrame; data: EarthquakeData; quake: Quake}) {
    const [cx, cy] = projectOnMap(frame, quake);

    return (
        <circle className="earthquake-mark" cx={cx} cy={cy} r={quakeRadius(quake.mag, markScale(frame))} fill={ageBand(quake, data.checkedAt).color}>
            <title>{[`${magnitudeText(quake)} ${regionName(quake.region)}`, ...quakeDetails(data, quake)].join(' · ')}</title>
        </circle>
    );
}

/** The place asked about, its name on the side with more room. */
function PlaceMark ({frame, place}: {frame: MapFrame; place: QuakePlace}) {
    const [px, py] = projectOnMap(frame, place);
    const labelLeft = px > frame.width * 0.7;

    return (
        <g className="earthquake-place">
            <circle cx={px} cy={py} r={4} />
            <text x={labelLeft ? px - 8 : px + 8} y={py + 4} textAnchor={labelLeft ? 'end' : 'start'}>{place.name}</text>
        </g>
    );
}

/**
 * The quakes on a map: around the place asked about, with the circle searched dashed, or the whole world. Large, it
 * fills its box, as wide and tall as the dialog leaves, a unit to a pixel, so the circles and names keep their size.
 */
export function EarthquakeMap ({data, large = false}: {data: EarthquakeData; large?: boolean}) {
    const boxRef = useRef<HTMLDivElement>(null);
    const box = useBoxSize(boxRef);
    const frame = useMemo(() => quakeFrame(data, large ? box : undefined), [data, large, box]);
    const area = useMemo(() => (data.place ? linePath(frame, circleAround(data.place, data.place.radiusKm)) : ''), [frame, data]);
    const quakes = useMemo(() => drawOrder(data.quakes), [data]);
    const map = (
        <WorldMap frame={frame} className="earthquake-map" label={`Map of the quakes ${data.place ? `near ${data.place.name}` : 'worldwide'}`}>
            {area && <path className="earthquake-area" d={area} />}
            {quakes.map(quake => <QuakeMark key={quake.id} frame={frame} data={data} quake={quake} />)}
            {data.place && <PlaceMark frame={frame} place={data.place} />}
        </WorldMap>
    );

    return large ? <div ref={boxRef} className="earthquake-map-box">{map}</div> : map;
}
