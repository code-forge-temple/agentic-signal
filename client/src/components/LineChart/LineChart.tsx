/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo} from "react";
import {Line} from "react-chartjs-2";
import {CategoryScale, Chart as ChartJS, Legend, LinearScale, LineElement, PointElement, Title, Tooltip} from "chart.js";
import {LineData} from "./lineData";
import {lineChartOptions} from "./chartOptions";
import "./LineChart.scss";


ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

type LineChartProps = {
    lineData: LineData;
    /** Sizes the chart's box. */
    className?: string;
    /** Points get no dots while they're too close for them (the AI Buddy's small charts; a maximized dialog has room). */
    hideCrowdedPoints?: boolean;
    /** No title or legend of its own: the AI Buddy's chart card shows them around it. */
    bare?: boolean;
};

/**
 * A line chart filling its box: the Display Chart node's, drawn alike in the AI Buddy's replies. Its box is left out
 * of the chat panel's drag, so a click on the legend hides a line instead.
 */
export function LineChart ({lineData, className, hideCrowdedPoints = false, bare = false}: LineChartProps) {
    const options = useMemo(() => lineChartOptions(lineData.title, {hideCrowdedPoints, bare}), [lineData.title, hideCrowdedPoints, bare]);

    return (
        <div className={className ? `line-chart ${className}` : "line-chart"}>
            <Line data={lineData} options={options} />
        </div>
    );
}
