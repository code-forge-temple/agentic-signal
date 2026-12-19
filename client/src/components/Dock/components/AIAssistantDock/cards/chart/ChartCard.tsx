/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo, useState} from 'react';
import {ChartFrame, chartKey, toLineData, useLineToggles} from '../../../../../LineChart';
import {ChartData} from '../../../../../nodes/ChartNode/types/input.types';
import {CardControls, CardDialog, OpenLargeButton} from '../../../../../CardFrame';


/** What the card's footer says the chart is. */
const chartAbout = (command?: string): string => (command ? `Line chart · from /${command}` : "Line chart · drawn from the conversation");

type ChartCardProps = {data: ChartData; command?: string};

function ChartOf ({data, command}: ChartCardProps) {
    // Once per chart: new Chart.js data would have the chart redrawn (and animated) on every redraw of the reply.
    const lineData = useMemo(() => toLineData(data, command ? `/${command}` : undefined), [data, command]);
    const {shown, hidden, toggle} = useLineToggles(lineData);
    const [large, setLarge] = useState(false);

    if (!shown) return null;

    // Open large shows the same chart, with the same lines hidden.
    const frame = {shown, hidden, onToggle: toggle, about: chartAbout(command)};

    return (
        <>
            <ChartFrame {...frame} controls={<CardControls><OpenLargeButton onClick={() => setLarge(true)} /></CardControls>} />
            {large && (
                <CardDialog title={shown.title ?? 'Chart'} onClose={() => setLarge(false)}>
                    <ChartFrame {...frame} large />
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
