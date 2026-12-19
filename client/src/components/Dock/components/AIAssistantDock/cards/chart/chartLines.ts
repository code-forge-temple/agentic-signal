/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {LineData} from "../../../../../LineChart";


/** A line's chip in the card's legend, which hides or shows the line, as a click on Chart.js's own legend does. */
export type LineChip = {index: number; name: string; color: string; hidden: boolean};

/** A chip for each line, in the data's order: one the data doesn't name is "Line 1", "Line 2"…, by its place. */
export const lineChips = ({datasets}: LineData, hidden: number[]): LineChip[] => datasets.map((dataset, index) =>
    ({index, name: dataset.label || `Line ${index + 1}`, color: dataset.borderColor ?? dataset.backgroundColor ?? "currentColor", hidden: hidden.includes(index)}));

/**
 * The chart with the lines at `hidden` left out of the drawing. Every line says whether it's hidden: Chart.js keeps a
 * line's old `hidden` when the new data has none, so a line shown again would stay hidden.
 */
export const withHiddenLines = (lineData: LineData, hidden: number[]): LineData =>
    ({...lineData, datasets: lineData.datasets.map((dataset, index) => ({...dataset, hidden: hidden.includes(index)}))});

export const toggleLine = (hidden: number[], index: number): number[] => (hidden.includes(index) ? hidden.filter(line => line !== index) : [...hidden, index]);

const chartKeys = new WeakMap<object, number>();
let lastChartKey = 0;

/** A key for a chart's data: the same while the data is the same object, another for other data. */
export function chartKey (data: object): number {
    const known = chartKeys.get(data);

    if (known !== undefined) return known;

    chartKeys.set(data, ++lastChartKey);

    return lastChartKey;
}

/** What the card's footer says the chart is. */
export const chartAbout = (command?: string): string => (command ? `Line chart · from /${command}` : "Line chart · drawn from the conversation");
