/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ReactNode} from 'react';
import {CardFooter, CardFrame, CardHeading} from '../CardFrame';
import {LineChart} from './LineChart';
import {LineData} from './lineData';
import {lineChips} from './chartLines';
import {useLineToggles} from './useLineToggles';
import './ChartFrame.scss';


type ChartFrameProps = {
    /** The chart with its hidden lines left out, from `useLineToggles`. */
    shown: LineData;
    hidden: number[];
    onToggle: (index: number) => void;
    /** What the footer says the chart is; no footer without it. */
    about?: string;
    large?: boolean;
    /** Buttons over the chart, at its top right. */
    controls?: ReactNode;
};

/**
 * A chart in the card layout: the chart on top, without Chart.js's own title and legend, then its title, a chip for
 * each line that hides or shows it, and what it is. Small, a long series shows no dots; large, it fills a dialog, with
 * a dot on every point.
 */
export function ChartFrame ({shown, hidden, onToggle, about, large = false, controls}: ChartFrameProps) {
    const visual = (
        <>
            <LineChart lineData={shown} className="chart-card-chart" hideCrowdedPoints={!large} bare />
            {controls}
        </>
    );

    return (
        <CardFrame label={shown.title ? `Chart, ${shown.title}` : 'Chart'} visual={visual} large={large} className="chart-card">
            <CardHeading title={shown.title}>
                <span className="chat-card-legend">
                    {lineChips(shown, hidden).map(chip => (
                        <button key={chip.index} type="button" className="chart-card-chip chat-card-swatch" aria-pressed={!chip.hidden} onClick={() => onToggle(chip.index)}>
                            <i style={{background: chip.color}} />{chip.name}
                        </button>
                    ))}
                </span>
            </CardHeading>
            {about && <CardFooter left={about} />}
        </CardFrame>
    );
}

/**
 * A chart large, to fill a dialog, with its own chips. New data keeps the lines hidden, as a Timer brings it to a node,
 * and moves the chart to its values rather than drawing it anew.
 */
export function ChartLargeView ({lineData}: {lineData: LineData}) {
    const {shown, hidden, toggle} = useLineToggles(lineData);

    return shown ? <ChartFrame shown={shown} hidden={hidden} onToggle={toggle} large /> : null;
}
