/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ChartData, ChartDataset, ChartPoint} from "../nodes/ChartNode/types/input.types";


// The label a single line takes when the input names none: the node's title.
const DEFAULT_LINE_LABEL = "Line";

/** Line chart data as Chart.js takes it, with the input's title when it has one. */
export type LineData = {labels: (string | number)[]; datasets: ChartDataset[]; title?: string};

// The first line's hue: a blue.
const FIRST_HUE = 210;

/**
 * The color of line `index` of `count` the input gives no color: their hues evenly apart round the color wheel, so no
 * two look alike, and the same on every redraw. Always vivid and light: the chart is drawn on dark backgrounds (the
 * node's dialog, the AI Buddy's replies).
 */
export function lineColor (index: number, count: number): string {
    return `hsl(${Math.round(FIRST_HUE + index * 360 / count) % 360}, 75%, 65%)`;
}

const singleLine = (data: (number | null)[], label: string | undefined): ChartDataset => ({
    label: label || DEFAULT_LINE_LABEL,
    data,
    borderColor: lineColor(0, 1),
    backgroundColor: lineColor(0, 1),
    tension: 0.4,
});

const withTitle = (title: string | undefined) => (title ? {title} : {});

// One color for a line, its points and its legend box: the dataset's own (either one it names), else `color`.
const withColor = (dataset: ChartDataset, color: string): ChartDataset => ({
    ...dataset,
    borderColor: dataset.borderColor || dataset.backgroundColor || color,
    backgroundColor: dataset.backgroundColor || dataset.borderColor || color,
});

// {labels, datasets}: Chart.js's own format; a dataset without colors gets its place's on the color wheel.
const fromDatasets = (input: {labels: (string | number)[]; datasets: ChartDataset[]; title?: string}): LineData => ({
    labels: input.labels,
    datasets: input.datasets.map((dataset, index) => withColor(dataset, lineColor(index, input.datasets.length))),
    ...withTitle(input.title),
});

// {labels, data}: one line.
const fromLabeledData = (input: {labels: (string | number)[]; data: (number | null)[]; title?: string}, label: string | undefined): LineData => ({
    labels: input.labels,
    datasets: [singleLine(input.data, label)],
    ...withTitle(input.title),
});

const isPoint = (item: unknown): item is ChartPoint => typeof item === "object" && item !== null && "x" in item && "y" in item;

// [{x, y}, ...] or [n, ...]: one line, labelled by x or by position.
function fromArray (input: unknown[], label: string | undefined): LineData | undefined {
    const [first] = input;

    if (isPoint(first)) {
        const points = input as ChartPoint[];

        return {labels: points.map(point => point.x), datasets: [singleLine(points.map(point => point.y), label)]};
    }

    if (typeof first === "number") return {labels: input.map((_, index) => index), datasets: [singleLine(input as number[], label)]};

    return undefined;
}

/** The chart input as line chart data; undefined for no input, an empty array, or a shape it doesn't know. */
export function toLineData (input: ChartData | null, label: string | undefined): LineData | undefined {
    if (!input) return undefined;

    if (Array.isArray(input)) return fromArray(input, label);

    if ("datasets" in input) return fromDatasets(input);

    return "data" in input ? fromLabeledData(input, label) : undefined;
}
