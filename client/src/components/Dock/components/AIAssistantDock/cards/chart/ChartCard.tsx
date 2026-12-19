/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo, useState} from 'react';
import {LineChart, LineData, toLineData} from '../../../../../LineChart';
import {ChartData} from '../../../../../nodes/ChartNode/types/input.types';
import {CardControls, CardDialog, CardFooter, CardFrame, CardHeading, OpenLargeButton} from '../../../../../CardFrame';
import {chartAbout, chartKey, lineChips, toggleLine, withHiddenLines} from './chartLines';
import './ChartCard.scss';


type ChartBodyProps = {lineData: LineData; hidden: number[]; onToggle: (index: number) => void; command?: string};

/** The chart's title and its lines' chips, each hiding or showing its line; then what it is. */
function ChartBody ({lineData, hidden, onToggle, command}: ChartBodyProps) {
    return (
        <>
            <CardHeading title={lineData.title}>
                <span className="chat-card-legend">
                    {lineChips(lineData, hidden).map(chip => (
                        <button key={chip.index} type="button" className="chart-card-chip chat-card-swatch" aria-pressed={!chip.hidden} onClick={() => onToggle(chip.index)}>
                            <i style={{background: chip.color}} />{chip.name}
                        </button>
                    ))}
                </span>
            </CardHeading>
            <CardFooter left={chartAbout(command)} />
        </>
    );
}

type ChartCardProps = {data: ChartData; command?: string};

function ChartOf ({data, command}: ChartCardProps) {
    // Once per chart: new Chart.js data would have the chart redrawn (and animated) on every redraw of the reply.
    const lineData = useMemo(() => toLineData(data, command ? `/${command}` : undefined), [data, command]);
    const [hidden, setHidden] = useState<number[]>([]);
    const [large, setLarge] = useState(false);
    const shown = useMemo(() => lineData && withHiddenLines(lineData, hidden), [lineData, hidden]);

    if (!shown) return null;

    const label = shown.title ? `Chart, ${shown.title}` : 'Chart';
    const body = <ChartBody lineData={shown} hidden={hidden} onToggle={index => setHidden(lines => toggleLine(lines, index))} command={command} />;
    const visual = (
        <>
            <LineChart lineData={shown} className="chart-card-chart" hideCrowdedPoints bare />
            <CardControls><OpenLargeButton onClick={() => setLarge(true)} /></CardControls>
        </>
    );

    return (
        <>
            <CardFrame label={label} visual={visual} className="chart-card">{body}</CardFrame>
            {large && (
                <CardDialog title={shown.title ?? 'Chart'} onClose={() => setLarge(false)}>
                    <CardFrame label={label} visual={<LineChart lineData={shown} className="chart-card-chart" bare />} large className="chart-card">{body}</CardFrame>
                </CardDialog>
            )}
        </>
    );
}

/**
 * A chart card, as the Display Chart node draws the chart, in the flight card's layout: the chart on top, then its
 * title and lines. A line the data doesn't name is named after the command, "/stock". Open large shows it in a dialog.
 * Other data starts it afresh: the chat keys its messages by place, so deleting one hands a card the next reply's chart,
 * which mustn't keep this one's hidden lines.
 */
export function ChartCard ({data, command}: ChartCardProps) {
    return <ChartOf key={chartKey(data)} data={data} command={command} />;
}
