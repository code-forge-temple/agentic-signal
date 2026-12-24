/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useId} from 'react';
import {MapFrame, projectOnMap} from '../../../../../WorldMap';
import {EarthquakeData, Quake} from './earthquakeData';
import {markScale, RING_GAP_MS, WAVE_RINGS, waveQuakes, waveRadius} from './earthquakeView';


const RINGS = Array.from({length: WAVE_RINGS}, (_, index) => index);

type WaveProps = {
    center: [number, number];
    radius: number;
    delay: number;
    glowFill: string;
    ringFill: string;
};

/** A soft glow with rings growing over it, each fainter than the one before. */
function QuakeWave ({center: [cx, cy], radius, delay, glowFill, ringFill}: WaveProps) {
    return (
        <>
            <circle className="earthquake-wave-glow" cx={cx} cy={cy} r={radius * 0.55} fill={glowFill} style={{animationDelay: `${delay}ms`}} />
            {RINGS.map(ring => (
                <circle
                    key={ring}
                    className="earthquake-wave-ring"
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill={ringFill}
                    fillOpacity={1 - ring * 0.22}
                    style={{animationDelay: `${delay + ring * RING_GAP_MS}ms`}}
                />
            ))}
        </>
    );
}

type QuakeWavesProps = {frame: MapFrame; data: EarthquakeData; delays: Map<Quake, number>};

/** The waves going out from the stronger quakes, each as its circle pops in. */
export function QuakeWaves ({frame, data, delays}: QuakeWavesProps) {
    // A card and its large dialog can be on the page together, and a gradient's id is the whole page's.
    const id = useId();
    const [glow, ring] = [`${id}-glow`, `${id}-ring`];

    return (
        <g className="earthquake-waves">
            <radialGradient id={glow}>
                <stop offset="0" stopColor="#ff7a1f" stopOpacity="0.8" />
                <stop offset="1" stopColor="#ff5a1f" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={ring}>
                <stop offset="0.45" stopColor="#ff9d1e" stopOpacity="0" />
                <stop offset="0.72" stopColor="#ffb347" stopOpacity="0.75" />
                <stop offset="1" stopColor="#ff9d1e" stopOpacity="0" />
            </radialGradient>
            {waveQuakes(data).map(quake => (
                <QuakeWave
                    key={quake.id}
                    center={projectOnMap(frame, quake)}
                    radius={waveRadius(quake.mag, data.place !== undefined, markScale(frame))}
                    delay={delays.get(quake) ?? 0}
                    glowFill={`url(#${glow})`}
                    ringFill={`url(#${ring})`}
                />
            ))}
        </g>
    );
}
