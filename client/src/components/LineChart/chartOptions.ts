/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {ChartOptions, ScriptableContext} from "chart.js";


// Light text and a faint light grid: the chart is drawn on dark backgrounds (the node's dialog, the AI Buddy's replies),
// where Chart.js's defaults, made for white, leave the grid unseen and the labels faint.
const TEXT_COLOR = "rgba(255, 255, 255, 0.8)";
const GRID_COLOR = "rgba(255, 255, 255, 0.12)";
const AXIS = {ticks: {color: TEXT_COLOR}, grid: {color: GRID_COLOR}};

// Chart.js's own dot size, given to a point only with this much of the chart's width to itself.
const POINT_RADIUS = 3;
const MIN_POINT_ROOM_PX = 8;

/**
 * A point's dot, worked out by Chart.js each time it draws (a resize too): none while the points are too close for
 * dots, so a long series reads as its lines. The data is left whole.
 */
export function roomyPointRadius ({chart}: Pick<ScriptableContext<"line">, "chart">): number {
    const points = chart.data.labels?.length ?? 0;

    return points > 0 && chart.width / points >= MIN_POINT_ROOM_PX ? POINT_RADIUS : 0;
}

// Without dots to touch, the tooltip goes to the point nearest the pointer.
const CROWDED_POINTS_OPTIONS: ChartOptions<"line"> = {
    elements: {point: {radius: roomyPointRadius}},
    interaction: {mode: "nearest", intersect: false},
};

export type LineChartLook = {
    hideCrowdedPoints: boolean;
    /** No title or legend of its own: a card around the chart shows them. */
    bare: boolean;
};

/** The line chart's Chart.js options: its `title` and legend, unless `bare`, and the dots its look asks for. */
export const lineChartOptions = (title: string | undefined, {hideCrowdedPoints, bare}: LineChartLook): ChartOptions<"line"> => ({
    responsive: true,
    maintainAspectRatio: false,
    color: TEXT_COLOR,
    scales: {x: AXIS, y: AXIS},
    plugins: {
        legend: {display: !bare, labels: {color: TEXT_COLOR}},
        title: {display: !bare && Boolean(title), text: title, color: TEXT_COLOR},
    },
    ...(hideCrowdedPoints ? CROWDED_POINTS_OPTIONS : {}),
});
