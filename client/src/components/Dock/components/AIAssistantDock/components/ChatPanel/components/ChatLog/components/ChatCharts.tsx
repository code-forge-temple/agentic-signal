/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo} from 'react';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import {LineChart, toLineData} from '../../../../../../../../LineChart';
import {ChartData} from '../../../../../../../../nodes/ChartNode/types/input.types';
import {CommandResults} from '../../../../../constants';
import {chartFromBlock, isChartShown} from '../../../../../utils/chatCharts';


/** A chart in a reply, as the Display Chart node draws it. `lineLabel` names a line the data doesn't. */
function ChatChart ({data, lineLabel}: {data: ChartData; lineLabel?: string}) {
    // Once per chart: new Chart.js data would have the chart redrawn (and animated) on every redraw of the reply.
    const lineData = useMemo(() => toLineData(data, lineLabel), [data, lineLabel]);

    return lineData ? <LineChart lineData={lineData} className="chat-log-chart" hideCrowdedPoints /> : null;
}

/**
 * The chart the AI Buddy wrote in a ```chart block, in its place. While the reply streams in, the block may not be
 * whole yet: a placeholder. Once the reply is finished, JSON the browser can't read gets the forgiving parser; a block
 * that still holds no chart shows as code, under a note.
 */
export function ChartBlock ({code, finished}: {code: string; finished: boolean}) {
    const chart = useMemo(() => chartFromBlock(code, {forgiving: false}), [code]);
    // Only when needed, and kept apart, so the chart the strict parse drew isn't drawn anew as the reply finishes.
    const forgiven = useMemo(() => (chart || !finished ? undefined : chartFromBlock(code, {forgiving: true})), [chart, finished, code]);
    const drawn = chart ?? forgiven;

    if (drawn) return <ChatChart data={drawn} />;

    if (!finished) {
        return (
            <p className="chat-log-chart-note">
                <CircularProgress size={12} className="chat-log-inline-spinner" /> Drawing chart…
            </p>
        );
    }

    return (
        <div className="chat-log-chart-failed">
            <p className="chat-log-chart-note">Couldn't draw this chart</p>
            <pre><code>{code}</code></pre>
        </div>
    );
}

type ResultChartsProps = {
    results: CommandResults;
    onPlotAnswer: (plot: boolean) => void;
};

/**
 * Under a command's reply: the charts its result holds. Those that may be just a list (numbers, points) wait for
 * "Plot the command output?", asked once for all of them; the answer stays with the reply.
 */
export function ResultCharts ({results: {charts = [], plot}, onPlotAnswer}: ResultChartsProps) {
    const asked = charts.filter(chart => chart.ask);

    // Keyed by their place in the result, so Plot adds charts without handing a drawn one another's data.
    return (
        <div className="chat-log-result-charts">
            {charts.map((chart, index) => (isChartShown(chart, plot) ? <ChatChart key={index} data={chart.data} lineLabel={chart.lineLabel} /> : null))}
            {asked.length > 0 && plot === false && <p className="chat-log-suggestion-done">Skipped plotting the command output</p>}
            {asked.length > 0 && plot === undefined && (
                <div className="chat-log-suggestion">
                    <p>Plot the command output?</p>
                    <div className="chat-log-suggestion-actions">
                        <Button size="small" variant="contained" onClick={() => onPlotAnswer(true)}>Plot</Button>
                        <Button size="small" onClick={() => onPlotAnswer(false)}>Skip</Button>
                    </div>
                </div>
            )}
        </div>
    );
}
